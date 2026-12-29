from abc import ABC, abstractmethod
from dataclasses import dataclass
import io
import re

import numpy as np
import soundfile as sf

_MATH_REPLACEMENTS = [
    ("x²", "x squared"),
    ("y²", "y squared"),
    ("r²", "r squared"),
    ("d²", "d squared"),
    ("²", " squared"),
    ("³", " cubed"),
    ("√", "root "),
    ("⊥", " perpendicular to "),
    ("⇒", " implies "),
    ("△", " triangle "),
    ("≈", " approximately "),
    ("≥", " greater than or equal to "),
    ("≤", " less than or equal to "),
    ("≠", " not equal to "),
    ("÷", " divided by "),
    ("×", " times "),
    ("·", " times "),
    ("→", " to "),
    ("✓", ""),
]


def normalize_math_narration(text: str) -> str:
    """Normalizes common math notation so TTS pronounces equations cleanly."""
    cleaned = text.strip()
    for src, dst in _MATH_REPLACEMENTS:
        cleaned = cleaned.replace(src, dst)
    cleaned = re.sub(r"\|([^|]+)\|", r"absolute value of \1", cleaned)
    cleaned = cleaned.replace("=>", " implies ")
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned


@dataclass(frozen=True)
class AudioSynthesisResult:
    audio_bytes: bytes
    duration_ms: int
    sample_rate: int
    format: str = "wav"
    content_type: str = "audio/wav"


class TTSProvider(ABC):
    """Provider abstraction for expressive text-to-speech synthesis (Sarvam Bulbul v4 Flash or test mock)."""

    @property
    @abstractmethod
    def provider_name(self) -> str:
        ...

    @abstractmethod
    def synthesize(
        self,
        text: str,
        *,
        voice: str = "simran_enhi_customer",
        language: str = "en",
        speed: float = 1.0,
        pitch: float = 0.0,
        loudness: float = 1.0,
        temperature: float = 0.65,
    ) -> AudioSynthesisResult:
        ...


class MockToneTTSProvider(TTSProvider):
    """Lightweight deterministic WAV tone generator for offline unit & API tests."""

    def __init__(self, sample_rate: int = 24000):
        self.sample_rate = sample_rate

    @property
    def provider_name(self) -> str:
        return "mock_tone"

    def synthesize(
        self,
        text: str,
        *,
        voice: str = "simran_enhi_customer",
        language: str = "en",
        speed: float = 1.0,
        pitch: float = 0.0,
        loudness: float = 1.0,
        temperature: float = 0.65,
    ) -> AudioSynthesisResult:
        word_count = max(3, len(text.split()))
        duration_sec = max(1.0, min(8.0, (word_count * 0.35) / max(0.5, speed)))
        t = np.linspace(0, duration_sec, int(self.sample_rate * duration_sec), endpoint=False)
        samples = (0.04 * np.sin(2 * np.pi * 440.0 * t)).astype(np.float32)

        buf = io.BytesIO()
        sf.write(buf, samples, self.sample_rate, format="WAV", subtype="PCM_16")
        return AudioSynthesisResult(
            audio_bytes=buf.getvalue(),
            duration_ms=int(round(duration_sec * 1000)),
            sample_rate=self.sample_rate,
        )
