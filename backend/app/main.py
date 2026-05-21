import os
from contextlib import asynccontextmanager
from time import time
from uuid import uuid4

from fastapi import Depends, FastAPI, Header, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from traceloop.sdk.decorators import workflow

from .config import get_settings
from .costs import estimate_cost, estimate_tokens
from .database import close_db, init_db
from .models import (
    ApiKeyCreate,
    ApiKeyCreated,
    ApiKeyOut,
    ChatCompletionRequest,
    MetricsOut,
    ProviderSettingOut,
    ProviderSettingUpdate,
    TrafficLogOut,
)
from .provider import complete
from .rate_limit import check_limits, close_valkey
from .store import (
    create_key,
    find_key_by_secret,
    get_metrics,
    insert_log,
    list_api_keys,
    list_logs,
    list_provider_settings,
    revoke_key,
    update_provider_setting,
)


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    # Initialize Traceloop conditionally based on config settings
    settings = get_settings()
    traceloop_key = settings.traceloop_api_key or os.getenv("TRACELOOP_API_KEY")
    if traceloop_key:
        try:
            from traceloop.sdk import Traceloop
            # Set environment variables for Traceloop SDK
            os.environ["TRACELOOP_API_KEY"] = traceloop_key
            trace_content = settings.traceloop_trace_content
            if os.getenv("TRACELOOP_TRACE_CONTENT") == "false":
                trace_content = False

            if not trace_content:
                os.environ["TRACELOOP_TRACE_CONTENT"] = "false"
            else:
                os.environ["TRACELOOP_TRACE_CONTENT"] = "true"

            Traceloop.init(app_name="tokenguard", disable_batch=True)
            # Reinforce LiteLLM callbacks
            import litellm
            litellm.success_callback = ["traceloop"]
            litellm.failure_callback = ["traceloop"]
            print(f"Traceloop successfully initialized in TokenGuard lifespan (Content Tracing: {trace_content}).")
        except Exception as e:
            print(f"Error initializing Traceloop in lifespan: {e}")
    yield
    close_valkey()
    close_db()


app = FastAPI(
    title="TokenGuard API",
    description="AI rate limiting, token metering, API key governance, and traffic analytics.",
    version="0.1.0",
    lifespan=lifespan,
)

settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def require_bearer(authorization: str | None = Header(default=None)) -> dict:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Missing bearer API key")
    secret = authorization.split(" ", 1)[1].strip()
    api_key = find_key_by_secret(secret)
    if not api_key:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid API key")
    if api_key["status"] != "active":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "API key has been revoked")
    return api_key


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "tokenguard"}


@app.get("/api-keys", response_model=list[ApiKeyOut])
def api_keys() -> list[dict]:
    return list_api_keys()


@app.post("/api-keys", response_model=ApiKeyCreated, status_code=status.HTTP_201_CREATED)
def create_api_key(payload: ApiKeyCreate) -> dict:
    key, secret = create_key(payload)
    return {"key": key, "secret": secret}


@app.post("/api-keys/{key_id}/revoke", response_model=ApiKeyOut)
def revoke_api_key(key_id: str) -> dict:
    key = revoke_key(key_id)
    if not key:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "API key not found")
    return key


@app.get("/logs", response_model=list[TrafficLogOut])
def traffic_logs(
    search: str = Query(default=""),
    status_filter: str = Query(default="all", alias="status"),
) -> list[dict]:
    if status_filter not in {"all", "success", "blocked"}:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "status must be all, success, or blocked")
    return list_logs(search=search, status=status_filter)


@app.get("/metrics", response_model=MetricsOut)
def metrics() -> dict:
    return get_metrics()


@app.get("/providers", response_model=list[ProviderSettingOut])
def providers() -> list[dict]:
    return list_provider_settings()


@app.put("/providers/{provider}", response_model=ProviderSettingOut)
def update_provider(provider: str, payload: ProviderSettingUpdate) -> dict:
    setting = update_provider_setting(
        provider=provider,
        enabled=payload.enabled,
        api_key=payload.apiKey,
        api_base=payload.apiBase,
    )
    if not setting:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Provider not found")
    return setting


