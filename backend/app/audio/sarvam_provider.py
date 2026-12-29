import base64
import io
from typing import Optional

import httpx
import soundfile as sf

from app.audio.tts_base import AudioSynthesisResult, TTSProvider, normalize_math_narration


def _clamp(val: float, low: float, high: float) -> float:
    return max(low, min(high, float(val)))


class SarvamBulbulTTSProvider(TTSProvider):
    """
    Sarvam AI Bulbul v4 Flash expressive Text-to-Speech provider.
    Supports Indian English (`en-IN`) and Hinglish/Hindi (`hi-IN`) with per-segment
    expressive controls (pace, pitch, loudness, temperature) and 24 kHz WAV output.
    """

    ENDPOINT = "https://api.sarvam.ai/text-to-speech"

    def __init__(
        self,
        *,
        api_key: str,
        model: str = "bulbul:v4-flash",
        default_speaker: str = "simran_enhi_customer",
        sample_rate: int = 24000,
        timeout_seconds: float = 45.0,
    ):
        if not api_key:
            raise ValueError("SARVAM_API_KEY is required for SarvamBulbulTTSProvider")
        self.api_key = api_key
        self.model = model
        self.default_speaker = default_speaker
        self.sample_rate = sample_rate
        self.timeout_seconds = timeout_seconds

    @property
    def provider_name(self) -> str:
        return f"sarvam_{self.model}"

    def synthesize(
        self,
        text: str,
        *,
        voice: Optional[str] = None,
        language: str = "en",
        speed: float = 1.0,
        pitch: float = 0.0,
        loudness: float = 1.0,
        temperature: float = 0.65,
    ) -> AudioSynthesisResult:
        spoken_text = normalize_math_narration(text)[:2450]
        language_code = "hi-IN" if language == "hinglish" else "en-IN"
        selected_speaker = voice or self.default_speaker

        payload = {
            "text": spoken_text,
            "language_code": language_code,
            "model": self.model,
            "speaker": selected_speaker,
            "pace": _clamp(speed, 0.5, 2.0),
            "pitch": _clamp(pitch, -0.5, 0.5),
            "loudness": _clamp(loudness, 0.1, 2.5),
            "temperature": _clamp(temperature, 0.01, 1.0),
            "enable_preprocessing": True,
            "sample_rate": self.sample_rate,
            "audio_codec": "wav",
        }

        headers = {
            "api-subscription-key": self.api_key,
            "Content-Type": "application/json",
        }

        with httpx.Client(timeout=self.timeout_seconds) as client:
            res = client.post(self.ENDPOINT, json=payload, headers=headers)
            res.raise_for_status()
            data = res.json()

        audios = data.get("audios") or []
        if not audios:
            raise RuntimeError("Sarvam Bulbul v4 Flash returned empty audios array")

        wav_bytes = base64.b64decode(audios[0])
        info = sf.info(io.BytesIO(wav_bytes))
        duration_ms = max(250, int(round((info.frames / info.samplerate) * 1000)))

        return AudioSynthesisResult(
            audio_bytes=wav_bytes,
            duration_ms=duration_ms,
            sample_rate=int(info.samplerate),
            format="wav",
            content_type="audio/wav",
        )
