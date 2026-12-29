from pathlib import Path

from app.audio.audio_service import AudioService
from app.audio.tts_base import MockToneTTSProvider, normalize_math_narration
from app.core.config import Settings
from app.storage.object_storage import LocalObjectStorage


def test_math_narration_normalization():
    text = "Solve x² + y² = 4 and chord AB ⊥ CD ⇒ |AB| = √14."
    normalized = normalize_math_narration(text)
    assert "x squared" in normalized
    assert "y squared" in normalized
    assert "perpendicular to" in normalized
    assert "root 14" in normalized


def test_audio_service_synthesizes_and_caches_wav(tmp_path: Path):
    storage = LocalObjectStorage(tmp_path / "storage", "/storage")
    settings = Settings(tts_provider="mock_tone", object_storage_dir=tmp_path / "storage")
    provider = MockToneTTSProvider(sample_rate=24000)
    service = AudioService(provider=provider, storage=storage, settings=settings)

    text = "Let us find the perpendicular distance from the center to chord AB."
    first = service.get_or_create_segment_audio(text, voice="af_bella", language="en")
    assert first.cached is False
    assert first.sample_rate == 24000
    assert first.duration_ms >= 1000
    assert storage.exists(first.storage_key)

    second = service.get_or_create_segment_audio(text, voice="af_bella", language="en")
    assert second.cached is True
    assert second.duration_ms == first.duration_ms
    assert second.audio_url == first.audio_url
