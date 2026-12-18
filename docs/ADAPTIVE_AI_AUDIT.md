# LUMEN — Adaptive AI Architecture & Phase 0 Audit

**Audit Date:** 2026-12-18
**Status:** Planning & Architecture Audit (No DB migrations, auth, or engine edits implemented yet)
**Scope:** Gap analysis of the current LUMEN codebase against confirmed Adaptive AI, PostgreSQL persistence, student-only authentication, Honest AI Mentor, and privacy requirements.

---

## 1. Confirmed Product Decisions

1. **Persistent Backend Database (PostgreSQL):**
   - LUMEN will use **PostgreSQL** as the authoritative store for all student learning records.
   - **SQLAlchemy 2.x** + **Alembic** are selected for ORM/Core modeling and schema migrations within FastAPI.
   - `localStorage` (`src/utils/progressStore.js`) must **not** be the authoritative source of student learning records (it remains strictly a non-authoritative offline/UI cache).
2. **Student-Only Inspection Permissions:**
   - Initial release supports **student-only inspection**: each student can view only their own learning records.
   - No cross-student inspection and no teacher/admin dashboard in this release.
   - Ownership and authorization are enforced strictly on the backend; frontend-supplied student IDs are never trusted for authorization.
3. **Authenticated Student Identity:**
   - Persistent individual learning records require authenticated student identity (`POST /api/auth/register`, `login`, `logout`, `me`).
4. **Student Intelligence Profile:**
   - Persist learning sessions, circuit activities, challenge attempts, correct/incorrect answers, hint usage, concept mastery, repeated mistakes, identified misconceptions, progress over time, and recommendations/completed activities.
5. **Honest AI Mentor:**
   - Deterministic backend logic computes all performance metrics, mastery scores, and misconception evidence.
   - `GeminiTeachingProvider` (preserving the existing `AITeachingProvider` abstraction) delivers pedagogical explanations and guidance without inventing scores, agreeing automatically, or offering generic praise.
6. **Privacy & Data Management:**
   - Student record isolation, secure sessions, minimal anonymized AI context sharing, self-service data export, self-service account/data deletion, and safe migration/backup practices.

---

## 2. Current Codebase Audit & Component Mapping

### 2.1 Existing Files Verified
- **Backend Entry & Config:**
  - `backend/app/main.py`: FastAPI app factory, CORS (`localhost:3000`, `127.0.0.1:3000`, `localhost:5173`, `127.0.0.1:5173`, `allow_credentials=False`), global 500 handler, mounts `/api/health`, `/api/circuits`, `/api/feedback`, `/api/instructor`.
  - `backend/app/core/config.py`: `AISettings` dataclass reading `LUMEN_AI_*` via `os.getenv()`. No database URL, session secret, or auth config exists yet.
  - `backend/requirements.txt`: `fastapi`, `pydantic`, `uvicorn[standard]`, `pytest`, `httpx`. No `sqlalchemy`, `alembic`, PostgreSQL driver, or password-hashing library installed yet.
- **Circuit Engines (Unchanged / Verified):**
  - `backend/app/circuits/` (`multiplexer.py`, `full_adder.py`, `adder_4bit.py`, `full_subtractor.py`, `subtractor_4bit.py`, `arithmetic_unit.py`, `operation_mapping.py`, `registry.py`) and `backend/app/services/simulation_service.py`.
- **AI Instructor Layer:**
  - `backend/app/api/routes/instructor.py`: `POST /api/instructor/explain` (unauthenticated, stateless).
  - `backend/app/schemas/instructor.py`: `InstructorExplainRequest` / `InstructorExplainResponse` (`source`: `"ai"` | `"deterministic-fallback"`).
  - `backend/app/services/ai_teaching_service.py`: `AITeachingProvider` protocol, `DeterministicFallbackProvider`, `GeminiTeachingProvider`, `OpenAITeachingProvider`, in-memory `_REQUEST_TIMESTAMPS` rate limiter, and `explain_operation_with_ai()`.
