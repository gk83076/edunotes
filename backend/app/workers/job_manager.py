import json
import logging
from typing import Any, Dict, Optional

from app.schemas.notebook import QuestionJobResponse

logger = logging.getLogger(__name__)


class JobStore:
    """
    Tracks asynchronous notebook generation jobs in Redis (when reachable)
    with an in-process dictionary fallback so single-node dev runs smoothly without Redis.
    """

    def __init__(self, redis_url: str):
        self.redis_url = redis_url
        self._redis = None
        self._local: Dict[str, Dict[str, Any]] = {}

    async def init(self) -> None:
        try:
            import redis.asyncio as aioredis

            client = aioredis.from_url(self.redis_url, decode_responses=True)
            await client.ping()
            self._redis = client
            logger.info("Connected to Redis job store at %s", self.redis_url)
        except Exception as exc:
            logger.warning("Redis unreachable (%s); using in-process job store fallback", exc)
            self._redis = None

    async def close(self) -> None:
        if self._redis is not None:
            await self._redis.aclose()

    async def set_job(self, job: QuestionJobResponse) -> None:
        payload = job.model_dump(mode="json")
        self._local[job.job_id] = payload
        if self._redis is not None:
            try:
                await self._redis.set(f"edunotes:job:{job.job_id}", json.dumps(payload), ex=3600)
            except Exception as exc:
                logger.warning("Failed to write job to Redis: %s", exc)

    async def get_job(self, job_id: str) -> Optional[QuestionJobResponse]:
        if self._redis is not None:
            try:
                raw = await self._redis.get(f"edunotes:job:{job_id}")
                if raw:
                    return QuestionJobResponse.model_validate_json(raw)
            except Exception as exc:
                logger.warning("Failed to read job from Redis: %s", exc)

        local = self._local.get(job_id)
        return QuestionJobResponse.model_validate(local) if local else None
