# EduNotes Backend Architecture

## Pipeline Overview

The backend strictly separates **mathematical reasoning**, **pedagogical notebook planning**, and **TTS audio synthesis** from frontend rendering:

```
Mathematical Question + Language (en | hinglish)
        │
        ▼
┌──────────────────────────────────────────────────────────┐
│ SolutionGenerationPipeline                               │
│  1. Question Understanding   (domain, givens, unknowns)  │
│  2. Math Solution Planner    (insights, stages, verify)  │
│  3. Teaching Planner         (pages, ops, attention)     │
│  4. Timeline & Audio Builder (Kokoro af_bella 24 kHz)    │
└──────────────────────────────────────────────────────────┘
        │                                    │
        ▼                                    ▼
PostgreSQL (Questions, Notebooks,     ObjectStorage (SHA-256
            Sessions, AudioAssets)    deduplicated WAV files)
```

## Key Modules
- `app/schemas/notebook.py`: Renderer-agnostic Pydantic v2 `StructuredNotebook`, `NotebookPage`, `NarrationSegment`, `VisualOperation`, `AttentionCue`, and `DiagramPrimitive` contracts.
- `app/generation/llm_provider.py` & `gemini_provider.py`: `LLMProvider` abstraction backed by Google AI Studio (`google-genai`) structured JSON output.
- `app/generation/test_problem_generator.py`: Deterministic, mathematically verified 7-page / 23-segment generator (English & Hinglish) for the circle-chord `ADBC = 2√14` benchmark.
- `app/audio/tts_base.py` & `kokoro_provider.py`: `TTSProvider` abstraction backed by `kokoro-onnx` (`af_bella`, 24 kHz) with math-symbol speech normalization and `MockToneTTSProvider` fallback for offline tests.
- `app/audio/audio_service.py`: SHA-256 content-hash deduplication against `ObjectStorage` and exact WAV frame-duration extraction via `soundfile`.
- `app/storage/object_storage.py`: S3-compatible `ObjectStorage` interface with `LocalObjectStorage` implementation.
- `app/db/models.py` & `session.py`: Async SQLAlchemy models for PostgreSQL with automatic SQLite dev fallback.
- `app/workers/job_manager.py`: Redis-coordinated async job tracking with in-process fallback.
- `app/main.py`: Lifespan hooks including background Kokoro ONNX model pre-warming.

## Known Limitations & Future Improvements
1. **Progressive Page Streaming**: Stream Page 1 over SSE/WebSocket as soon as its audio completes instead of waiting for all pages.
2. **Distributed Workers**: Move `asyncio.create_task` job execution into dedicated worker processes consuming a Redis Stream/Celery queue backed by S3/MinIO object storage.
3. **Symbolic Geometry Verification**: Add a SymPy geometry verifier between Stages 2 and 3 to validate LLM-generated diagram coordinates on arbitrary questions.
