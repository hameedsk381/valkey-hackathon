from datetime import datetime, timezone
from uuid import uuid4

from .database import get_conn
from .models import ApiKeyCreate
from .security import create_api_key, hash_api_key


def row_to_key(row: dict) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "keyPrefix": row["key_prefix"],
        "tenant": row["tenant"],
        "rateLimitReq": row["rate_limit_req"],
        "rateLimitTokens": row["rate_limit_tokens"],
        "model": row["model"],
        "status": row["status"],
        "created": row["created_at"].date().isoformat(),
    }


def row_to_log(row: dict) -> dict:
    timestamp = row["timestamp"]
    if isinstance(timestamp, datetime):
        timestamp = timestamp.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    return {
        "id": row["id"],
        "timestamp": timestamp,
        "tenantId": row["tenant_id"],
        "apiKey": row["api_key_prefix"],
        "model": row["model"],
        "promptTokens": row["prompt_tokens"],
        "completionTokens": row["completion_tokens"],
        "totalTokens": row["total_tokens"],
        "cost": float(row["cost"]),
        "status": row["status"],
        "reason": row["reason"],
    }


def list_api_keys() -> list[dict]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM api_keys ORDER BY created_at DESC").fetchall()
        return [row_to_key(row) for row in rows]


def create_key(payload: ApiKeyCreate) -> tuple[dict, str]:
    secret, prefix, hashed = create_api_key()
    key_id = f"key_{uuid4().hex[:12]}"
    with get_conn() as conn:
        row = conn.execute(
            """
            INSERT INTO api_keys
              (id, name, key_prefix, key_hash, tenant, rate_limit_req, rate_limit_tokens, model, status)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 'active')
            RETURNING *
            """,
            (
                key_id,
                payload.name,
                prefix,
                hashed,
                payload.tenant,
                payload.rateLimitReq,
                payload.rateLimitTokens,
                payload.model,
            ),
        ).fetchone()
        conn.commit()
        return row_to_key(row), secret


def revoke_key(key_id: str) -> dict | None:
    with get_conn() as conn:
        row = conn.execute(
            "UPDATE api_keys SET status = 'revoked' WHERE id = %s RETURNING *",
            (key_id,),
        ).fetchone()
        conn.commit()
        return row_to_key(row) if row else None


def find_key_by_secret(secret: str) -> dict | None:
    with get_conn() as conn:
        return conn.execute(
            "SELECT * FROM api_keys WHERE key_hash = %s",
            (hash_api_key(secret),),
        ).fetchone()


def list_logs(search: str = "", status: str = "all") -> list[dict]:
    filters = []
    params: list[str] = []
    if search:
        filters.append("(tenant_id ILIKE %s OR api_key_prefix ILIKE %s OR model ILIKE %s)")
        term = f"%{search}%"
        params.extend([term, term, term])
    if status != "all":
        filters.append("status = %s")
        params.append(status)
    where = f"WHERE {' AND '.join(filters)}" if filters else ""
    with get_conn() as conn:
        rows = conn.execute(
            f"SELECT * FROM traffic_logs {where} ORDER BY timestamp DESC LIMIT 200",
            params,
        ).fetchall()
        return [row_to_log(row) for row in rows]


def insert_log(
    *,
    tenant_id: str,
    api_key_prefix: str,
    model: str,
    prompt_tokens: int,
    completion_tokens: int,
    cost: float,
    status: str,
    reason: str | None = None,
) -> dict:
    total_tokens = prompt_tokens + completion_tokens
    with get_conn() as conn:
        row = conn.execute(
            """
            INSERT INTO traffic_logs
              (id, tenant_id, api_key_prefix, model, prompt_tokens, completion_tokens,
               total_tokens, cost, status, reason)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING *
            """,
            (
                f"log_{uuid4().hex[:12]}",
                tenant_id,
                api_key_prefix,
                model,
                prompt_tokens,
                completion_tokens,
                total_tokens,
                cost,
                status,
                reason,
            ),
        ).fetchone()
        conn.commit()
        return row_to_log(row)


def get_metrics() -> dict:
    with get_conn() as conn:
        summary = conn.execute(
            """
            SELECT
              COALESCE(SUM(total_tokens), 0)::int AS total_tokens,
              COALESCE(SUM(cost), 0)::float AS total_cost,
              COUNT(*)::int AS requests,
              COUNT(*) FILTER (WHERE status = 'blocked')::int AS blocked_requests
            FROM traffic_logs
            """
        ).fetchone()
        usage_rows = conn.execute(
            """
            SELECT to_char(date_trunc('hour', timestamp), 'HH24:00') AS time,
                   COALESCE(SUM(total_tokens), 0)::int AS tokens,
                   COUNT(*)::int AS requests
            FROM traffic_logs
            WHERE timestamp >= now() - interval '24 hours'
            GROUP BY 1
            ORDER BY 1
            """
        ).fetchall()
        model_rows = conn.execute(
            """
            SELECT model AS name, COALESCE(SUM(cost), 0)::float AS cost
            FROM traffic_logs
            GROUP BY model
            ORDER BY cost DESC
            """
        ).fetchall()
    return {
        "totalTokens": summary["total_tokens"],
        "totalCost": round(summary["total_cost"], 4),
        "requests": summary["requests"],
        "blockedRequests": summary["blocked_requests"],
        "usage": [dict(row) for row in usage_rows],
        "modelCosts": [dict(row) for row in model_rows],
    }


def _mask_secret(secret: str | None) -> str | None:
    if not secret:
        return None
    if len(secret) <= 8:
        return "****"
    return f"{secret[:4]}...{secret[-4:]}"


def row_to_provider(row: dict) -> dict:
    api_key = row["api_key"]
    return {
        "provider": row["provider"],
        "label": row["label"],
        "enabled": row["enabled"],
        "apiKeyConfigured": bool(api_key),
        "apiKeyPreview": _mask_secret(api_key),
        "apiBase": row["api_base"],
        "modelExamples": row["model_examples"] or [],
    }


def list_provider_settings() -> list[dict]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM provider_settings ORDER BY label").fetchall()
        return [row_to_provider(row) for row in rows]


def update_provider_setting(provider: str, enabled: bool, api_key: str | None, api_base: str | None) -> dict | None:
    with get_conn() as conn:
        existing = conn.execute("SELECT * FROM provider_settings WHERE provider = %s", (provider,)).fetchone()
        if not existing:
            return None

        next_key = existing["api_key"] if api_key is None else (api_key.strip() or None)
        next_base = api_base.strip() if api_base else None
        row = conn.execute(
            """
            UPDATE provider_settings
            SET enabled = %s,
                api_key = %s,
                api_base = %s,
                updated_at = now()
            WHERE provider = %s
            RETURNING *
            """,
            (enabled, next_key, next_base, provider),
        ).fetchone()
        conn.commit()
        return row_to_provider(row)


def get_provider_secret(provider: str) -> dict | None:
    with get_conn() as conn:
        return conn.execute(
            "SELECT provider, enabled, api_key, api_base FROM provider_settings WHERE provider = %s",
            (provider,),
        ).fetchone()
