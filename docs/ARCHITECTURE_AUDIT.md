# LUMEN — Architecture & Codebase Audit

**Audit Date:** 2026-12-19  
**Baseline Commit:** `840b346` (`feat(branding): replace LUMEN logo and favicon`)  
**Purpose:** Establish an accurate baseline of what is implemented, partial, or missing before Phase 2 (MongoDB + Google Sign-In) and Phase 3 (Free-Form Circuit Builder).

---

## 1. Feature Classification

### 1.1 Implemented and Verified (via Automated Tests & Build)
- **Six Predefined Study Circuit Engines (Python + JS):**
  - `mux-4to1`, `full-adder`, `adder-4bit`, `full-subtractor`, `subtractor-4bit`, `arithmetic-unit` in `backend/app/circuits/` and `src/circuitEngine.js`.
  - Cross-engine parity verified across all combinations (`backend/tests/test_circuits.py`, `test/circuits.test.mjs`, `backend/tests/test_cross_engine.py`), plus `operationMap` traces (`test_operation_mapping.py`).
- **Gemini AI Teaching Service:**
  - `backend/app/services/ai_teaching_service.py` (`GeminiTeachingProvider` using `x-goog-api-key` header, `gemini-3.5-flash-lite` default, `DeterministicFallbackProvider`), `/api/instructor/explain`, and `/api/instructor/ask-why` (`backend/app/api/routes/instructor.py`).
  - Verified with `backend/.env` loading (`load_backend_env` in `backend/app/core/config.py`) and mocked tests (`test_instructor_ai.py`, `test_ask_why.py`, `test_voice_teacher_foundation.py`).
- **Qwen3-TTS Integration & Browser Voice Fallback:**
  - `backend/app/services/tts_service.py` (`Qwen3TTSProvider` via `gradio_client` targeting `Qwen/Qwen3-TTS` `/generate_voice_design`), `POST /api/voice/speak` (`backend/app/api/routes/voice.py`), bounded in-memory LRU cache, per-request `tempfile.TemporaryDirectory()` cleanup, and frontend Listen/Pause/Resume/Stop controls with `segmentTextForSpeech` and `SpeechSynthesis` fallback (`src/components/circuits/PredictionResultStrip.jsx`, `src/utils/voiceEngine.js`, `test_voice_tts.py`, `expressiveTtsPrep.test.jsx`).
- **Branding, Themes & Reading-First UI:**
  - Official white pixel **L** logo (`public/lumen-logo.png`, `src/components/common/Logo.jsx`) and multi-size favicons (`index.html`).
  - Light Theme (`#0B3048` bg / `#F2F0E9` fg / `#B9F12F` accent) and Dark Theme (`#080808` bg / `#D6D2CB` fg / `#D9FF36` accent) in `src/styles/tokens.css`, plus Reading Mode (`WorkspaceLayout.jsx`).
  - Minimal pixel-tech Landing Page (`src/pages/public/HomePage.jsx`) with zero circuit visuals.
- **Supporting Utilities:** URL state sharing (`src/utils/circuitUrlParams.js`), Speech-to-Text question input (`src/utils/voiceEngine.js`), rate limiting (`backend/app/services/rate_limiter.py`), and optional Sentry monitoring (`backend/app/core/monitoring.py`, `src/services/monitoring.js`).

### 1.2 Implemented but Not Fully Verified
- **Live Browser Responsive Visual Inspection:** Stage 19 landing page, student dashboard, and Light/Dark themes pass Vitest/JSDOM tests and `vite build`, but live browser rendering at `360px`–`1920px` could not be inspected automatically because headless Chrome DevTools was unavailable.
- **Full Browser-to-Qwen3-TTS E2E Playback:** `synthesize_speech` was verified live from Python, and frontend playback was verified with mocks; live browser playback with `TTS_ENABLED=true` awaits manual server testing.

### 1.3 Partially Implemented
- **Authentication & Identity (`supabase` legacy):**
  - `src/services/supabaseAuth.js`, `backend/app/core/auth.py`, and `backend/app/api/routes/auth.py` implement JWT/JWKS verification and Supabase OAuth callback parsing, **not** direct Google Sign-In + MongoDB user records.
- **Learning Records, Feedback & Circuit Suggestions (`sqlite` / `supabase` legacy):**
  - `backend/app/services/learning_store.py`, `feedback_store.py`, `suggestion_store.py`, `adaptive_foundation.py`, and `supabase/migrations/001..004.sql` implement local SQLite + optional Supabase REST persistence, **not** MongoDB.
- **Student Dashboard (`src/pages/workspace/LibraryPage.jsx`):**
  - Displays welcome, overview, continue learning, recommendations, and recent activity using `localStorage` (`src/utils/progressStore.js`) and optional `/api/learning/profile`, rather than MongoDB-backed sessions and saved custom circuits.

### 1.4 Not Implemented
- **Free-Form Circuit Builder (Simulator):** Drag-and-drop gate/component canvas, interactive wire drawing/routing, move/delete/reconnect, switch/indicator placement, custom circuit graph validation, and saving/reopening user-built circuits.
- **Sequential Circuit Simulation Engine:** Stateful, clock-driven simulation for flip-flops, latches, registers, and counters.
- **MongoDB Persistence Layer:** MongoDB client, collections, indexes, and repositories.
- **Direct Google Sign-In Only:** Google ID token / OAuth flow independent of Supabase.
- **Automatic Live AI Explanations:** Debounced, stale-response-safe automatic Gemini explanations synchronized with every meaningful circuit change.

### 1.5 Planned
- Consolidated 5-phase roadmap defined in `MASTER_SPEC.md` (Section 13).

---

## 2. Architecture Conflicts & Legacy References to Replace

`MASTER_SPEC.md` previously documented PostgreSQL/SQLAlchemy/Alembic + Argon2id cookies, while Stages 1–20 introduced Supabase + SQLite scaffolding. Both are now superseded by the locked architecture decisions (**MongoDB** + **Google Sign-In only**).

**Existing Supabase & SQLite references to replace in Phase 2:**
- **Frontend:** `src/services/supabaseAuth.js`, `src/test/supabaseFoundation.test.js`, `src/pages/workspace/LibraryPage.jsx` (session/profile integration), `src/services/api.js` (bearer token source).
- **Backend:** `backend/app/core/config.py` (`FeedbackSettings`, `LearningSettings`, `SuggestionSettings`, `AuthSettings` Supabase/SQLite fields), `backend/app/api/routes/auth.py`, `backend/app/services/feedback_store.py`, `backend/app/services/learning_store.py`, `backend/app/services/suggestion_store.py`, `backend/app/services/explanation_cache.py` (SQLite cache option), `backend/app/services/rate_limiter.py` (SQLite backend option).
- **Migrations & Config:** `supabase/migrations/001_student_progress.sql` through `004_circuit_suggestions.sql`, `.env.example` (`VITE_SUPABASE_*`, `SUPABASE_*`, `LUMEN_*_DB_PATH`).
- **Tests:** `backend/tests/test_auth_and_learning.py`, `test_feedback_persistence.py`, `test_circuit_suggestions.py`, `test_rate_limiting.py`, `test_explanation_cache.py` (update storage assertions when migrating to MongoDB).
