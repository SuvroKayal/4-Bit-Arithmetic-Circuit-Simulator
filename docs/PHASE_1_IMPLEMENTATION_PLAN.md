# LUMEN — Phase 1 Implementation Specification
**Status:** Planning Specification Only (No migrations, auth code, or engine changes implemented)
**Date:** 2026-12-18
**References:** [MASTER_SPEC.md](../MASTER_SPEC.md), [docs/ADAPTIVE_AI_AUDIT.md](ADAPTIVE_AI_AUDIT.md), [docs/INSTRUCTOR_IMPLEMENTATION.md](INSTRUCTOR_IMPLEMENTATION.md)

---

## 0. Unified Phase Numbering (Resolving Roadmap Inconsistencies)

Previous documents used separate numbering schemes (`INSTRUCTOR_IMPLEMENTATION.md` called `operationMap` "Phase 1", while `ADAPTIVE_AI_AUDIT.md` split Database and Auth into Phases 1 and 2). Going forward, LUMEN uses one canonical sequence where **database and authentication foundations are completed together in Phase 1 before any persistent personalized learning or Adaptive AI**:

| Phase | Canonical Name | Scope |
| --- | --- | --- |
| **Baseline (Done)** | Core Simulator & Stateless Instructor | 6 deterministic circuits, `operation_mapping.py`, Guided/Interactive `InstructorPanel`, stateless `ai_teaching_service.py`. |
| **Phase 0 (Done)** | Architecture, UI & Security Audit | `MASTER_SPEC.md`, `docs/ADAPTIVE_AI_AUDIT.md`, and this `docs/PHASE_1_IMPLEMENTATION_PLAN.md`. |
| **Phase 1 (This Spec)** | **Database, Auth, Ownership, Event/Profile Schema & Privacy** | PostgreSQL + SQLAlchemy 2.x + Alembic, student registration/login, HttpOnly cookie sessions, backend ownership enforcement, learning event/profile tables, `localStorage` import, and data export/deletion. |
| **Phase 2** | **Deterministic Mastery & Misconception Engine** | Backend `MasteryCalculator`, `MisconceptionEngine` anchored to `operation_mapping.py`, `mastery_snapshots`, and `learning_recommendations`. |
| **Phase 3** | **Honest AI Mentor & Adaptive Teaching** | Extend `GeminiTeachingProvider` & `DeterministicFallbackProvider` with honest diagnosis, minimal PII-free context, and `instructorOrchestrator.js` integration. |
| **Phase 4** | **My Learning Intelligence Dashboard & UI Refresh** | Student-only `/app/dashboard`, minimal dashboard-style landing page (`/`), and Soft Pearl (`#F2F0E9`) / Deep Midnight Teal (`#0B3048`) / Lime (`#B9F12F`) light theme. |

---

## 1. PostgreSQL Database Architecture

- **Engine:** PostgreSQL 16+ (local dev via Docker/native Windows PostgreSQL; managed PostgreSQL in production).
- **Driver & Sync/Async Choice:** Current FastAPI routes in `backend/app/api/routes/` (`circuits.py`, `instructor.py`, `feedback.py`, `health.py`) are synchronous (`def`). To avoid mixing async/sync event-loop hazards, Phase 1 standardizes on **synchronous SQLAlchemy 2.x** with **`psycopg[binary]` (psycopg3)** and FastAPI's threadpool, using `QueuePool` (`pool_size=5`, `max_overflow=10`, `pool_pre_ping=True`).
- **Configuration (`backend/app/core/config.py`):**
  - Add `DatabaseSettings` (`LUMEN_DATABASE_URL`, `LUMEN_DB_ECHO=false`) and `AuthSettings` (`LUMEN_SESSION_SECRET`, `LUMEN_SESSION_TTL_HOURS=168`, `LUMEN_COOKIE_SECURE=false` in local HTTP dev / `true` in HTTPS prod) alongside existing `AISettings`.
  - Update `.env.example` (without secrets) to document `LUMEN_DATABASE_URL` and `LUMEN_SESSION_SECRET`.
- **Health Check (`backend/app/api/routes/health.py`):**
  - Extend `GET /api/health` to run a lightweight `SELECT 1` check when `LUMEN_DATABASE_URL` is configured and report `"persistence": "postgresql"` (or `"in-memory"` when unconfigured in stateless test mode), without breaking existing `test_health_endpoint`.

