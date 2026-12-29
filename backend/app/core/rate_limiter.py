from __future__ import annotations

import asyncio
import time
from collections import defaultdict, deque
from dataclasses import dataclass
from typing import Deque, Dict, Optional

from fastapi import HTTPException, Request


@dataclass(frozen=True)
class RateLimitResult:
    allowed: bool
    retry_after_seconds: int


class RateLimiter:
    """
    Sliding-window rate limiter backed by Redis when connected, with an async
    in-memory sliding-window fallback for single-replica or test environments.
    """

    def __init__(self, redis_client=None):
        self._redis = redis_client
        self._windows: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = asyncio.Lock()

    def attach_redis(self, redis_client) -> None:
        self._redis = redis_client

    async def check(self, key: str, *, limit: int, window_seconds: int = 60) -> RateLimitResult:
        if limit <= 0:
            return RateLimitResult(allowed=True, retry_after_seconds=0)

        now = time.time()
        window_start = now - window_seconds

        if self._redis is not None:
            redis_key = f"edunotes:rl:{key}"
            try:
                member = f"{now:.6f}"
                pipe = self._redis.pipeline()
                pipe.zremrangebyscore(redis_key, "-inf", window_start)
                pipe.zadd(redis_key, {member: now})
                pipe.zcard(redis_key)
                pipe.expire(redis_key, window_seconds + 5)
                results = await pipe.execute()
                count = int(results[2])
                if count > limit:
                    await self._redis.zrem(redis_key, member)
                    return RateLimitResult(allowed=False, retry_after_seconds=max(1, window_seconds // 2))
                return RateLimitResult(allowed=True, retry_after_seconds=0)
            except Exception:
                pass  # Fall back gracefully to local sliding window

        async with self._lock:
            dq = self._windows[key]
            while dq and dq[0] <= window_start:
                dq.popleft()
            if len(dq) >= limit:
                retry_after = max(1, int(round(dq[0] + window_seconds - now)))
                return RateLimitResult(allowed=False, retry_after_seconds=retry_after)
            dq.append(now)
            return RateLimitResult(allowed=True, retry_after_seconds=0)


def resolve_client_identity(request: Request, user_id: Optional[str] = None) -> str:
    if user_id:
        return f"user:{user_id}"
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    host = forwarded or (request.client.host if request.client else "unknown")
    return f"ip:{host}"


async def enforce_rate_limit(
    request: Request,
    *,
    scope: str,
    limit: int,
    user_id: Optional[str] = None,
    window_seconds: int = 60,
) -> None:
    limiter: Optional[RateLimiter] = getattr(request.app.state, "rate_limiter", None)
    if limiter is None:
        return
    identity = resolve_client_identity(request, user_id=user_id)
    result = await limiter.check(f"{scope}:{identity}", limit=limit, window_seconds=window_seconds)
    if not result.allowed:
        raise HTTPException(
            status_code=429,
            detail=f"Rate limit exceeded for {scope}. Please retry in {result.retry_after_seconds} seconds.",
            headers={"Retry-After": str(result.retry_after_seconds)},
        )
