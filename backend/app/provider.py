import os
from dataclasses import dataclass

import litellm
from litellm import acompletion
from fastapi import HTTPException, status

from .config import get_settings
from .costs import estimate_tokens
from .models import ChatCompletionRequest
from .store import get_provider_secret

# Attach Traceloop OpenLLMetry callbacks conditionally if configured
if os.getenv("TRACELOOP_API_KEY"):
    litellm.success_callback = ["traceloop"]
    litellm.failure_callback = ["traceloop"]




@dataclass
class ProviderResult:
    content: str
    prompt_tokens: int
    completion_tokens: int
    raw: object | None = None


def _usage_value(usage: object | None, key: str, fallback: int) -> int:
    if usage is None:
        return fallback
    if isinstance(usage, dict):
        return int(usage.get(key) or fallback)
    return int(getattr(usage, key, fallback) or fallback)


def _message_content(response: object) -> str:
    choices = getattr(response, "choices", None)
    if not choices and isinstance(response, dict):
        choices = response.get("choices")
    if not choices:
        return ""

    first = choices[0]
    message = getattr(first, "message", None)
    if message is None and isinstance(first, dict):
        message = first.get("message")
    if isinstance(message, dict):
        return str(message.get("content") or "")
    return str(getattr(message, "content", "") or "")


async def complete(payload: ChatCompletionRequest) -> ProviderResult:
    settings = get_settings()
    prompt_text = "\n".join(message.content for message in payload.messages)
    estimated_prompt = estimate_tokens(prompt_text)

    if settings.litellm_mock:
        last_user_message = next((m.content for m in reversed(payload.messages) if m.role == "user"), "")
        content = (
            "TokenGuard accepted this request, enforced its limits, "
            f"and routed a LiteLLM mock completion for model {payload.model}. "
            f"Last user message: {last_user_message[:160]}"
        )
        return ProviderResult(
            content=content,
            prompt_tokens=estimated_prompt,
            completion_tokens=min(payload.max_tokens, estimate_tokens(content)),
        )

    provider = payload.model.split("/", 1)[0] if "/" in payload.model else "openai"
    provider_config = get_provider_secret(provider)
    if not provider_config or not provider_config["enabled"]:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"Provider '{provider}' is not enabled. Configure it in the Providers page.",
        )

    kwargs = {
        "model": payload.model,
        "messages": [message.model_dump() for message in payload.messages],
        "max_tokens": payload.max_tokens,
        "temperature": payload.temperature,
    }
    if provider_config["api_key"]:
        kwargs["api_key"] = provider_config["api_key"]
    if provider_config["api_base"]:
        kwargs["api_base"] = provider_config["api_base"]

    response = await acompletion(**kwargs)
    content = _message_content(response)
    usage = getattr(response, "usage", None)
    if usage is None and isinstance(response, dict):
        usage = response.get("usage")

    return ProviderResult(
        content=content,
        prompt_tokens=_usage_value(usage, "prompt_tokens", estimated_prompt),
        completion_tokens=_usage_value(usage, "completion_tokens", estimate_tokens(content)),
        raw=response,
    )