---

## 2. SQLAlchemy Models & Alembic Migration Strategy

### 2.1 Proposed Backend Files
- `backend/app/db/base.py`: `DeclarativeBase` with naming conventions (`ix_`, `uq_`, `ck_`, `fk_`, `pk_`) so Alembic generates deterministic constraint names.
- `backend/app/db/session.py`: `create_engine`, `SessionLocal = sessionmaker(...)`, and `get_db()` FastAPI dependency yielding a `Session` with rollback-on-exception.
- `backend/app/models/`:
  - `student.py`: `Student`, `StudentSession`
  - `learning.py`: `LearningSession`, `CircuitActivity`, `ChallengeAttempt`, `ConceptMastery`, `MisconceptionRecord`, `MasterySnapshot`, `LearningRecommendation`
- `backend/requirements.txt` (Phase 1 additions when implementing): `sqlalchemy>=2.0.35,<3.0.0`, `alembic>=1.14.0,<2.0.0`, `psycopg[binary]>=3.2.0,<4.0.0`, `pwdlib[argon2]>=0.2.1,<1.0.0`.

### 2.2 Alembic Strategy
- Initialize Alembic in `backend/alembic/` (`alembic.ini` in `backend/`).
- Configure `backend/alembic/env.py` to read `LUMEN_DATABASE_URL` from `app.core.config` and import `app.db.base.Base.metadata`.
- **Rules:**
  - Never use `Base.metadata.create_all()` in application startup (`backend/app/main.py`).
  - Every schema change requires a versioned migration in `backend/alembic/versions/` with both `upgrade()` and `downgrade()`.
  - CI/local verification must test `alembic upgrade head` -> `alembic downgrade -1` -> `alembic upgrade head` against a clean PostgreSQL database.

---

## 3. Student Registration and Authentication

- **Endpoints (`backend/app/api/routes/auth.py`, mounted at `/api/auth` in `backend/app/main.py`):**
  - `POST /api/auth/register`: Validates `email`, `password` (min 8 chars, max 128 chars), and `displayName` via Pydantic (`backend/app/schemas/auth.py`). Normalizes email (`strip().lower()`), rejects duplicate emails with `409 Conflict`, creates `Student` + initial `StudentSession`, and sets the session cookie.
  - `POST /api/auth/login`: Verifies email + password against `password_hash` (constant-time Argon2id verify; dummy hash check on unknown email to prevent timing enumeration). Returns `401 Unauthorized` on failure; creates `StudentSession` and sets cookie on success.
  - `POST /api/auth/logout`: Marks current `StudentSession.revoked_at = now()` and clears the session cookie (`204 No Content`).
  - `GET /api/auth/me`: Returns `{ id, email, displayName, createdAt }` for the authenticated student (`401` if unauthenticated).
- **Frontend Auth Integration:**
  - `src/services/api.js`: Update `request()` to include `credentials: 'include'` so cookies flow through Vite's `/api` proxy (`vite.config.js`). Add `registerStudent`, `loginStudent`, `logoutStudent`, `fetchCurrentStudent`.
  - Add `src/context/AuthContext.jsx` and `src/pages/auth/AuthPage.jsx` (`/login`, `/register`), wired into `src/App.jsx` and `src/routes/AppRoutes.jsx` to protect `/app/*` personalized routes while keeping `/` and `/about` public.

---

## 4. Secure Session Management and Password Hashing

- **Password Hashing (`backend/app/core/security.py`):**
  - Use **Argon2id** via `pwdlib[argon2]`. Never store plaintext passwords or reversible hashes.
- **Session Tokens:**
  - Generate 32-byte cryptographically random opaque tokens (`secrets.token_urlsafe(32)`).
  - Store only `SHA-256(token)` in `student_sessions.token_hash`; send the raw token only inside an **HttpOnly, SameSite=Lax** cookie (`lumen_session`), `Path=/api`, `Secure=True` when `LUMEN_COOKIE_SECURE=true`.
- **CORS & CSRF (`backend/app/main.py`):**
  - Update `CORSMiddleware`: keep explicit origins (`http://localhost:3000`, `http://127.0.0.1:3000`, `http://localhost:5173`, `http://127.0.0.1:5173` — never `*`) and set `allow_credentials=True`.
  - Enforce `Origin`/`Referer` allowlist validation on state-changing cookie-authenticated requests (`POST`, `DELETE`) as defense-in-depth alongside `SameSite=Lax`.

