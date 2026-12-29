# EduNotes Backend

FastAPI + Pydantic + Kokoro ONNX (`af_bella`, 24 kHz) + Google AI Studio backend that converts mathematical questions into renderer-agnostic `StructuredNotebook` payloads with segmented audio narration.

## Documentation
- [Architecture & Pipeline](docs/architecture.md)
- [REST API Reference](docs/api.md)
- [Sample Structured Notebook JSON](docs/sample_notebook.json)

## Prerequisites
- Python 3.10–3.13
- Docker (optional, for PostgreSQL 16 + Redis 7; falls back to SQLite + in-process job store in dev)

## Setup
```powershell
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
Copy-Item .env.example .env

# Download Kokoro-82M ONNX weights (~337 MB)
.\.venv\Scripts\python.exe scripts\download_kokoro_models.py
```

### Start Infrastructure (Optional)
```bash
docker compose up -d
```

### Run API Server
```powershell
.\.venv\Scripts\uvicorn.exe app.main:app --host 0.0.0.0 --port 8000
```

### Run Tests & Benchmarks
```powershell
.\.venv\Scripts\pytest.exe -v
.\.venv\Scripts\python.exe scripts\benchmark_kokoro.py
```
