from functools import lru_cache
from pathlib import Path
from typing import List, Tuple, Type

from pydantic_settings import BaseSettings, PydanticBaseSettingsSource, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "EduNotes API"
    app_env: str = "development"

    gemini_api_key: str = ""
    gemini_model: str = "gemini-helium"
    llm_provider: str = "gemini"

    tts_provider: str = "sarvam"
    sarvam_api_key: str = ""
    sarvam_model: str = "bulbul:v4-flash"
    sarvam_speaker: str = "simran_enhi_customer"
    sarvam_sample_rate: int = 24000

    google_client_id: str = ""
    auth_secret: str = "edunotes-dev-secret-change-in-production"

    # Guardrails & Rate Limits
    rate_limit_questions_per_min: int = 20
    rate_limit_feedback_per_min: int = 10
    rate_limit_auth_per_min: int = 30
    max_upload_files: int = 5
    max_upload_file_bytes: int = 20 * 1024 * 1024

    # Telegram Feedback Bot Integration
    telegram_bot_token: str = ""
    telegram_chat_id: str = ""

    # OpenTelemetry / Prometheus Observability
    otel_exporter_otlp_endpoint: str = ""
    otel_service_name: str = "edunotes-api"

    database_url: str = "postgresql+asyncpg://edunotes:edunotes@localhost:5432/edunotes"
    redis_url: str = "redis://localhost:6379/0"

    object_storage_dir: Path = BACKEND_ROOT / "storage"
    gcs_bucket_name: str = ""
    public_storage_base_url: str = "/storage"

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    @classmethod
    def settings_customise_sources(
        cls,
        settings_cls: Type[BaseSettings],
        init_settings: PydanticBaseSettingsSource,
        env_settings: PydanticBaseSettingsSource,
        dotenv_settings: PydanticBaseSettingsSource,
        file_secret_settings: PydanticBaseSettingsSource,
    ) -> Tuple[PydanticBaseSettingsSource, ...]:
        # Prefer explicit local backend/.env over stale OS/shell env vars in dev;
        # in production containers (Cloud Run), no .env exists so env_settings applies.
        return (
            init_settings,
            dotenv_settings,
            env_settings,
            file_secret_settings,
        )

    @property
    def active_voice(self) -> str:
        return self.sarvam_speaker

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.object_storage_dir.mkdir(parents=True, exist_ok=True)
    return settings