---

## 5. Backend-Enforced Student Record Ownership

- **Dependency (`backend/app/api/deps.py`):**
  - `get_current_student(request: Request, db: Session = Depends(get_db)) -> Student` reads `lumen_session` cookie, hashes it, looks up an unrevoked, unexpired `StudentSession`, and returns the `Student` row (or raises `401`).
- **Ownership Rules:**
  - Every repository method (`backend/app/repositories/`) requires `student_id: UUID` from `get_current_student`, **never** from request JSON, query params, or URL path params.
  - All `SELECT`, `UPDATE`, and `DELETE` queries filter by `Model.student_id == current_student.id`.
  - No teacher, admin, or cross-student inspection endpoints exist in this release.

---

## 6. Learning Event and Student Profile Schema

Phase 1 creates the full relational foundation in PostgreSQL so Phase 2+ calculators do not require disruptive table rewrites:

| Table | Purpose & Key Columns | Constraints & Indexes |
| --- | --- | --- |
| `students` | Account identity (`id`, `email`, `password_hash`, `display_name`, `created_at`, `updated_at`) | `UNIQUE(email)` |
| `student_sessions` | Revocable server-side sessions (`id`, `student_id`, `token_hash`, `expires_at`, `revoked_at`, `created_at`) | `FK student_id CASCADE`, `UNIQUE(token_hash)`, `IX(student_id, expires_at)` |
| `learning_sessions` | Study session boundaries (`id`, `student_id`, `started_at`, `ended_at`, `active_circuit_id`) | `FK student_id CASCADE`, `IX(student_id, started_at DESC)` |
| `circuit_activities` | Visits, simulations, lesson steps, truth-table checks (`id`, `student_id`, `learning_session_id`, `circuit_id`, `activity_type`, `inputs_json`, `is_correct`, `hint_used`, `created_at`) | `FK student_id CASCADE`, `FK learning_session_id SET NULL`, `IX(student_id, circuit_id, created_at DESC)` |
| `challenge_attempts` | Challenge submissions & hints (`id`, `student_id`, `challenge_id`, `circuit_id`, `submitted_inputs_json`, `is_correct`, `hint_count`, `attempt_number`, `created_at`) | `FK student_id CASCADE`, `CHECK(hint_count >= 0)`, `IX(student_id, challenge_id, created_at DESC)` |
| `concept_mastery` | Per-concept deterministic mastery (`id`, `student_id`, `concept_key`, `circuit_id`, `mastery_score`, `confidence`, `attempts_total`, `attempts_correct`, `hints_used_total`, `updated_at`) | `FK student_id CASCADE`, `CHECK(mastery_score BETWEEN 0 AND 1)`, `UNIQUE(student_id, concept_key)` |
| `misconception_records` | Evidence-backed misconceptions (`id`, `student_id`, `misconception_code`, `concept_key`, `circuit_id`, `status`, `occurrence_count`, `evidence_json`, `first_seen_at`, `last_seen_at`) | `FK student_id CASCADE`, `UNIQUE(student_id, misconception_code, circuit_id)` |
| `mastery_snapshots` | Time-series progress (`id`, `student_id`, `concept_key`, `mastery_score`, `recorded_at`) | `FK student_id CASCADE`, `IX(student_id, concept_key, recorded_at DESC)` |
| `learning_recommendations` | Deterministic next-step items (`id`, `student_id`, `circuit_id`, `concept_key`, `reason_code`, `priority`, `status`, `created_at`, `completed_at`) | `FK student_id CASCADE`, `IX(student_id, status, priority)` |

