# EduNotes Backend API Reference

Base URL: `http://127.0.0.1:8000`

## Endpoints

### `GET /api/health`
Returns service status, active TTS provider/voice, and LLM provider.

### `POST /api/questions`
Submits a mathematical question for asynchronous notebook + Kokoro audio generation (or returns an immediate cache hit if the normalized question + language was already generated).

**Request Body:**
```json
{
  "question": "Let the line x + y = 1 meet the circle x² + y² = 4...",
  "language": "en",
  "generate_audio": true
}
```

**Response (`QuestionJobResponse`):**
- `job_id`, `question_id`, `status` (`queued | understanding | planning | synthesizing_audio | completed | failed`), `progress_pct`, `pages_ready`, and `notebook` when completed.

### `GET /api/jobs/{job_id}`
Polls job progress and retrieves the completed `StructuredNotebook`.

### `GET /api/notebooks/{notebook_id}`
Retrieves a persisted `StructuredNotebook` by ID.

### `GET /api/notebooks/{notebook_id}/session`
Gets or creates a `LearningSession` (`session_id`, `current_page_index`, `last_position_ms`, `bookmarked_step_ids`, `view_mode`).

### `PATCH /api/sessions/{session_id}`
Updates saved playback position, current page, bookmarks, or view mode.

### `GET /storage/{key}`
Serves synthesized 24 kHz WAV audio assets stored in `OBJECT_STORAGE_DIR`.
