# LUMEN — Deployment & Operations Guide

## 1. Architecture Summary (Zero Paid Dependencies by Default)

- **Frontend:** React + Vite (`npm run build` -> `dist/`), deployable on Vercel (`vercel.json`) or static hosting.
- **Backend:** FastAPI + Uvicorn (`backend/app/main.py`), deployable on Render (`render.yaml`) or any Python 3.12 host.
- **Database:** MongoDB (`pymongo.AsyncMongoClient`), e.g. MongoDB Atlas M0 free tier or local MongoDB Community Server.
- **Authentication:** Google Sign-In only (`GOOGLE_CLIENT_ID`, RS256 Google JWKS verification + `HttpOnly, SameSite=Lax` LUMEN session cookies).
- **AI Teaching:** Google Gemini API (`GEMINI_API_KEY`, `gemini-3.5-flash-lite` default, `x-goog-api-key` header) with deterministic fallback.
- **Expressive Voice:** Hosted Hugging Face Space `Qwen/Qwen3-TTS` (`/generate_voice_design` via `gradio_client`) with browser `SpeechSynthesis` fallback.

---

## 2. Production Backend Environment Variables (`backend/.env` or Host Secrets)

Never commit `.env` or real secrets. Use `.env.example` as a placeholder reference:

```env
# Database (MongoDB)
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB_NAME=lumen
MONGODB_TIMEOUT_MS=5000

# Google Sign-In & Session Signing
GOOGLE_CLIENT_ID=<your-google-oauth-client-id>.apps.googleusercontent.com
LUMEN_AUTH_SECRET=<random-64-char-hex-secret>
LUMEN_SESSION_TTL_SECONDS=86400
LUMEN_COOKIE_SECURE=true

# CORS (Explicit frontend origins only; never *)
LUMEN_CORS_ORIGINS=https://your-lumen-frontend.vercel.app

# Gemini AI Instructor
LUMEN_AI_PROVIDER=gemini
GEMINI_API_KEY=<your-gemini-api-key>
LUMEN_AI_MODEL=gemini-3.5-flash-lite
LUMEN_AI_TIMEOUT_SECONDS=8.0
LUMEN_AI_MAX_REQUESTS_PER_MINUTE=30

# Qwen3-TTS (Optional; disabled by default)
TTS_ENABLED=false
TTS_PROVIDER=qwen3
TTS_SPACE_ID=Qwen/Qwen3-TTS
TTS_API_NAME=/generate_voice_design
TTS_LANGUAGE=English
TTS_MAX_TEXT_LENGTH=1200
TTS_TIMEOUT=90.0
TTS_HF_TOKEN=
```

---

## 3. Google OAuth Configuration
1. Open Google Cloud Console -> **APIs & Services -> Credentials -> Create OAuth Client ID (Web application)**.
2. Add your frontend origins (`http://localhost:3000`, `http://localhost:5173`, `https://your-lumen-frontend.vercel.app`) to **Authorized JavaScript origins**.
3. Copy the Client ID into `GOOGLE_CLIENT_ID` on the backend. No Google client secret is required in the frontend.

---

## 4. Health Check, Backups & Recovery
- **Health Endpoint:** `GET /api/health` returns `status: "ok"` and `database: "connected" | "unconfigured" | "unavailable"`.
- **MongoDB Indexes:** Automatically initialized on FastAPI startup via `ensure_indexes()` (`backend/app/core/database.py`).
- **Backups & Recovery:**
  - **Local / Self-Hosted:** Schedule `mongodump --uri="$MONGODB_URI" --archive=lumen-backup.gz --gzip` and restore via `mongorestore --uri="$MONGODB_URI" --archive=lumen-backup.gz --gzip`.
  - **MongoDB Atlas:** Enable automated daily snapshots (Atlas M0/flex) or periodic `mongodump` exports.

---

## 5. Free-Tier Constraints & Limitations
- **Hugging Face ZeroGPU (`Qwen/Qwen3-TTS`):** 60-second execution cap per call and free daily ZeroGPU quota; ~20–30s generation latency. `TTS_ENABLED` defaults to `false`, and browser `SpeechSynthesis` provides instant fallback.
- **Gemini Free Tier:** Subject to Google AI Studio RPM/RPD limits; rate-limited or failed calls fall back cleanly to deterministic explanations.
- **Render / Static Free Tiers:** Cold starts may occur after inactivity; keep `MONGODB_TIMEOUT_MS` >= 5000ms.