- **Phase 1 Event Endpoints (`backend/app/api/routes/learning.py`):**
  - `POST /api/learning/sessions` (start/resume learning session)
  - `POST /api/learning/events` (record `circuit_visit`, `simulate`, `challenge_attempt`, `hint_used`, `lesson_step`)
  - `GET /api/learning/profile` (return current student's persisted counts, recent activities, and challenge history)

---

## 7. Migration Strategy for Existing `localStorage` Learning Progress

Currently `src/utils/progressStore.js` stores `{ circuitsVisited, challengesAttempted, challengesSolved }` under `localStorage` key `'lumen-progress'`.

1. **Authoritative Switch:** Once authenticated, PostgreSQL is the single source of truth; `progressStore.js` is never used to overwrite server records on subsequent logins.
2. **One-Time Import Endpoint (`POST /api/learning/import-local`):**
   - Immediately after a student's first registration or login, if `'lumen-progress'` contains non-empty valid IDs and has not yet been marked migrated (tracked via a local flag `lumen-progress-migrated:<studentId>`), the frontend offers/performs a one-time idempotent import of `circuitsVisited` and `challengesSolved` into `circuit_activities` / `challenge_attempts` (tagged `source="localStorage-migration"`).
   - Server validates every `circuit_id` and `challenge_id` against `backend/app/circuits/registry.py` and the known challenge list, ignoring invalid entries.
   - After `200 OK`, local progress is cleared or marked migrated so switching accounts on the same browser never leaks one student's `localStorage` into another student's account.

---

## 8. Student Data Export and Deletion

- **Endpoints (`backend/app/api/routes/students.py`, mounted at `/api/students`):**
  - **`GET /api/students/me/export`:** Authenticated-only. Queries all 9 student-scoped tables for `current_student.id` and returns a downloadable JSON bundle (`Content-Disposition: attachment; filename="lumen-student-export.json"`, excluding `password_hash` and `token_hash`).
  - **`DELETE /api/students/me`:** Authenticated-only. Requires password re-confirmation in request body (`{ "password": "..." }`) to prevent CSRF/accidental deletion, revokes all `student_sessions`, deletes the `students` row (cascading to all child tables via `ON DELETE CASCADE`), clears the `lumen_session` cookie, and returns `204 No Content`.

---

## 9. Database Backup and Recovery Considerations

- **Automated Backups:** Schedule daily `pg_dump --format=custom --no-owner` snapshots of the PostgreSQL database to encrypted off-host storage with retention (e.g., 7 daily, 4 weekly).
- **Pre-Migration Safety:** Always take a `pg_dump` snapshot immediately before running `alembic upgrade head` in staging/production.
- **Recovery Testing:** Periodically verify `pg_restore` into an isolated test database and confirm `alembic current` matches expected schema revision.
- **PII Minimization:** No sensitive personal data beyond `email` and `display_name` is stored; `password_hash` and `token_hash` are one-way digests.

---

## 10. Backend and Frontend Testing Strategy

### 10.1 Backend Tests (`backend/tests/`)
- **Existing Suites (Must Remain Green):** `test_circuits.py`, `test_operation_mapping.py`, `test_instructor_ai.py`, `test_api.py`.
- **New Phase 1 Test Suites:**
  - `test_auth.py`: Register, duplicate email `409`, login success/failure (`401`), cookie flags (`HttpOnly`, `SameSite=Lax`), logout revocation, `/api/auth/me` authenticated vs unauthenticated.
  - `test_ownership.py`: Two-student isolation tests verifying Student A cannot read, export, or delete Student B's learning sessions, activities, or attempts, and verifying forged `student_id` fields in JSON payloads are ignored/rejected (`422`).
  - `test_learning_events.py`: Recording circuit visits, challenge attempts, hints, and `localStorage` import validation (rejecting unknown `circuit_id`/`challenge_id`).
  - `test_privacy_export_delete.py`: Verifying `GET /api/students/me/export` excludes hashes/secrets and `DELETE /api/students/me` requires password confirmation, cascades deletion, and invalidates sessions.
  - **Test DB Isolation:** Run against a dedicated test PostgreSQL database (or transactional rollback fixture) with `alembic upgrade head` executed in session setup.

### 10.2 Frontend Tests (`src/test/`)
- **Existing Suites (Must Remain Green):** `App.test.jsx`, `challenges.test.js`, `instructor.test.js`, `voiceAndAi.test.js`, plus `npm run test:engine`.
- **New Phase 1 Tests:**
  - `auth.test.jsx`: Login/register form validation, protected `/app/*` redirect when unauthenticated, `Enter LUMEN` navigation, and logout state clearing.
  - `migration.test.js`: Mocked `POST /api/learning/import-local` one-time migration from `localStorage` without cross-account leakage.
  - `privacy.test.jsx`: Data export trigger and account deletion confirmation modal flow.
