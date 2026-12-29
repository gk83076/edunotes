# EduNotes — AI-Powered Interactive Mathematics Teaching Notebook

EduNotes transforms mathematical questions into detailed, intuitive, progressively written interactive notebooks. Instead of dumping a static solution or generating an opaque video, EduNotes acts like a human teacher sitting beside a student—writing step by step, drawing deterministic SVG diagrams, guiding attention with an animated pointer, and narrating every step in synchronized English or Hinglish.

---

## Key Features

- **Progressive Writing Engine:** Reveals headings, explanations, KaTeX equations, callout notes, and boxed final answers one logical step at a time, synchronized with voice narration.
- **Visual Attention Guidance (`AttentionController`):** Animated hand pointer, drawing pen, arrows, spotlighting, and progressive tracing targeted via semantic IDs (e.g., `point_A`, `segment_AB`, `equation_3`).
- **Deterministic SVG Diagrams:** Clean, code-rendered `<svg>` diagrams with `id` attributes for attention targeting (no generative image or video models).
- **Synchronized Voice Narration:** 24 kHz segmented audio via Sarvam AI Bulbul TTS with configurable speed (`0.5x`–`2.0x`), English and Hinglish (Devanagari speech + English math terms) support, and real audio-duration timeline alignment.
- **Streaming First-Page Delivery:** Streams Page 1 to the student immediately upon completion while remaining pages and audio segments finish asynchronously.
- **Quick & Detailed Modes:** Choose between concise, point-to-point solutions (**Quick**) or intuitive, intuition-first explanations (**Detailed**).
- **Multi-Model Reasoning Support:** Supports Gemini Helium (`default`), GLM 5.3 Flash, and DeepSeek V4.1 Flash behind a unified `LLMProvider` abstraction with Pydantic schema validation and repair.
- **Interactive Student Controls:** Play/pause, seek, step/equation click-to-replay, bookmarking, completed-notes mode, responsive desktop/mobile layouts, dark/light themes, and **PDF Notes Export**.
- **Auth, History & Feedback:** Google OAuth sign-in, persistent question/notebook history sidebar, AI safety guardrails, and Telegram bot feedback integration.

---

## Architecture

```mermaid
flowchart LR
    Q["Question (Text / Image / PDF / Doc)"] --> Guard["Safety & Input Validation"]
    Guard --> LLM["LLMProvider (Gemini / Sarvam)"]
    LLM --> Schema["StructuredNotebook (Pydantic + Sync Normalizer)"]
    Schema -->|"Page 1 Ready"| Stream["Progressive Job Stream"]
    Schema --> TTS["Sarvam Bulbul TTS (24 kHz)"]
    TTS --> Storage["Object Storage (Audio Assets)"]
    Stream --> UI["React + Zustand + TimelineController"]
    Storage --> UI
```

### Core Design Principles
1. **Teaching over presentation:** Explains *why* each step is taken, not just the final algebra.
2. **One logical idea at a time:** Each page represents a clear stage of reasoning.
3. **Deterministic visuals:** All equations (KaTeX) and diagrams (SVG) are rendered deterministically in the browser.
4. **Separated reasoning & rendering:** The backend produces a renderer-agnostic `StructuredNotebook` JSON schema validated by Pydantic.

### Performance & Benchmarks
- **Per-Page Schema Reduction:** `23.7%` smaller JSON schema per LLM call (`NotebookPage` at ~896 tokens vs. full `StructuredNotebook` at ~1,174 tokens) via per-page streaming.
- **Baseline vs. Streaming:** Replaced blocking full-notebook generation (~106s end-to-end) with Page-1 streaming so students can start reading and listening as soon as Page 1 and its audio segments are ready.
- **Notebook Scale (measured across 25 generated notebooks):** Averages `4.1` pages, `15.8` narration segments, `214.5s` (~3.6 min) of synchronized 24 kHz audio, and `29.0 KB` structured JSON per notebook.
- **Audio & Playback:** 24 kHz segmented WAV output via Sarvam Bulbul TTS, with `0.5x`–`2.0x` playback speed control.

---

## Tech Stack

### Frontend (`frontend/`)
- **Framework:** React.js + Vite (JavaScript)
- **Styling:** Tailwind CSS
- **State Management:** Zustand (`notebookStore`, `playbackStore`)
- **Math & Visuals:** KaTeX, SVG, Framer Motion / CSS animations

### Backend (`backend/`)
- **API & Validation:** Python, FastAPI, Pydantic v2
- **Database & Cache:** PostgreSQL (with local SQLite fallback for dev), Redis (with in-process fallback)
- **LLM & Audio:** Google GenAI (Gemini), Sarvam Token Factory (`glm5.3-flash`, `deepseekv4.1-flash-1017`), Sarvam Bulbul TTS
- **Observability & Infra:** OpenTelemetry, Prometheus, Docker, Terraform, GitHub Actions (Google Cloud Run)

---

## Project Structure

```text
edunotes/
├── backend/
│   ├── app/
│   │   ├── api/            # FastAPI routes (notebooks, jobs, auth, feedback)
│   │   ├── audio/          # TTS provider abstraction & Sarvam Bulbul integration
│   │   ├── core/           # Config, safety guardrails, observability
│   │   ├── db/             # SQLAlchemy models & session management
│   │   ├── generation/     # LLM providers, pipeline, sync normalizer
│   │   ├── schemas/        # Pydantic StructuredNotebook models
│   │   ├── services/       # Notebook & history services
│   │   ├── storage/        # Audio & asset storage
│   │   └── workers/        # Async job manager
│   ├── tests/              # Backend pytest suite
│   ├── .env.example
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── components/
    │   │   ├── attention/  # AttentionController, HandPointer, Spotlight
    │   │   ├── notebook/   # Notebook, NotebookPage, Navigation, Toolbar
    │   │   ├── player/     # PlaybackController, AudioController, Timeline
    │   │   └── writing/    # WritingRenderer, EquationRenderer, DiagramRenderer
    │   ├── engine/         # Animation, Timeline, Notebook engines
    │   ├── pages/          # Intro, Home, LearningSession
    │   └── store/          # Zustand stores
    └── package.json
```

---

## Local Setup

### 1. Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

Edit `backend/.env` and add your keys:
- `GEMINI_API_KEY` — Google AI Studio API key
- `SARVAM_API_KEY` — Sarvam AI API key (used for Bulbul TTS and Sarvam Token Factory models)
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` — Optional, for Google OAuth
- `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` — Optional, for feedback forwarding

Start the backend:
```powershell
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

### 2. Frontend
```powershell
cd frontend
npm install
npm run dev -- --host 0.0.0.0 --port 5173
```

Open `http://localhost:5173` in your browser.

---

## Testing

### Backend
```powershell
cd backend
pytest
```

### Frontend
```powershell
cd frontend
npm test
```
