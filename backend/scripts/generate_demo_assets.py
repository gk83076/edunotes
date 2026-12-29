"""
Pre-generates Kokoro af_bella (24 kHz) WAV files for both English and Hinglish
versions of the circle-chord ADBC demo notebook, stores them in both backend
storage and frontend/public/demo-audio/, and writes frontend/src/data/demoNotebooks.json
with exact audio durations and aligned operation timings.
"""

import asyncio
import json
import shutil
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.audio.audio_service import AudioService
from app.core.config import Settings
from app.generation.pipeline import SolutionGenerationPipeline
from app.storage.object_storage import LocalObjectStorage


QUESTION = (
    "Let the line x + y = 1 meet the circle x² + y² = 4 at points A and B. "
    "If the line perpendicular to AB and passing through the midpoint of chord AB "
    "intersects the circle at C and D, then find the area of quadrilateral ADBC."
)


async def build_lang_demo(pipeline: SolutionGenerationPipeline, language: str, public_audio_dir: Path, storage_dir: Path):
    nb = await pipeline.generate(
        question=QUESTION,
        language=language,  # type: ignore[arg-type]
        generate_audio=True,
    )
    nb_dict = nb.model_dump(mode="json")

    for page in nb_dict["pages"]:
        for seg in page["segments"]:
            audio_url = seg.get("audio_url") or ""
            if audio_url.startswith("/storage/"):
                rel = audio_url[len("/storage/"):]
                src = storage_dir / rel
                if src.is_file():
                    dest_name = f"{language}_{src.name}"
                    shutil.copy2(src, public_audio_dir / dest_name)
                    seg["audio_url"] = f"/demo-audio/{dest_name}"
    return nb_dict


async def main() -> None:
    settings = Settings()
    storage = LocalObjectStorage(settings.object_storage_dir, public_base_url="/storage")
    audio_service = AudioService.from_settings(settings, storage)
    pipeline = SolutionGenerationPipeline(llm_provider=None, audio_service=audio_service)

    public_audio_dir = ROOT_DIR / "frontend" / "public" / "demo-audio"
    public_audio_dir.mkdir(parents=True, exist_ok=True)

    en_nb = await build_lang_demo(pipeline, "en", public_audio_dir, settings.object_storage_dir)
    hi_nb = await build_lang_demo(pipeline, "hinglish", public_audio_dir, settings.object_storage_dir)

    out_path = ROOT_DIR / "frontend" / "src" / "data" / "demoNotebooks.json"
    out_path.write_text(
        json.dumps({"en": en_nb, "hinglish": hi_nb}, indent=2),
        encoding="utf-8",
    )
    print(f"Wrote {out_path} and synced WAV assets to {public_audio_dir}")


if __name__ == "__main__":
    asyncio.run(main())
