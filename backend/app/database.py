from contextlib import contextmanager
from datetime import datetime, timezone
from time import sleep
from psycopg import OperationalError
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from .config import get_settings
from .security import create_api_key


pool: ConnectionPool | None = None


def get_pool() -> ConnectionPool:
    global pool
    if pool is None:
        pool = ConnectionPool(get_settings().database_url, kwargs={"row_factory": dict_row})
    return pool


@contextmanager
def get_conn():
    with get_pool().connection() as conn:
        yield conn


def init_db() -> None:
    last_error: Exception | None = None
    for _ in range(20):
        try:
            _init_db_once()
            return
        except OperationalError as exc:
            last_error = exc
            sleep(1)
    raise RuntimeError("Could not connect to PostgreSQL") from last_error


def _init_db_once() -> None:
    with get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS api_keys (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                key_prefix TEXT NOT NULL,
                key_hash TEXT NOT NULL UNIQUE,
                tenant TEXT NOT NULL,
                rate_limit_req INTEGER NOT NULL,
                rate_limit_tokens INTEGER NOT NULL,
                model TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS traffic_logs (
                id TEXT PRIMARY KEY,
                timestamp TIMESTAMPTZ NOT NULL DEFAULT now(),
                tenant_id TEXT NOT NULL,
                api_key_prefix TEXT NOT NULL,
                model TEXT NOT NULL,
                prompt_tokens INTEGER NOT NULL,
                completion_tokens INTEGER NOT NULL,
                total_tokens INTEGER NOT NULL,
                cost NUMERIC(12, 6) NOT NULL,
                status TEXT NOT NULL,
                reason TEXT
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS provider_settings (
                provider TEXT PRIMARY KEY,
                label TEXT NOT NULL,
                enabled BOOLEAN NOT NULL DEFAULT false,
                api_key TEXT,
                api_base TEXT,
                model_examples TEXT[] NOT NULL DEFAULT '{}',
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
            """
        )
        conn.execute("CREATE INDEX IF NOT EXISTS idx_logs_timestamp ON traffic_logs(timestamp DESC)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_logs_tenant ON traffic_logs(tenant_id)")
        migrate_model_names(conn)
        seed_provider_settings(conn)
        seed_data(conn)
        conn.commit()


def seed_data(conn) -> None:
    count = conn.execute("SELECT COUNT(*) AS count FROM api_keys").fetchone()["count"]
    if count:
        return

    seeds = [
        ("key_1", "Production App", "t_123", 100, 5000, "openai/gpt-4o", "active"),
        ("key_2", "Staging Test", "t_456", 50, 2000, "anthropic/claude-3-5-sonnet-20241022", "active"),
        ("key_3", "Legacy Service", "t_789", 10, 500, "ollama/llama3", "revoked"),
    ]
    for key_id, name, tenant, req, tokens, model, status in seeds:
        secret, prefix, hashed = create_api_key()
        conn.execute(
            """
            INSERT INTO api_keys
              (id, name, key_prefix, key_hash, tenant, rate_limit_req, rate_limit_tokens, model, status)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (key_id, name, prefix, hashed, tenant, req, tokens, model, status),
        )

    logs = [
        ("log_1", "t_123", "tg_live_4a8f...", "openai/gpt-4o", 420, 900, 1320, 0.012, "success", None),
        ("log_2", "t_456", "tg_test_9c2b...", "anthropic/claude-3-5-sonnet-20241022", 1500, 2500, 4000, 0.060, "success", None),
        ("log_3", "t_123", "tg_live_4a8f...", "openai/gpt-4o", 800, 0, 800, 0, "blocked", "Token quota exceeded (Hour)"),
        ("log_4", "t_789", "tg_live_1d8c...", "ollama/llama3", 150, 350, 500, 0.00075, "success", None),
        ("log_5", "t_123", "tg_live_4a8f...", "openai/gpt-4o", 200, 0, 200, 0, "blocked", "Rate limit reached (100 req/min)"),
    ]
    now = datetime.now(timezone.utc)
    for log in logs:
        conn.execute(
            """
            INSERT INTO traffic_logs
              (id, timestamp, tenant_id, api_key_prefix, model, prompt_tokens, completion_tokens,
               total_tokens, cost, status, reason)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (log[0], now, *log[1:]),
        )


def migrate_model_names(conn) -> None:
    replacements = {
        "gpt-4o": "openai/gpt-4o",
        "gpt-3.5-turbo": "openai/gpt-3.5-turbo",
        "claude-3.5-sonnet": "anthropic/claude-3-5-sonnet-20241022",
        "llama-3": "ollama/llama3",
    }
    for old, new in replacements.items():
        conn.execute("UPDATE api_keys SET model = %s WHERE model = %s", (new, old))
        conn.execute("UPDATE traffic_logs SET model = %s WHERE model = %s", (new, old))


def seed_provider_settings(conn) -> None:
    providers = [
        ("openai", "OpenAI", ["openai/gpt-4o", "openai/gpt-4.1-mini"]),
        ("anthropic", "Anthropic", ["anthropic/claude-3-5-sonnet-20241022"]),
        ("gemini", "Google Gemini", ["gemini/gemini-1.5-pro", "gemini/gemini-1.5-flash"]),
        ("ollama", "Ollama / Local", ["ollama/llama3", "ollama/mistral"]),
        ("azure", "Azure OpenAI", ["azure/your-deployment-name"]),
        ("groq", "Groq", ["groq/llama-3.1-70b-versatile"]),
        ("openrouter", "OpenRouter", ["openrouter/google/gemini-2.5-flash", "openrouter/anthropic/claude-3.5-sonnet"]),
    ]
    for provider, label, examples in providers:
        conn.execute(
            """
            INSERT INTO provider_settings (provider, label, model_examples)
            VALUES (%s, %s, %s)
            ON CONFLICT (provider) DO UPDATE SET
              label = EXCLUDED.label,
              model_examples = EXCLUDED.model_examples
            """,
            (provider, label, examples),
        )


def close_db() -> None:
    global pool
    if pool is not None:
        pool.close()
        pool = None
