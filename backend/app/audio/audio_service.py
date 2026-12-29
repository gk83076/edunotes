import hashlib
import io
import logging
from dataclasses import dataclass

import soundfile as sf

from app.audio.sarvam_provider import SarvamBulbulTTSProvider
from app.audio.tts_base import MockToneTTSProvider, TTSProvider
from app.core.config import Settings
from app.storage.object_storage import ObjectStorage

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class CachedAudioAsset:
    storage_key: str
    audio_url: str
    duration_ms: int
    sample_rate: int
    cached: bool


class AudioService:
    """
    Coordinates expressive segmented TTS generation (Sarvam Bulbul v4 Flash primary),
    content-hash deduplication in ObjectStorage, and exact WAV duration extraction.
    """

    def __init__(self, provider: TTSProvider, storage: ObjectStorage, settings: Settings):
        self.provider = provider
        self.storage = storage
        self.settings = settings

    @classmethod
    def from_settings(cls, settings: Settings, storage: ObjectStorage) -> "AudioService":
        if settings.tts_provider == "sarvam" and settings.sarvam_api_key:
            provider: TTSProvider = SarvamBulbulTTSProvider(
                api_key=settings.sarvam_api_key,
                model=settings.sarvam_model,
                default_speaker=settings.sarvam_speaker,
                sample_rate=settings.sarvam_sample_rate,
            )
        else:
            if settings.tts_provider == "sarvam" and not settings.sarvam_api_key:
                logger.warning(
                    "SARVAM_API_KEY not set; using MockToneTTSProvider fallback until SARVAM_API_KEY is configured"
                )
            provider = MockToneTTSProvider(sample_rate=settings.sarvam_sample_rate)
        return cls(provider=provider, storage=storage, settings=settings)

    def build_cache_key(
        self,
        text: str,
        voice: str,
        language: str,
        *,
        pace: float = 1.0,
        pitch: float = 0.0,
        loudness: float = 1.0,
        temperature: float = 0.65,
    ) -> str:
        raw_sig = (
            f"{self.provider.provider_name}|{voice}|{language}|"
            f"{pace:.2f}|{pitch:.2f}|{loudness:.2f}|{temperature:.2f}|{text.strip()}"
        )
        digest = hashlib.sha256(raw_sig.encode("utf-8")).hexdigest()[:24]
        return f"audio/{voice}/{digest}.wav"

    def get_or_create_segment_audio(
        self,
        text: str,
        *,
        voice: str | None = None,
        language: str = "en",
        pace: float = 1.0,
        pitch: float = 0.0,
        loudness: float = 1.0,
        temperature: float = 0.65,
    ) -> CachedAudioAsset:
        selected_voice = voice or self.settings.active_voice
        key = self.build_cache_key(
            text,
            selected_voice,
            language,
            pace=pace,
            pitch=pitch,
            loudness=loudness,
            temperature=temperature,
        )

        if self.storage.exists(key):
            raw = self.storage.get_bytes(key)
            info = sf.info(io.BytesIO(raw))
            duration_ms = max(250, int(round((info.frames / info.samplerate) * 1000)))
            return CachedAudioAsset(
                storage_key=key,
                audio_url=self.storage.public_url(key),
                duration_ms=duration_ms,
                sample_rate=info.samplerate,
                cached=True,
            )

        try:
            result = self.provider.synthesize(
                text,
                voice=selected_voice,
                language=language,
                speed=pace,
                pitch=pitch,
                loudness=loudness,
                temperature=temperature,
            )
        except Exception as exc:
            logger.warning(
                "Primary TTS provider (%s) failed (%s); falling back to MockToneTTSProvider",
                self.provider.provider_name,
                exc,
            )
            fallback = MockToneTTSProvider(sample_rate=self.settings.sarvam_sample_rate)
            result = fallback.synthesize(text, voice=selected_voice, language=language, speed=pace)

        url = self.storage.put_bytes(key, result.audio_bytes, content_type=result.content_type)
        return CachedAudioAsset(
            storage_key=key,
            audio_url=url,
            duration_ms=result.duration_ms,
            sample_rate=result.sample_rate,
            cached=False,
        )
