import hashlib
import secrets


def create_api_key() -> tuple[str, str, str]:
    secret = f"tg_live_{secrets.token_urlsafe(24)}"
    prefix = f"{secret[:13]}..."
    return secret, prefix, hash_api_key(secret)


def hash_api_key(secret: str) -> str:
    return hashlib.sha256(secret.encode("utf-8")).hexdigest()
