from contextlib import asynccontextmanager
import asyncio
import logging
from typing import Optional

from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.routes import router
from app.audio.audio_service import AudioService
from app.core.config import Settings, get_settings
from app.core.observability import configure_observability
from app.core.rate_limiter import RateLimiter
from app.core.security_middleware import SecurityHeadersMiddleware
from app.db.session import create_db_manager
from app.generation.gemini_provider import GeminiLLMProvider
from app.generation.llm_provider import LLMProvider
from app.generation.pipeline import SolutionGenerationPipeline
from app.services.notebook_service import NotebookService
from app.services.telegram_service import TelegramFeedbackService
from app.storage.object_storage import GCSObjectStorage, LocalObjectStorage, ObjectStorage
from app.workers.job_manager import JobStore

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def build_llm_provider(settings: Settings) -> Optional[LLMProvider]:
    if settings.llm_provider == "deterministic":
        return None
    if settings.gemini_api_key:
        try:
            return GeminiLLMProvider(
                api_key=settings.gemini_api_key,
                model_name=settings.gemini_model,
            )
        except Exception as exc:
            logger.warning("GeminiLLMProvider init failed (%s); falling back to deterministic mode", exc)
            return None
    logger.info("GEMINI_API_KEY not set; using deterministic test-problem solver")
    return None


def build_object_storage(settings: Settings) -> ObjectStorage:
    if settings.gcs_bucket_name:
        try:
            logger.info("Using Google Cloud Storage bucket '%s' for audio assets", settings.gcs_bucket_name)
            return GCSObjectStorage(
                settings.gcs_bucket_name,
                public_base_url=settings.public_storage_base_url,
            )
        except Exception as exc:
            logger.warning("GCS init failed (%s); falling back to LocalObjectStorage", exc)
    return LocalObjectStorage(
        settings.object_storage_dir,
        public_base_url=settings.public_storage_base_url,
    )


def create_app(custom_settings: Optional[Settings] = None) -> FastAPI:
    settings = custom_settings or get_settings()
    storage = build_object_storage(settings)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        db = create_db_manager(settings)
        await db.init_models()

        job_store = JobStore(settings.redis_url)
        await job_store.init()
        rate_limiter = RateLimiter(getattr(job_store, "_redis", None))

        audio_service = AudioService.from_settings(settings, storage)
        llm_provider = build_llm_provider(settings)
        pipeline = SolutionGenerationPipeline(
            llm_provider=llm_provider,
            audio_service=audio_service,
            sarvam_api_key=settings.sarvam_api_key,
        )
        notebook_service = NotebookService(db)
        telegram_service = TelegramFeedbackService(
            bot_token=settings.telegram_bot_token,
            chat_id=settings.telegram_chat_id,
        )

        app.state.settings = settings
        app.state.storage = storage
        app.state.db = db
        app.state.job_store = job_store
        app.state.rate_limiter = rate_limiter
        app.state.audio_service = audio_service
        app.state.pipeline = pipeline
        app.state.notebook_service = notebook_service
        app.state.telegram_service = telegram_service

        yield

        await job_store.close()
        await db.close()

    app = FastAPI(title=settings.app_name, lifespan=lifespan)
    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(router)
    configure_observability(
        app,
        service_name=settings.otel_service_name,
        otlp_endpoint=settings.otel_exporter_otlp_endpoint,
    )

    if isinstance(storage, GCSObjectStorage):
        base_prefix = settings.public_storage_base_url.rstrip("/")

        @app.get(f"{base_prefix}/{{key:path}}", include_in_schema=False)
        async def serve_gcs_asset(key: str):
            try:
                if not storage.exists(key):
                    raise HTTPException(status_code=404, detail="Asset not found")
                data = storage.get_bytes(key)
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc
            media_type = "audio/wav" if key.endswith(".wav") else "application/octet-stream"
            return Response(content=data, media_type=media_type)
    else:
        settings.object_storage_dir.mkdir(parents=True, exist_ok=True)
        app.mount(
            settings.public_storage_base_url,
            StaticFiles(directory=str(settings.object_storage_dir)),
            name="storage",
        )
    return app


app = create_app()