@app.post("/v1/chat/completions")
@workflow(name="tokenguard_gateway_completion")
async def chat_completions(payload: ChatCompletionRequest, api_key: dict = Depends(require_bearer)) -> dict:
    if os.getenv("TRACELOOP_API_KEY"):
        try:
            from traceloop.sdk import Traceloop
            from opentelemetry import trace

            # Set association properties for the trace context
            Traceloop.set_association_properties({
                "tenant_id": str(api_key["tenant"]),
                "key_prefix": str(api_key["key_prefix"]),
                "allowed_model": str(api_key["model"]),
            })

            # Tag the current workflow span with custom attributes
            current_span = trace.get_current_span()
            if current_span:
                current_span.set_attribute("tokenguard.tenant_id", str(api_key["tenant"]))
                current_span.set_attribute("tokenguard.key_prefix", str(api_key["key_prefix"]))
                current_span.set_attribute("tokenguard.allowed_model", str(api_key["model"]))
                current_span.set_attribute("tokenguard.requested_model", str(payload.model))
        except Exception:
            pass

    prompt_text = "\n".join(message.content for message in payload.messages)
    prompt_tokens = estimate_tokens(prompt_text)
    estimated_total = prompt_tokens + payload.max_tokens

    if payload.model != api_key["model"]:
        reason = f"Model not allowed for key ({api_key['model']} only)"
        if os.getenv("TRACELOOP_API_KEY"):
            try:
                from opentelemetry import trace
                current_span = trace.get_current_span()
                if current_span:
                    current_span.set_attribute("tokenguard.status", "blocked")
                    current_span.set_attribute("tokenguard.block_reason", reason)
            except Exception:
                pass
        insert_log(
            tenant_id=api_key["tenant"],
            api_key_prefix=api_key["key_prefix"],
            model=payload.model,
            prompt_tokens=prompt_tokens,
            completion_tokens=0,
            cost=0,
            status="blocked",
            reason=reason,
        )
        raise HTTPException(status.HTTP_403_FORBIDDEN, reason)

    decision = check_limits(
        api_key_id=api_key["id"],
        rate_limit_req=api_key["rate_limit_req"],
        rate_limit_tokens=api_key["rate_limit_tokens"],
        estimated_tokens=estimated_total,
    )
    if not decision.allowed:
        if os.getenv("TRACELOOP_API_KEY"):
            try:
                from opentelemetry import trace
                current_span = trace.get_current_span()
                if current_span:
                    current_span.set_attribute("tokenguard.status", "blocked")
                    current_span.set_attribute("tokenguard.block_reason", decision.reason)
            except Exception:
                pass
        insert_log(
            tenant_id=api_key["tenant"],
            api_key_prefix=api_key["key_prefix"],
            model=payload.model,
            prompt_tokens=prompt_tokens,
            completion_tokens=0,
            cost=0,
            status="blocked",
            reason=decision.reason,
        )
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, decision.reason)

    try:
        provider_result = await complete(payload)
    except HTTPException as e:
        if os.getenv("TRACELOOP_API_KEY"):
            try:
                from opentelemetry import trace
                current_span = trace.get_current_span()
                if current_span:
                    current_span.set_attribute("tokenguard.status", "blocked")
                    current_span.set_attribute("tokenguard.block_reason", f"HTTP {e.status_code}: {e.detail}")
                    current_span.record_exception(e)
            except Exception:
                pass
        raise
    except Exception as exc:
        reason = f"Provider error: {exc}"
        if os.getenv("TRACELOOP_API_KEY"):
            try:
                from opentelemetry import trace
                current_span = trace.get_current_span()
                if current_span:
                    current_span.set_attribute("tokenguard.status", "blocked")
                    current_span.set_attribute("tokenguard.block_reason", reason[:240])
                    current_span.record_exception(exc)
            except Exception:
                pass
        insert_log(
            tenant_id=api_key["tenant"],
            api_key_prefix=api_key["key_prefix"],
            model=payload.model,
            prompt_tokens=prompt_tokens,
            completion_tokens=0,
            cost=0,
            status="blocked",
            reason=reason[:240],
        )
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, reason) from exc

    prompt_tokens = provider_result.prompt_tokens
    completion_tokens = provider_result.completion_tokens
    content = provider_result.content
    cost = estimate_cost(payload.model, prompt_tokens, completion_tokens)

    if os.getenv("TRACELOOP_API_KEY"):
        try:
            from opentelemetry import trace
            current_span = trace.get_current_span()
            if current_span:
                current_span.set_attribute("tokenguard.status", "success")
                current_span.set_attribute("tokenguard.cost", float(cost))
                current_span.set_attribute("tokenguard.prompt_tokens", int(prompt_tokens))
                current_span.set_attribute("tokenguard.completion_tokens", int(completion_tokens))
        except Exception:
            pass

    insert_log(
        tenant_id=api_key["tenant"],
        api_key_prefix=api_key["key_prefix"],
        model=payload.model,
        prompt_tokens=prompt_tokens,
        completion_tokens=completion_tokens,
        cost=cost,
        status="success",
    )

    return {
        "id": f"chatcmpl_{uuid4().hex[:16]}",
        "object": "chat.completion",
        "created": int(time()),
        "model": payload.model,
        "choices": [
            {
                "index": 0,
                "message": {"role": "assistant", "content": content},
                "finish_reason": "stop",
            }
        ],
        "usage": {
            "prompt_tokens": prompt_tokens,
            "completion_tokens": completion_tokens,
            "total_tokens": prompt_tokens + completion_tokens,
            "estimated_cost": cost,
        },
    }
