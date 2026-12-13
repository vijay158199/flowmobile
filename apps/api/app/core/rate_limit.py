"""Redis sliding-window rate limiter, used as a FastAPI dependency."""

import time

from fastapi import HTTPException, Request, status
from redis.asyncio import Redis

from app.core.config import get_settings
from app.core.ids import uuid7

_redis: Redis | None = None


def get_redis() -> Redis:
    global _redis
    if _redis is None:
        _redis = Redis.from_url(get_settings().redis_url, decode_responses=True)
    return _redis


async def close_redis() -> None:
    global _redis
    if _redis is not None:
        await _redis.aclose()
        _redis = None


def client_ip(request: Request) -> str:
    # Caddy is the only ingress and sets X-Forwarded-For; uvicorn runs with --proxy-headers.
    return request.client.host if request.client else "unknown"


async def hit(key: str, limit: int, window_s: int) -> tuple[bool, int]:
    """Record one hit. Returns (allowed, retry_after_seconds)."""
    r = get_redis()
    now_ms = int(time.time() * 1000)
    window_ms = window_s * 1000
    rkey = f"rl:{key}"
    async with r.pipeline(transaction=True) as p:
        p.zremrangebyscore(rkey, 0, now_ms - window_ms)
        p.zadd(rkey, {str(uuid7()): now_ms})
        p.zcard(rkey)
        p.zrange(rkey, 0, 0, withscores=True)
        p.pexpire(rkey, window_ms)
        _, _, count, oldest, _ = await p.execute()
    if count > limit:
        oldest_ms = int(oldest[0][1]) if oldest else now_ms
        return False, max(1, (oldest_ms + window_ms - now_ms) // 1000)
    return True, 0


def auth_rate_limit(scope: str, limit_setting: str = "auth_rate_limit"):
    async def dep(request: Request) -> None:
        s = get_settings()
        allowed, retry = await hit(
            f"{scope}:{client_ip(request)}", getattr(s, limit_setting), s.auth_rate_window_seconds
        )
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many attempts. Try again shortly.",
                headers={"Retry-After": str(retry)},
            )

    return dep
