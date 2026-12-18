# LUMEN Architecture

## System Overview

LUMEN is structured as a decoupled full-stack web application:

- **Frontend:** React + Vite SPA (`src/`) with a Vite dev-server proxy forwarding `/api/*` to the backend.
- **Backend:** Python FastAPI service (`backend/app/`) exposing deterministic circuit simulation, metadata, truth-table, health, and demo feedback endpoints.

## Frontend Architecture

- **Routing (`src/App.jsx`, `src/routes/AppRoutes.jsx`):** `BrowserRouter` separates public routes (`/`, `/explore`, `/about`) from the engineering application (`/app/circuits`, `/app/circuits/:category`, `/app/circuit/:circuitId`, `/app/feedback`), with `/app`, `/app/dashboard`, and legacy `/workspace/*` redirecting directly to `/app/circuits` (and `/features`, `/how-it-works` redirecting to `/about`).
- **Layouts (`src/layouts/`):**
  - `PublicLayout`: Clean header (`Explore circuits`, `About`, `Enter LUMEN`) and footer.
  - `WorkspaceLayout`: Focused sidebar (`Circuit Library`, `Feedback & Suggestions`, `About`), topbar with theme toggle, and main content area.
- **Pages (`src/pages/`):** Separated into `public/` (`HomePage`, `SimplePage`, `ExplorePage`), `workspace/` (`LibraryPage` with 6 implemented circuits + `Suggest a Circuit` tile, `FeedbackPage`, `NotFoundPage`), and `circuits/` (`CircuitPage.jsx`).
- **State & Source of Truth:** FastAPI is the authoritative source for both simulations (`POST /api/circuits/{id}/simulate`) and truth tables (`GET /api/circuits/{id}/truth-table`). `CircuitPage` and `TruthTable` reset state whenever `circuitId` changes, use `AbortController` to discard stale responses, and explicitly label any local offline fallback (`offline fallback`) if the backend is unreachable.
- **API Client (`src/services/api.js`):** Centralized `fetch` wrapper with `ApiError`, client-side `validateCircuitInputs`, and `AbortSignal` support.
- **Diagrams (`src/components/CircuitDiagram.jsx`, `src/components/circuits/svg/`, `src/components/circuits/diagrams/`):** Reusable SVG primitives (`CircuitWire`, `LogicGate`, `MultiplexerBlock`, `SignalNode`, `CircuitStage`) compose dedicated gate-level and multi-stage schematics (`Mux4to1Diagram`, `FullAdderDiagram`, `Adder4BitDiagram`, `FullSubtractorDiagram`, `Subtractor4BitDiagram`, `ArithmeticUnitDiagram`). All wire, gate, and stage states derive directly from backend `gates`, `stages`, `operandMux`, and `selected` fields.
- **Adding a New Circuit:**
  1. Add a pure Python engine in `backend/app/circuits/` returning `inputs`, `outputs`, `steps`, and intermediate `gates`/`stages`.
  2. Register its metadata, Pydantic input schema, simulator, and truth table in `backend/app/circuits/registry.py` and `backend/app/services/simulation_service.py`.
  3. Add matching metadata in `src/data.js`, fallback/validation in `src/circuitEngine.js` and `src/services/api.js`, and a dedicated SVG diagram in `src/components/circuits/diagrams/`.

## Backend Architecture

- **API Layer (`backend/app/api/routes/`):** Thin FastAPI routers (`health.py`, `circuits.py`, `feedback.py`, `instructor.py`) with no embedded calculation logic.
- **Service Layer (`backend/app/services/simulation_service.py`):** Maps `circuit_id` to Pydantic input schemas and circuit engines, converting `ValidationError` into structured `422` responses.
- **Engine Layer (`backend/app/circuits/`):** Pure Python functions with zero web framework dependencies, plus `operation_mapping.py` which converts simulation outputs into deterministic, dependency-ordered `CircuitOperation` steps bound to stable SVG element and wire IDs (`SimulationResponse.operationMap`). See [docs/INSTRUCTOR_IMPLEMENTATION.md](INSTRUCTOR_IMPLEMENTATION.md).
- **Security & Error Handling:** `create_app()` configures explicit CORS origins (`LUMEN_CORS_ORIGINS`) and a global exception handler that returns `500` without leaking stack traces.
- **Rate Limiting (`backend/app/services/rate_limiter.py`):**
  - Enforced as a FastAPI dependency (`enforce_instructor_rate_limit`) on `POST /api/instructor/explain`, independent of Gemini response generation.
  - **Identity:** Uses hashed `sub` (`user:<sha256_prefix>`) from a verified HS256 Bearer JWT (`SUPABASE_JWT_SECRET`, validating signature, `alg`, `exp`, `nbf`, `iss` when `SUPABASE_URL`/`LUMEN_JWT_ISSUER` is set, and `sub`) when present, otherwise client IP. Frontend-supplied student IDs are never trusted. `X-Forwarded-For` / `X-Real-IP` are honored only when the direct peer IP matches `LUMEN_TRUSTED_PROXIES`.
  - **Storage Backends:** `memory` (thread-safe sliding window for local dev) and `sqlite` (stdlib `sqlite3` WAL mode + `busy_timeout=5000` + `BEGIN IMMEDIATE` transactions for single-host persistence and multi-worker sharing on one local disk). Multi-host horizontal deployments require a shared external store (Redis or PostgreSQL) rather than local SQLite.
  - **Failure Behaviour:** Returns HTTP `429` with `Retry-After` only when the request limit is exceeded; fails closed with HTTP `503` (`Retry-After`) when `LUMEN_RATE_LIMIT_FAIL_CLOSED=true` and storage is unavailable.
