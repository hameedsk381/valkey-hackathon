from dataclasses import dataclass
from redis import Redis

from .config import get_settings


client: Redis | None = None


@dataclass
class LimitDecision:
    allowed: bool
    reason: str | None = None
    request_count: int = 0
    token_count: int = 0


def get_valkey() -> Redis:
    global client
    if client is None:
        client = Redis.from_url(get_settings().valkey_url, decode_responses=True)
    return client


RATE_LIMIT_SCRIPT = """
local req_key = KEYS[1]
local tok_key = KEYS[2]
local req_limit = tonumber(ARGV[1])
local tok_limit = tonumber(ARGV[2])
local tokens_to_deduct = tonumber(ARGV[3])

-- Check Requests
local current_reqs = tonumber(redis.call('get', req_key) or "0")
if current_reqs >= req_limit then
    return {0, "Rate limit reached (" .. req_limit .. " req/min)", current_reqs, tonumber(redis.call('get', tok_key) or "0")}
end

-- Check Tokens
local current_toks = tonumber(redis.call('get', tok_key) or "0")
if current_toks + tokens_to_deduct > tok_limit then
    return {0, "Token quota exceeded (Hour)", current_reqs, current_toks}
end

-- Increment if allowed
if current_reqs == 0 then
    redis.call('set', req_key, 1, 'EX', 60)
else
    redis.call('incr', req_key)
end

if current_toks == 0 then
    redis.call('set', tok_key, tokens_to_deduct, 'EX', 3600)
else
    redis.call('incrby', tok_key, tokens_to_deduct)
end

return {1, "OK", current_reqs + 1, current_toks + tokens_to_deduct}
"""

def check_limits(api_key_id: str, rate_limit_req: int, rate_limit_tokens: int, estimated_tokens: int) -> LimitDecision:
    redis = get_valkey()
    req_key = f"rate:req:{api_key_id}"
    token_key = f"rate:tokens:{api_key_id}"

    result = redis.eval(
        RATE_LIMIT_SCRIPT, 
        2, 
        req_key, token_key, 
        rate_limit_req, rate_limit_tokens, estimated_tokens
    )
    
    allowed = result[0] == 1
    reason = result[1] if not allowed else None
    request_count = result[2]
    token_count = result[3]

    return LimitDecision(
        allowed=allowed, 
        reason=reason,
        request_count=int(request_count), 
        token_count=int(token_count)
    )


def close_valkey() -> None:
    global client
    if client is not None:
        client.close()
        client = None