- **Frontend State, Learning & API Client:**
  - `src/services/api.js`: `fetch` wrapper against `VITE_API_BASE_URL || '/api'` (no `credentials: 'include'`, no auth/event/profile endpoints).
  - `src/utils/progressStore.js`: `localStorage` key `'lumen-progress'` storing `circuitsVisited`, `challengesAttempted`, `challengesSolved`.
  - `src/utils/instructorOrchestrator.js` & `src/components/circuits/InstructorPanel.jsx`: Client-side Guided/Interactive lesson orchestrator consuming `operationMap`.
  - `src/components/circuits/ChallengesPanel.jsx` & `src/data/challenges.js`: 18 deterministic challenges (3 per circuit) validated locally/against simulation without backend persistence.
  - `src/routes/AppRoutes.jsx`: `/app` and `/app/dashboard` currently redirect to `/app/circuits` (`LibraryPage.jsx`).

### 2.2 Target Component Mapping & Gap Analysis

| Target Component | Existing Mapped Files | Missing Implementation |
| --- | --- | --- |
| **1. Authentication & Identity Layer** | `backend/app/main.py` (CORS), `src/services/api.js` | User/session DB tables, password hashing (`pwdlib`/Argon2id), HttpOnly cookie session middleware/dependency (`get_current_student`), `auth` routes (`/api/auth/*`), `allow_credentials=True` CORS update, frontend AuthContext & login/register UI. |
| **2. Learning Event Collector** | `src/utils/progressStore.js`, `src/components/circuits/ChallengesPanel.jsx`, `src/pages/circuits/CircuitPage.jsx` | Backend `POST /api/learning/events` & session endpoints, Pydantic event schemas (`challenge_attempt`, `hint_used`, `step_answer`, `circuit_visit`), frontend buffered/non-blocking event dispatcher. |
| **3. Student Data Repository** | `backend/app/api/routes/feedback.py` (in-memory only), `src/utils/progressStore.js` (`localStorage`) | PostgreSQL connection pool, SQLAlchemy 2.x models, Alembic migrations, repository layer enforcing `student_id == current_student.id` on every query. |
| **4. Deterministic Mastery Calculator** | `src/utils/progressStore.js` (completion % only) | Backend deterministic mastery service computing per-concept/per-circuit mastery scores (`0.0`–`1.0`), accuracy trends, hint penalties, and confidence levels from persisted events. |
| **5. Misconception Detection Engine** | `backend/app/circuits/operation_mapping.py` (gate-level truth anchor) | Backend rule-based misconception classifier mapping wrong answers/gate errors (e.g., `XOR` vs `OR`, carry/borrow propagation, two's-complement `NOT(B)+1`) to structured misconception codes and evidence counts. |
| **6. Adaptive Teaching Engine** | `backend/app/services/ai_teaching_service.py`, `backend/app/schemas/instructor.py` | Backend adaptive context assembler combining deterministic mastery + verified mistake + misconception evidence into strict, honest-mentor prompts and next-step recommendations. |
| **7. Gemini Teaching Provider** | `GeminiTeachingProvider` in `backend/app/services/ai_teaching_service.py` | Extended prompt contract & response schema supporting honest mistake diagnosis, uncertainty distinction, and measurable-progress motivation while preserving `AITeachingProvider` and deterministic fallback. |
| **8. Lesson Orchestrator** | `src/utils/instructorOrchestrator.js`, `src/components/circuits/InstructorPanel.jsx` | Integration with backend event logging (step answers, hints) and adaptive mentor responses/recommendations while keeping offline deterministic playback intact. |
| **9. My Learning Intelligence Dashboard** | `src/routes/AppRoutes.jsx` (redirects `/app/dashboard`), `src/pages/workspace/LibraryPage.jsx` | Dedicated `/app/dashboard` student-only view displaying mastery per concept/circuit, repeated mistakes, active misconceptions, progress over time, recommendations, and privacy export/delete controls. |

---

## 3. Technical Evaluations

### 3.1 Database & ORM Evaluation (PostgreSQL + SQLAlchemy + Alembic)
- **PostgreSQL** is preferred for relational integrity (`FOREIGN KEY`, `CHECK`, `UNIQUE`), `TIMESTAMPTZ`, `JSONB` for structured circuit inputs/outputs/evidence snapshots, and concurrent multi-session writes.
- **SQLAlchemy 2.x** (`Mapped`, `mapped_column`, declarative models) integrates cleanly with FastAPI dependencies and Pydantic v2 (`from_attributes=True`). Using `psycopg` (v3) or `asyncpg` + `sqlalchemy[asyncio]` avoids blocking the FastAPI event loop; synchronous `psycopg` with FastAPI's threadpool is also viable if keeping existing sync route style (`instructor.py`, `circuits.py`).
- **Alembic** provides versioned, reviewable migrations (`alembic/versions/`) with `upgrade` and `downgrade` scripts, preventing ad-hoc `create_all()` drift in production.

### 3.2 Authentication Evaluation (FastAPI + React + Vite Proxy)
- **Recommended Approach:** Email + password authentication with **Argon2id** password hashing (`pwdlib[argon2]`), **server-side opaque session tokens** (or short-lived JWT) stored in an **HttpOnly, SameSite=Lax** cookie (`Secure=True` in production), backed by a `student_sessions` table for instant revocation on logout/password change/account deletion.
- **Why HttpOnly Cookie over `localStorage` Bearer JWT:** `localStorage` tokens are readable by any XSS payload; HttpOnly cookies cannot be read by JavaScript, work seamlessly through Vite's `/api` proxy (`vite.config.js` already proxies `/api` to `http://127.0.0.1:8000`), and require only `allow_credentials=True` on FastAPI's `CORSMiddleware` (with explicit origins, already configured) plus `credentials: 'include'` in `src/services/api.js` and CSRF origin/token checks on state-changing requests.
- **Ownership Enforcement:** Every protected endpoint uses a `get_current_student` FastAPI dependency derived solely from the verified session cookie. Request bodies and URL paths never dictate `student_id`.

---

## 4. Relational Schema Design (PostgreSQL)

All student-owned tables enforce `student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE` and backend query filtering `WHERE student_id = :current_student_id`.

1. **`students`**: `id (UUID PK)`, `email (CITEXT UNIQUE NOT NULL)`, `password_hash (TEXT NOT NULL)`, `display_name (VARCHAR(80) NOT NULL)`, `created_at (TIMESTAMPTZ)`, `updated_at (TIMESTAMPTZ)`.
2. **`student_sessions`**: `id (UUID PK)`, `student_id (FK -> students.id CASCADE)`, `token_hash (TEXT UNIQUE NOT NULL)`, `expires_at (TIMESTAMPTZ NOT NULL)`, `revoked_at (TIMESTAMPTZ NULL)`, `created_at (TIMESTAMPTZ)`. Index: `(student_id, expires_at)`.
3. **`learning_sessions`**: `id (UUID PK)`, `student_id (FK)`, `started_at (TIMESTAMPTZ)`, `ended_at (TIMESTAMPTZ NULL)`, `active_circuit_id (VARCHAR(64) NULL)`. Index: `(student_id, started_at DESC)`.
4. **`circuit_activities`**: `id (UUID PK)`, `student_id (FK)`, `learning_session_id (FK -> learning_sessions.id SET NULL)`, `circuit_id (VARCHAR(64) NOT NULL)`, `activity_type (VARCHAR(32) NOT NULL)` (`visit`, `simulate`, `lesson_step`, `truth_table`), `inputs_json (JSONB)`, `is_correct (BOOLEAN NULL)`, `hint_used (BOOLEAN DEFAULT FALSE)`, `created_at (TIMESTAMPTZ)`. Index: `(student_id, circuit_id, created_at DESC)`.
5. **`challenge_attempts`**: `id (UUID PK)`, `student_id (FK)`, `challenge_id (VARCHAR(64) NOT NULL)`, `circuit_id (VARCHAR(64) NOT NULL)`, `submitted_inputs_json (JSONB NOT NULL)`, `is_correct (BOOLEAN NOT NULL)`, `hint_count (INT NOT NULL DEFAULT 0 CHECK (hint_count >= 0))`, `attempt_number (INT NOT NULL DEFAULT 1)`, `created_at (TIMESTAMPTZ)`. Indexes: `(student_id, challenge_id, created_at DESC)`, `(student_id, is_correct)`.
6. **`concept_mastery`**: `id (UUID PK)`, `student_id (FK)`, `concept_key (VARCHAR(64) NOT NULL)`, `circuit_id (VARCHAR(64) NULL)`, `mastery_score (NUMERIC(4,3) NOT NULL CHECK (mastery_score BETWEEN 0 AND 1))`, `confidence (VARCHAR(16) NOT NULL)` (`low`, `medium`, `high`), `attempts_total (INT NOT NULL DEFAULT 0)`, `attempts_correct (INT NOT NULL DEFAULT 0)`, `hints_used_total (INT NOT NULL DEFAULT 0)`, `updated_at (TIMESTAMPTZ)`. Unique: `(student_id, concept_key)`.
7. **`misconception_records`**: `id (UUID PK)`, `student_id (FK)`, `misconception_code (VARCHAR(64) NOT NULL)`, `concept_key (VARCHAR(64) NOT NULL)`, `circuit_id (VARCHAR(64) NOT NULL)`, `status (VARCHAR(16) NOT NULL)` (`suspected`, `verified`, `resolved`), `occurrence_count (INT NOT NULL DEFAULT 1)`, `evidence_json (JSONB NOT NULL)`, `first_seen_at (TIMESTAMPTZ)`, `last_seen_at (TIMESTAMPTZ)`. Unique: `(student_id, misconception_code, circuit_id)`.
8. **`mastery_snapshots`**: `id (UUID PK)`, `student_id (FK)`, `concept_key (VARCHAR(64) NOT NULL)`, `mastery_score (NUMERIC(4,3) NOT NULL)`, `recorded_at (TIMESTAMPTZ NOT NULL)`. Index: `(student_id, concept_key, recorded_at DESC)` (supports progress-over-time charts).
9. **`learning_recommendations`**: `id (UUID PK)`, `student_id (FK)`, `circuit_id (VARCHAR(64) NOT NULL)`, `concept_key (VARCHAR(64) NOT NULL)`, `reason_code (VARCHAR(64) NOT NULL)`, `priority (INT NOT NULL DEFAULT 1)`, `status (VARCHAR(16) NOT NULL)` (`pending`, `completed`, `dismissed`), `created_at (TIMESTAMPTZ)`, `completed_at (TIMESTAMPTZ NULL)`. Index: `(student_id, status, priority)`.

---

## 5. Honest AI Mentor Contract

- **Deterministic Source of Truth:** All correctness checks, `mastery_score` values, `misconception_records`, and `attempts_correct / attempts_total` ratios are computed strictly in Python by the deterministic backend—never by an LLM.
- **Pedagogical Rules for `GeminiTeachingProvider` & `DeterministicFallbackProvider`:**
  1. Explicitly state when a student's answer is **incorrect** and explain *why* using actual gate/signal values from `operation_mapping.py`.
  2. Never use automatic agreement ("Great job!" / "You're close!" when wrong) or generic praise.
  3. Distinguish **verified mistakes** (contradicting deterministic gate output) from **uncertain diagnoses** (single isolated slip vs. repeated pattern with `occurrence_count >= 2`).
  4. Reference recorded recurring misconceptions when `status == "verified"`.
  5. Motivate using **measurable improvement** supplied by the backend (e.g., delta between `mastery_snapshots`), never fabricated scores.
- **Minimal AI Context Sharing:** Payloads sent to `GeminiTeachingProvider` / `OpenAITeachingProvider` contain only `circuitId`, `operation`, anonymized `concept_key`, deterministic `mastery_score`, and `misconception_code`—never `student_id`, `email`, `display_name`, or session tokens.

---

## 6. Privacy & Data Management

- **Record Isolation:** Strict `student_id` scoping on all queries; `404`/`403` on missing or unowned resources without leaking existence.
- **Self-Service Export (`GET /api/students/me/export`):** Returns a structured JSON bundle of the authenticated student's profile, activities, challenge attempts, mastery, misconceptions, and recommendations.
- **Self-Service Deletion (`DELETE /api/students/me`):** Revokes all `student_sessions` and cascades deletion across all student tables (`ON DELETE CASCADE`), returning confirmation.
- **Backups & Migration Safety:** Automated PostgreSQL `pg_dump` before production Alembic upgrades; backward-compatible schema changes (expand-and-contract) where possible; never store secrets in repo or frontend bundle.

---

## 7. Revised Phased Implementation Roadmap

| Phase | Scope | Key Dependencies |
| --- | --- | --- |
| **Phase 1: Database Foundation** | Add PostgreSQL config, SQLAlchemy 2.x, Alembic, and initial relational schema migration. | None (prerequisite for all persistence). |
| **Phase 2: Student Authentication & Ownership** | Implement `students` + `student_sessions`, Argon2id hashing, HttpOnly cookie sessions, `get_current_student` dependency, CORS `allow_credentials=True`, and frontend Auth UI. | Phase 1. |
| **Phase 3: Learning Event Collector & Profile Persistence** | Implement `/api/learning/sessions` & `/api/learning/events`, persist circuit activities, challenge attempts, and hints; keep `progressStore.js` as offline-only fallback. | Phases 1 & 2. |
| **Phase 4: Deterministic Mastery & Misconception Engine** | Implement `MasteryCalculator` (scores + `mastery_snapshots`) and `MisconceptionEngine` anchored to `operation_mapping.py`, plus `learning_recommendations`. | Phase 3. |
| **Phase 5: Honest AI Mentor & Adaptive Teaching** | Extend `AITeachingProvider` (`GeminiTeachingProvider` + `DeterministicFallbackProvider`) and `instructorOrchestrator.js` with honest diagnosis, minimal context sharing, and adaptive hints. | Phase 4 + existing `ai_teaching_service.py`. |
| **Phase 6: My Learning Intelligence Dashboard & Privacy** | Build `/app/dashboard` student-only view, progress-over-time visualization, and `GET /api/students/me/export` + `DELETE /api/students/me`. | Phases 2–5. |

---

## 8. Technical Risks & Migration Considerations

1. **Sync vs. Async Database Driver Mismatch:** Existing FastAPI routes (`circuits.py`, `instructor.py`) are synchronous. Mixing async SQLAlchemy with sync routes or blocking `psycopg2` inside `async def` routes can degrade concurrency. *Mitigation:* Standardize on either sync SQLAlchemy + `psycopg` in `def` routes or `asyncpg` + `async def` consistently.
2. **Vite Proxy & Cookie Auth in Local Dev:** `allow_credentials=False` in `backend/app/main.py` will drop session cookies once auth is added. *Mitigation:* Enable `allow_credentials=True` with explicit `localhost:3000` / `127.0.0.1:3000` origins and `SameSite=Lax`.
3. **Offline Fallback vs. Authoritative DB:** `src/circuitEngine.js` and `src/utils/progressStore.js` allow offline use. *Mitigation:* Clearly label unauthenticated/offline sessions as local-only and avoid overwriting authenticated PostgreSQL records with stale `localStorage` data.
4. **LLM Latency & Non-Compliance:** Gemini may still attempt generic praise or hallucinate numbers. *Mitigation:* Enforce strict JSON schema output, server-side prompt constraints, and deterministic fallback on timeout (`LUMEN_AI_TIMEOUT_SECONDS`) or invalid JSON.
5. **Migration Safety:** Running unreviewed Alembic migrations on a live DB risks data loss. *Mitigation:* Require `pg_dump` backups, tested `downgrade()` paths, and CI migration checks against an ephemeral PostgreSQL instance.

---

## 9. UI Audit — Landing Page, Entry Flow, and Theme Palettes

### 9.1 Current Landing Page & Routing Inspection
- **`src/pages/public/HomePage.jsx` (243 lines):**
  - Renders `HeroInteractiveCircuit` (live `FullAdderDiagram` + `simulateFullAdder` + bit toggles), a 5-card `FEATURES` section ("How LUMEN works"), a 6-card `library-section` (`CircuitCard` thumbnails), a 4-step `LEARNING_STEPS` section ("Four steps from input to intuition"), and a bottom `cta-band`.
- **`src/layouts/PublicLayout.jsx`:**
  - `PublicHeader` renders `Logo`, `Explore circuits` (`/explore`), `About` (`/about`), `ThemeToggle`, and `Enter LUMEN` (`/app/circuits`).
  - `Footer` renders platform/application links and a `Demo release` / `No account required` status block.
- **`src/routes/AppRoutes.jsx`:**
  - `/` → `HomePage`, `/explore` → `ExplorePage`, `/about` → `SimplePage`.
  - `/app` and `/app/dashboard` currently redirect (`<Navigate to="/app/circuits" replace />`) to `LibraryPage`.

### 9.2 Landing Page Simplification Plan
LUMEN's landing page (`/`) must transition from a multi-section marketing/demo page into a **minimal, professional, dashboard-style entry point**:

- **Keep:**
  - Clean LUMEN identity (`Logo`, tagline/title, concise platform description).
  - Prominent `Enter LUMEN` primary CTA button.
  - Minimal `PublicHeader` (`Logo`, `ThemeToggle`, `Enter LUMEN`) and compact footer.
- **Remove or Simplify:**
  - **Remove** `HeroInteractiveCircuit` (no interactive circuit simulator or `simulateFullAdder` on `/`).
  - **Remove** `FEATURES` ("How LUMEN works"), `library-section` (6-circuit showcase grid), `LEARNING_STEPS` ("Four steps from input to intuition"), and redundant bottom `cta-band`.
  - **Simplify** `/explore` and `/about` links or keep them secondary/non-intrusive so `/` stays focused on entering the application.
  - **Move/Preserve** all interactive circuit simulators, Circuit Library, Instructor, and My Learning Intelligence Dashboard strictly inside `/app/*` after entering the application.

### 9.3 `Enter LUMEN` Application Entry Flow
- **Current behavior:** `Enter LUMEN` links directly to `/app/circuits`.
- **Target behavior (with Auth + Dashboard):**
  - `Enter LUMEN` navigates to `/app` (application entry route).
  - If the student has an active authenticated session, `/app` routes to `/app/dashboard` (*My Learning Intelligence Dashboard*), with direct navigation to `/app/circuits` (*Circuit Library*) and `/app/circuit/:circuitId` (*Simulator Labs*).
  - If unauthenticated, `/app` routes to the student login/registration view (and redirects back to `/app/dashboard` or the requested `/app/*` route after sign-in).
  - Before Phase 2/6 are implemented, `/app` continues to resolve cleanly without breaking existing routes.

### 9.4 Theme Palette Audit & Implementation Plan
- **Current `src/styles.css` (lines 1–50, 101–109):**
  - `:root` (Light theme) currently uses Warm Light Grey (`#D6D2CB`) as `--canvas`, Jet Black (`#080808`) as `--ink`, and Electric Lime (`#D9FF36`) as `--accent` / `--lime`.
  - `.button-primary` and `.button-light` reference `--lime` and `--black` directly instead of semantic theme tokens (`--accent`, `--accent-ink`, `--accent-border`).
  - `:root[data-theme="dark"]` uses Jet Black (`#080808`), Warm Light Grey (`#D6D2CB`), and Electric Lime (`#D9FF36`).
- **Target Light Theme Palette (Confirmed):**
  - **Soft Pearl (`#F2F0E9`):** Primary background (`--canvas`) and light-tinted derived surface tokens (`--panel`, `--panel-alt`, `--diagram-bg`).
  - **Deep Midnight Teal (`#0B3048`):** Primary dark surfaces, primary text (`--ink`), structural borders/strokes (`--gate-stroke`, `--accent-border`), and accent button ink (`--accent-ink`).
  - **Lime (`#B9F12F`):** Primary accent (`--accent`), active wire highlights (`--wire-active`), and primary CTA (`Enter LUMEN`)—used sparingly for high contrast and visual clarity.
- **Target Dark Theme Palette (Preserved):**
  - Keep `:root[data-theme="dark"]` unchanged: Jet Black (`#080808`), Warm Light Grey (`#D6D2CB`), Electric Lime (`#D9FF36`).
- **Consistency Rules:**
  - Replace hardcoded `--lime` / `--black` usages in `.button-primary`, `.button-light`, and SVG/component styles with semantic tokens (`--accent`, `--accent-ink`, `--accent-border`) so Light (`#F2F0E9` / `#0B3048` / `#B9F12F`) and Dark (`#080808` / `#D6D2CB` / `#D9FF36`) switch cleanly via `ThemeToggle` (`data-theme`).
