# LUMEN Deployment Guide (Vercel + Render + Supabase)

## 1. CI/CD Pipeline (`.github/workflows/ci.yml`)
- Runs on every push and pull request targeting `main`.
- **Frontend job:** `npm ci`, `npm test` (`vitest run`), `npm run test:engine`, `npm run build`.
- **Backend job:** `pip install -r backend/requirements-dev.txt`, `python -m pytest backend/tests -v` (including JS/Python cross-engine checks), and `/api/health` startup verification without production secrets.

## 2. Backend Deployment (Render — `render.yaml`)
- **Root Directory:** `backend`
- **Build Command:** `pip install -r requirements.txt` (runtime-only; excludes `pytest`)
- **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- **Health Check:** `/api/health`
- **Required Render Environment Variables (set in Render Dashboard, never in Git):**
  - `LUMEN_CORS_ORIGINS` — exact Vercel frontend origin(s), e.g., `https://lumen.vercel.app` (never `*`)
  - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`
  - `LUMEN_FEEDBACK_STORAGE=supabase`, `LUMEN_LEARNING_STORAGE=supabase`
  - Optional AI: `LUMEN_AI_PROVIDER=gemini`, `LUMEN_AI_API_KEY=<key>`, `LUMEN_AI_MODEL=gemini-2.5-flash`

## 3. Frontend Deployment (Vercel — `vercel.json`)
- **Build Command:** `npm run build` (`dist/`)
- **SPA Routing:** `vercel.json` rewrites all paths to `/index.html`.
- **Required Vercel Environment Variables (set in Vercel Dashboard):**
  - `VITE_API_BASE_URL` — Render backend API URL ending in `/api` (e.g., `https://lumen-backend.onrender.com/api`)
  - Optional Auth: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (never put `SUPABASE_SERVICE_ROLE_KEY` or `LUMEN_AI_API_KEY` in `VITE_*` variables!)

## 4. Persistent Infrastructure Warning
- Render's container filesystem is **ephemeral** and not shared across multiple instances.
- **Do not** deploy student learning records, feedback, or multi-instance rate limits to ephemeral local SQLite in production: configure Supabase PostgreSQL (`supabase/migrations/001`–`004`) and a shared rate-limit store for multi-instance deployments.
- Review and run Supabase SQL migrations manually with backups before deploying schema-dependent backend releases.

## 5. Error Monitoring (Sentry — Optional)
- **Backend:** Set `LUMEN_SENTRY_DSN`, `LUMEN_ENV=production`, and `LUMEN_SENTRY_ENABLED=true` in Render (`LUMEN_SENTRY_TRACES_SAMPLE_RATE=0.0` by default).
- **Frontend:** Set `VITE_SENTRY_DSN` and `VITE_APP_ENV=production` in Vercel.
- **Privacy & Safety:** Both `backend/app/core/monitoring.py` and `src/services/monitoring.js` scrub `Authorization`, `x-goog-api-key`, `Bearer` tokens, API keys, and `studentContext`, ignore expected `4xx` validation errors, and degrade silently if monitoring is unreachable or unset.
