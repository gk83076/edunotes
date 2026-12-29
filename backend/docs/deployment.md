# Backend Deployment Guide (Google Cloud Always Free + GitHub Actions)

EduNotes is engineered to run at **$0/month** on Google Cloud's Always Free tier plus optional free serverless Postgres and Grafana Cloud telemetry.

## Free-Tier Service Breakdown

| Component | Service Used | Always Free Quota & Cost Control |
|---|---|---|
| Compute API | **Google Cloud Run** (`us-central1`) | 2M reqs, 360k GB-s, 180k vCPU-s/mo free; `min_instance_count = 0` scales to zero |
| Container Registry | **Artifact Registry** (`us-central1`) | 0.5 GB free; Terraform cleanup policy retains only the latest 2 images |
| Audio & TF State | **Cloud Storage Standard** (`us-central1`) | 5 GB free; 60-day lifecycle expiry cleans stale audio blobs |
| Authentication | **Google Auth (OAuth 2.0 Web Client)** | Free (`google-auth` ID token verification) |
| Database (PostgreSQL) | External Free Postgres (`DATABASE_URL` e.g. Neon / Supabase Free Tier) *or* optional trial Cloud SQL | **Note:** GCP Cloud SQL does **not** have an Always Free tier, so `enable_cloud_sql` defaults to `false` in Terraform. Pass a free serverless Postgres URL in `DATABASE_URL` (or omit for ephemeral dev SQLite) |
| Metrics & Traces | **Prometheus (`/metrics`) + OpenTelemetry + Grafana** | Export OTLP to Grafana Cloud Free Forever (`OTEL_EXPORTER_OTLP_*`) or run local `observability/docker-compose.yml` |
| CI/CD | **GitHub Actions** | Runs full `pytest` suite + container smoke checks + Terraform Cloud Run deploy |

---

## Minimal Setup (3 Steps)

### 1. Run the One-Time GCP Bootstrap Script
Authenticate `gcloud` once, then run one command from `backend/`:

```powershell
gcloud auth login
.\infra\bootstrap.ps1 -ProjectId YOUR_GCP_PROJECT_ID
```
*(On macOS/Linux: `./infra/bootstrap.sh YOUR_GCP_PROJECT_ID`)*

This enables the required free-tier APIs, creates a `us-central1` Terraform state bucket, creates a deployer service account, and writes `gcp-deployer-key.json`.

### 2. Paste GitHub Repository Secrets
In GitHub (`Settings -> Secrets and variables -> Actions -> Secrets`), add:

- `GCP_PROJECT_ID` — your Google Cloud Project ID
- `GCP_SA_KEY` — JSON contents of `gcp-deployer-key.json` (delete the local file afterward!)
- `GEMINI_API_KEY` — reasoning API key
- `SARVAM_API_KEY` — TTS API key
- `AUTH_SECRET` — any random 32+ char secret
- `GOOGLE_CLIENT_ID` *(optional)* — Google OAuth Web Client ID
- `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID` *(optional)* — send in-app feedback directly to your Telegram bot
- `DATABASE_URL` *(optional)* — free Neon/Supabase `postgresql+asyncpg://...` URI
- `CORS_ORIGINS` *(optional)* — your deployed frontend origin (e.g. `https://username.github.io`)
- `OTEL_EXPORTER_OTLP_ENDPOINT` & `OTEL_EXPORTER_OTLP_HEADERS` *(optional)* — Grafana Cloud OTLP free tier

### 3. Push to `main`
Every push to `main`:
1. Runs all `pytest` suites (guardrails, pedagogy sync, feedback, auth isolation, storage, observability)
2. Builds the slim Docker image and verifies live `/api/health` and `/metrics`
3. Pushes to Artifact Registry and updates Cloud Run + GCS via `terraform apply -auto-approve`

---

## Local Prometheus + Grafana Dashboard

Run the backend on port `8000`, then start local observability:

```bash
cd backend/observability
docker compose up -d
```

- Prometheus: `http://localhost:9090` scraping `http://host.docker.internal:8000/metrics`
- Grafana: `http://localhost:3000` (`admin` / `changeme`) — import `backend/observability/grafana-dashboard.json`