- **Persistent Feedback (`backend/app/services/feedback_store.py`, `backend/app/api/routes/feedback.py`):**
  - Replaces in-memory feedback storage with `SQLiteFeedbackStore` (default local persistence, WAL mode) or `SupabaseFeedbackStore` (`supabase/migrations/002_feedback_submissions.sql` via backend-only `SUPABASE_SERVICE_ROLE_KEY`).
  - Validates required/non-blank fields and optional `circuitId`, rejects duplicates (`409`), and returns `503` without internal details on storage errors.
  - `GET /api/feedback` requires a verified JWT (`401` otherwise) and returns only `student_id == verified_student_id`. While Supabase Auth is not yet active on the frontend, `POST /api/feedback` accepts anonymous demo submissions (`student_id = NULL`) without storing PII.
- **Student Auth & Adaptive Learning Records (`backend/app/core/auth.py`, `backend/app/api/routes/auth.py`, `backend/app/api/routes/learning.py`, `backend/app/services/learning_store.py`, `backend/app/services/adaptive_foundation.py`):**
  - Supports Supabase asymmetric (`ES256`, `RS256` via JWKS) and symmetric (`HS256`) JWT verification (`exp`, `nbf`, `iss`, `aud`, `sub`, plus logout token revocation).
  - `/api/learning/*` endpoints require `require_current_student` (`401` unauthenticated) and isolate all sessions, events, `concept_mastery`, `misconception_records`, and `learning_recommendations` strictly to `student.student_id`.
  - `compute_mastery_metrics()` refuses to invent mastery scores when `attempts_total < 3` (`masteryScore=None`, `evidenceStatus="insufficient_data"`), and `build_adaptive_teacher_context()` distinguishes verified repeated mistakes (`occurrence_count >= 2`) from suspected single-occurrence mistakes.
- **AI Explanation Caching (`backend/app/services/explanation_cache.py`):**
  - Bounded `SQLiteExplanationCache` (default, WAL mode) or `MemoryExplanationCache` keyed by SHA-256 of `(promptVersion, provider, model, circuitId, level, operation, inputs, outputs)`.
  - Personalized payloads (`studentId`, `studentContext`, `adaptiveContext`, `personalized`) bypass shared caching. Failed, incomplete, or `deterministic-fallback` responses are never cached, and cache failures never break AI or circuit simulation.
- **Suggested Circuit Workflow (`backend/app/api/routes/suggestions.py`, `backend/app/services/suggestion_store.py`, `supabase/migrations/004_circuit_suggestions.sql`):**
  - Authenticated-only `POST /api/suggestions` and `GET /api/suggestions` enforce student ownership (`require_current_student`), duplicate-hash rejection (`409`), and strict `status = 'pending'`.
  - No self-approval endpoint is exposed to ordinary students; approval (`accepted` / `rejected`) is performed out-of-band by authorized maintainers via Supabase Dashboard or service-role CLI, and official `GET /api/circuits` remains completely isolated.
- **Circuit Sharing (`src/utils/circuitUrlParams.js`, `CircuitToolbar.jsx`):** `buildCircuitShareUrl` serializes only validated circuit inputs/operations (never student PII), paired with a Copy Link action and manual URL fallback.
- **Backend Dependencies:** Runtime packages live in `backend/requirements.txt` (`fastapi`, `pydantic`, `uvicorn[standard]`, `httpx`), while test dependencies (`pytest`) live in `backend/requirements-dev.txt`.
- **Error Monitoring (`backend/app/core/monitoring.py`, `src/services/monitoring.js`, `ErrorBoundary.jsx`):** Optional Sentry Envelope reporting (`LUMEN_SENTRY_DSN` / `VITE_SENTRY_DSN`) captures unexpected `500`/render exceptions while scrubbing secrets, headers, and student learning context, and ignoring expected `4xx` validation errors.
- **Reading-First Typography & Focus Mode (`src/styles/tokens.css`, `WorkspaceLayout.jsx`):** Uses semantic typography tokens (`--text-page-title`, `--text-section-title`, `--text-subheading`, `--text-body`, `--text-explanation`, `--text-supporting`, `--text-meta`, `--leading-reading`, `--measure-reading`) and a persistent distraction-free Reading Mode (`data-reading-mode`) in `WorkspaceLayout`.
