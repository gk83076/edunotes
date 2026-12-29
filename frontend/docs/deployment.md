# Frontend Deployment Guide (Free Hosting + GitHub Actions)

## 1. Automated Tests & Free GitHub Pages Deploy
Every push or PR runs `npm test` (24 Vitest tests across playback, Intro, Legal, Feedback, UI components, API client, and PDF export) plus production `vite build`.

To enable automatic free deployment to **GitHub Pages** on push to `main`:
1. In your GitHub repo settings, go to **Settings → Pages** and select **Source: GitHub Actions**.
2. Go to **Settings → Secrets and variables → Actions → Variables** and add:
   - `ENABLE_PAGES` = `true`
   - `VITE_API_BASE_URL` = your Cloud Run backend URL (e.g. `https://edunotes-api-xxxx-uc.a.run.app`)
   - `VITE_BASE_PATH` = `/<your-frontend-repo-name>/` *(only if hosted on `username.github.io/repo-name/`, leave `/` for custom domain)*
   - `VITE_GOOGLE_CLIENT_ID` *(optional)* = your Google OAuth Web Client ID
3. Also set `CORS_ORIGINS` in the backend repository secrets to match your Pages origin (e.g. `https://username.github.io`).

## 2. Optional Container Deploy (Cloud Run)
A multi-stage `Dockerfile` + `nginx.conf` is also included if you prefer deploying the frontend container to Cloud Run:

```bash
docker build --build-arg VITE_API_BASE_URL=https://YOUR_BACKEND_URL -t edunotes-frontend .
docker run -p 8080:8080 edunotes-frontend
```
