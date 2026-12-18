# LUMEN — Complete Codebase Audit (22 Backlog Items)

**Audit Date:** 2026-12-18 (Updated post-Priority Zero & Priority 1–3 foundation; Stage 17 Reading-First Typography & Focus Mode added)
**Current Baseline Verification:**
- `backend\.venv\Scripts\python.exe -m pytest backend\tests -v`: **27 passed**
- `npm test` (`vitest run`): **14 files, 42 tests passed**

> **Stage 18 Update (Gemini Configuration & Voice Teacher Foundation):** Added dependency-free `backend/.env` loading (skipped during `pytest`), `GEMINI_API_KEY` fallback in `get_ai_settings()`, `gemini-3.5-flash-lite` default model, sanitized 401/403/429/5xx/timeout fallback reasons, and conversational `history` + `studentAnswer` + TTS Listen/Stop interruption support across `/api/instructor/ask-why`, `CircuitPage.jsx`, and `PredictionResultStrip.jsx`.
- `npm run test:engine` (`node --test test/circuits.test.mjs`): **6 passed**
- `npm run build` (`vite build`): **Succeeded**

---

## Summary Table

| # | Item | Status | Severity |
| --- | --- | --- | --- |
| 1 | Arithmetic-unit truth table | Already Fixed | High |
| 2 | Backend error handling (502/503/504 & fallback) | Already Fixed | High |
| 3 | Environment-based CORS | Already Fixed | High |
| 4 | Gemini API key transmission | Already Fixed | High |
| 5 | Rate limiting (multi-worker / per-IP) | Already Fixed | Medium |
| 6 | Explanation caching | Already Fixed | Medium |
| 7 | Dependencies (runtime vs dev separation) | Already Fixed | Low |
| 8 | Feedback persistence | Already Fixed | Medium |
| 9 | CircuitPage decomposition | Already Fixed | Medium |
| 10 | CSS organization & cleanup | Already Fixed | Low |
| 11 | JS / Python cross-engine consistency tests | Already Fixed | High |
| 12 | Circuit diagrams accessibility | Already Fixed | Low |
| 13 | Mobile schematics (360px) | Already Fixed | Medium |
| 14 | Contrast audit | Already Fixed | Medium |
| 15 | Ask Why one-click explanation | Already Fixed | Low |
| 16 | Speech input (STT) | Already Fixed | Low |
| 17 | Student accounts & progress (Supabase) | Partially Implemented | High |
| 18 | Circuit contribution (Suggest a Circuit) | Already Fixed | Low |
| 19 | Share links (Copy Link action) | Already Fixed | Low |
| 20 | Documentation consolidation | Already Fixed | Low |
| 21 | CI and deployment | Already Fixed | Medium |
| 22 | Error tracking (Sentry/comparable) | Already Fixed | Low |

---

## Detailed Findings (All 22 Items)

### A. Functional Bugs

#### 1. Arithmetic-unit truth table
- **Current implementation:** Fixed in `src/circuitEngine.js` (`truthTableFor('arithmetic-unit')`) and `backend/app/circuits/arithmetic_unit.py` (`truth_table_arithmetic_unit()`) to iterate `a` (`0..15`), `b` (`0..15`), and `operation` (`add`, `sub`, `inc`, `dec`) for all **1,024** rows.
- **Issue exists?** No (resolved and covered by `backend/tests/test_circuits.py` and `test/circuits.test.mjs`).
- **Evidence:** `src/circuitEngine.js`, `backend/app/circuits/arithmetic_unit.py`, `backend/tests/test_circuits.py`, `test/circuits.test.mjs`.
- **Severity:** High.
- **Recommended solution:** Maintain full 1,024-row deterministic coverage.
- **Dependencies / risks:** None.
- **Verification method:** `pytest` + `node --test`.
- **Status:** Already Fixed.

#### 2. Backend error handling
- **Current implementation:** `isFallbackEligibleError()` in `src/services/api.js` classifies network errors and HTTP `>= 500` (`502`, `503`, `504`, `500`) as eligible for deterministic offline fallback in `CircuitPage.jsx` (`executeSimulation`) and `TruthTable.jsx`, while preserving `4xx` validation/not-found errors.
- **Issue exists?** No (resolved and covered by `src/test/errorFallback.test.jsx`).
- **Evidence:** `src/services/api.js` (`isFallbackEligibleError`), `src/pages/circuits/CircuitPage.jsx`, `src/components/circuits/TruthTable.jsx`, `src/test/errorFallback.test.jsx`.
- **Severity:** High.
- **Recommended solution:** Keep current error-classification boundary.
- **Dependencies / risks:** None.
- **Verification method:** `npm test` (`src/test/errorFallback.test.jsx`).
- **Status:** Already Fixed.

#### 3. CORS
- **Current implementation:** `get_cors_origins()` in `backend/app/core/config.py` reads `LUMEN_CORS_ORIGINS` (comma-separated) with local dev defaults and strips wildcard `*`, wired into `CORSMiddleware` in `backend/app/main.py` and documented in `.env.example`.
- **Issue exists?** No (resolved and covered by `test_cors_origins_from_env_and_wildcard_rejection` in `backend/tests/test_api.py`).
- **Evidence:** `backend/app/core/config.py` (`get_cors_origins`), `backend/app/main.py` (`create_app`), `backend/tests/test_api.py`.
- **Severity:** High.
- **Recommended solution:** Set `LUMEN_CORS_ORIGINS` in production environment variables.
- **Dependencies / risks:** None.
- **Verification method:** `pytest backend/tests/test_api.py`.
- **Status:** Already Fixed.

---

### B. Backend and Security

#### 4. Gemini API key
- **Current implementation:** `GeminiTeachingProvider.generate_explanation` (`backend/app/services/ai_teaching_service.py`) sends the API key exclusively in the `x-goog-api-key` HTTP header (`headers={"x-goog-api-key": self.settings.api_key}`) and never in the request URL, logs, or fallback responses.
- **Issue exists?** No (resolved and covered by `backend/tests/test_instructor_ai.py`).
- **Evidence:** `backend/app/services/ai_teaching_service.py`, `backend/tests/test_instructor_ai.py`.
- **Severity:** High.
- **Recommended solution:** Keep header-based authentication and backend-only key storage.
- **Dependencies / risks:** None.
- **Verification method:** `pytest backend/tests/test_instructor_ai.py`.
- **Status:** Already Fixed.

#### 5. Rate limiting
- **Current implementation:** `backend/app/services/rate_limiter.py` enforces per-user (verified HS256 JWT `sub`/`exp`/`nbf`/`iss` when configured) or per-IP (trusted-proxy-aware) sliding-window limits on `POST /api/instructor/explain` (`HTTP 429` + `Retry-After` on limit exceeded; `HTTP 503` + `Retry-After` when storage fails in fail-closed mode), with `memory` and `sqlite` (WAL + `busy_timeout` + `BEGIN IMMEDIATE`) backends configured via `LUMEN_RATE_LIMIT_*`.
- **Issue exists?** No for single-host / single-disk deployments (covered by `backend/tests/test_rate_limiting.py`). Multi-host horizontal scaling requires a shared Redis/PostgreSQL backend.
- **Evidence:** `backend/app/services/rate_limiter.py`, `backend/app/api/routes/instructor.py`, `backend/app/core/config.py`, `backend/tests/test_rate_limiting.py`.
- **Severity:** Medium.
- **Recommended solution:** Use `LUMEN_RATE_LIMIT_STORAGE=sqlite` for single-host multi-worker deployments; add a Redis backend if scaling horizontally across multiple hosts.
- **Dependencies / risks:** None for current single-host deployment.
- **Verification method:** `pytest backend/tests/test_rate_limiting.py`.
- **Status:** Already Fixed.

#### 6. Explanation caching
- **Current implementation:** `backend/app/services/explanation_cache.py` provides bounded (`max_entries=500` LRU), TTL-expiring (`3600s`) caching in `SQLiteExplanationCache` / `MemoryExplanationCache` keyed by `(promptVersion, provider, model, circuitId, level, operation, inputs, outputs)`. Personalized payloads bypass shared caching, failed/fallback responses are never cached, and cache errors degrade safely.
- **Issue exists?** No (covered by `backend/tests/test_explanation_cache.py`).
- **Evidence:** `backend/app/services/explanation_cache.py`, `backend/app/services/ai_teaching_service.py`, `backend/app/core/config.py`, `backend/tests/test_explanation_cache.py`.
- **Severity:** Medium.
- **Recommended solution:** Configure `LUMEN_AI_CACHE_*` environment variables per deployment.
- **Dependencies / risks:** Bump `LUMEN_AI_PROMPT_VERSION` whenever prompt templates change.
- **Verification method:** `pytest backend/tests/test_explanation_cache.py`.
- **Status:** Already Fixed.

#### 7. Dependencies
- **Current implementation:** `backend/requirements.txt` contains only production runtime packages (`fastapi`, `pydantic`, `uvicorn[standard]`, `httpx`), while `backend/requirements-dev.txt` includes `-r requirements.txt` plus `pytest` for development/testing. `package.json` separates `dependencies` and `devDependencies`.
- **Issue exists?** No (verified runtime app startup without `pytest` and test suite with `requirements-dev.txt`).
- **Evidence:** `backend/requirements.txt`, `backend/requirements-dev.txt`, `package.json`, `README.md`.
- **Severity:** Low.
- **Recommended solution:** Install `backend/requirements.txt` in production containers and `backend/requirements-dev.txt` in CI/dev environments.
- **Dependencies / risks:** None.
- **Verification method:** Fresh venv runtime import + `pytest backend/tests`.
- **Status:** Already Fixed.

#### 8. Feedback persistence
- **Current implementation:** `backend/app/services/feedback_store.py` persists feedback to `SQLiteFeedbackStore` (default local persistence) or `SupabaseFeedbackStore` (`supabase/migrations/002_feedback_submissions.sql` via backend-only service-role key), with duplicate-hash rejection (`409`), `503` storage error handling, optional `circuitId`/`explanationId`/`activityType` context, and authenticated-only `GET /api/feedback` ownership filtering.
- **Issue exists?** No for persistence/ownership (covered by `backend/tests/test_feedback_persistence.py`). Unauthenticated `POST /api/feedback` remains permitted for demo use (`student_id=NULL`) until Supabase Auth is enabled.
- **Evidence:** `backend/app/services/feedback_store.py`, `backend/app/api/routes/feedback.py`, `backend/app/schemas/feedback.py`, `supabase/migrations/002_feedback_submissions.sql`, `backend/tests/test_feedback_persistence.py`.
- **Severity:** Medium.
- **Recommended solution:** Set `LUMEN_FEEDBACK_STORAGE=supabase` and `SUPABASE_SERVICE_ROLE_KEY` in production.
- **Dependencies / risks:** Requires `SUPABASE_JWT_SECRET` for authenticated `GET /api/feedback`.
- **Verification method:** `pytest backend/tests/test_feedback_persistence.py`.
- **Status:** Already Fixed.

---

### C. Frontend Architecture

#### 9. CircuitPage
- **Current implementation:** `src/pages/circuits/CircuitPage.jsx` (~165 lines) composes `useCircuitSimulation`, `useInstructorLesson`, `CircuitToolbar`, `CircuitControlsBar`, `CircuitDiagram`, `PredictionResultStrip`, `StepLearningPanel`, `InstructorPanel`, and `CircuitLearningTabs`, with `comparePrediction` extracted to `src/utils/predictionCompare.js`.
- **Issue exists?** No (refactored with zero behavioral regressions, verified by `App.test.jsx` and `predictionCompare.test.js`).
- **Evidence:** `src/pages/circuits/CircuitPage.jsx`, `src/hooks/useCircuitSimulation.js`, `src/hooks/useInstructorLesson.js`, `src/components/circuits/CircuitToolbar.jsx`, `src/components/circuits/CircuitControlsBar.jsx`, `src/components/circuits/CircuitLearningTabs.jsx`, `src/utils/predictionCompare.js`.
- **Severity:** Medium.
- **Recommended solution:** Maintain clean separation between hooks and presentation components.
- **Dependencies / risks:** None.
- **Verification method:** `npm test` + `npm run build`.
- **Status:** Already Fixed.

#### 10. CSS
- **Current implementation:** `src/styles.css` is now a clean `@import` manifest loading modular stylesheets (`src/styles/tokens.css`, `base.css`, `layout.css`, `pages.css`, `circuits.css`, `responsive.css`), with duplicate `@media` blocks consolidated and both Light (`#0B3048` / `#F2F0E9` / `#B9F12F`) and Dark (`#080808` / `#D6D2CB` / `#D9FF36`) themes preserved.
- **Issue exists?** No (verified via `npm test` and `vite build`).
- **Evidence:** `src/styles.css`, `src/styles/tokens.css`, `src/styles/base.css`, `src/styles/layout.css`, `src/styles/pages.css`, `src/styles/circuits.css`, `src/styles/responsive.css`.
- **Severity:** Low.
- **Recommended solution:** Keep new styles scoped to the appropriate `src/styles/*.css` module.
- **Dependencies / risks:** None.
- **Verification method:** `npm test` + `npm run build`.
- **Status:** Already Fixed.

#### 11. JavaScript/Python circuit consistency
- **Current implementation:** `backend/tests/test_cross_engine.py` invokes Node on `src/circuitEngine.js` and verifies identical `outputs`, `stages`, and truth-table row counts against the Python engines across all 6 circuits and boundary inputs.
- **Issue exists?** No (cross-engine test suite implemented and passing).
- **Evidence:** `backend/tests/test_cross_engine.py`, `src/circuitEngine.js`, `backend/app/circuits/*.py`.
- **Severity:** High.
- **Recommended solution:** Keep cross-engine test in CI.
- **Dependencies / risks:** Requires Node.js in the test environment.
- **Verification method:** `pytest backend/tests/test_cross_engine.py`.
- **Status:** Already Fixed.

---

### D. Accessibility and Responsive Behaviour

#### 12. Circuit diagrams
- **Current implementation:** `src/components/circuits/svg/SignalNode.jsx` implements `role="button"`, `tabIndex={0}`, `aria-label`, `aria-pressed`, and `Enter`/`Space` `onKeyDown` handlers, with `:focus-visible` outline in `src/styles.css:1274`.
- **Issue exists?** No (already implemented).
- **Evidence:** `src/components/circuits/svg/SignalNode.jsx:25-50`, `src/styles.css:1273-1274`.
- **Severity:** Low.
- **Recommended solution:** Keep existing implementation and add keyboard-focus/Enter/Space assertions in Vitest if desired.
- **Dependencies / risks:** None.
- **Verification method:** Keyboard Tab + Enter/Space test in `App.test.jsx`.
- **Status:** Already Fixed.

#### 13. Mobile schematics
- **Current implementation:** `src/styles/responsive.css` prevents horizontal page overflow (`.workspace-shell { overflow-x: clip; }`, `.hero h1 { font-size: clamp(34px, 9.5vw, 52px); }`), wraps `.instructor-entry-bar`, `.lab-tabs`, and `.diagram-label`, enforces `min-height: 40px; min-width: 40px;` on mobile touch controls, and retains `.diagram-viewport` / `.truth-wrap` internal horizontal scroll.
- **Issue exists?** No in CSS/layout rules (live Chrome viewport screenshots still require Chrome remote debugging).
- **Evidence:** `src/styles/responsive.css`, `src/styles/circuits.css`, `src/components/CircuitDiagram.jsx`.
- **Severity:** Medium.
- **Recommended solution:** Maintain mobile touch-target minimums and internal scroll wrappers.
- **Dependencies / risks:** None.
- **Verification method:** `npm test` + `npm run build` + CSS breakpoint review.
- **Status:** Already Fixed.

#### 14. Contrast
- **Current implementation:** Priority Zero Light Theme (`#0B3048` / `#F2F0E9` / `#B9F12F`, `--error: #FF8596`) and Dark Theme (`#080808` / `#D6D2CB` / `#D9FF36`, `--text-muted: #8C8982`, `--error: #FF7A8C`) all exceed WCAG 2.2 AA `4.5:1` text contrast ratios.
- **Issue exists?** No (verified mathematically across all semantic token pairs).
- **Evidence:** `src/styles/tokens.css`, `src/styles/base.css`, `src/styles/circuits.css`.
- **Severity:** Medium.
- **Recommended solution:** Keep using semantic `--error` and `--text-muted` tokens.
- **Dependencies / risks:** None.
- **Verification method:** WCAG relative-luminance contrast check + `npm test`.
- **Status:** Already Fixed.

---

### E. Product Features

#### 15. Ask Why
- **Current implementation:** `POST /api/instructor/ask-why` (`backend/app/api/routes/instructor.py`) runs deterministic `simulate_circuit`, loads verified student adaptive context when authenticated, logs `explanation_viewed` without inflating mastery, and returns `AskWhyResponse` wired to the one-click "Ask Why" button in `src/components/circuits/PredictionResultStrip.jsx` and `CircuitPage.jsx` with deterministic offline fallback.
- **Issue exists?** No (covered by `backend/tests/test_ask_why.py` and `src/test/askWhy.test.jsx`).
- **Evidence:** `backend/app/api/routes/instructor.py`, `backend/app/schemas/instructor.py`, `src/components/circuits/PredictionResultStrip.jsx`, `src/pages/circuits/CircuitPage.jsx`, `backend/tests/test_ask_why.py`, `src/test/askWhy.test.jsx`.
- **Severity:** Low.
- **Recommended solution:** Keep deterministic engine as sole output authority.
- **Dependencies / risks:** None.
- **Verification method:** `pytest backend/tests/test_ask_why.py` + `vitest run src/test/askWhy.test.jsx`.
- **Status:** Already Fixed.

#### 16. Speech input
- **Current implementation:** `src/utils/voiceEngine.js` provides optional browser `SpeechRecognition` / `webkitSpeechRecognition` (`isSpeechRecognitionSupported`, `startSpeechRecognition`) integrated into `PredictionResultStrip.jsx` alongside manual text input, showing listening/processing/success/error states, cancellation, and review-before-submit without storing or uploading raw audio.
- **Issue exists?** No (covered by `src/test/speechInput.test.jsx` and existing `voiceAndAi.test.js`).
- **Evidence:** `src/utils/voiceEngine.js`, `src/components/circuits/PredictionResultStrip.jsx`, `src/pages/circuits/CircuitPage.jsx`, `src/test/speechInput.test.jsx`.
- **Severity:** Low.
- **Recommended solution:** Keep voice input strictly optional and client-side transcribed.
- **Dependencies / risks:** Browser support varies; manual text input is always available.
- **Verification method:** `vitest run src/test/speechInput.test.jsx`.
- **Status:** Already Fixed.

#### 17. Student accounts and progress
- **Current implementation:** Backend multi-algorithm JWT verification (`ES256`, `RS256` via JWKS, and `HS256` in `backend/app/core/auth.py`), `/api/auth/*` (`status`, `me`, `logout`), `/api/learning/*` (`sessions`, `events`, `profile`, `adaptive-context`, `import-local`), `SQLiteLearningStore` + `adaptive_foundation.py`, Supabase migrations `001`–`003` with student-only RLS, and `src/services/supabaseAuth.js` session/OAuth/Bearer integration are implemented and tested. Live Google OAuth sign-in UI and Supabase project credentials remain external setup steps.
- **Issue exists?** Partially (requires real Supabase project credentials for live Google OAuth).
- **Evidence:** `backend/app/core/auth.py`, `backend/app/api/routes/auth.py`, `backend/app/api/routes/learning.py`, `backend/app/services/learning_store.py`, `backend/app/services/adaptive_foundation.py`, `supabase/migrations/001_student_progress.sql`, `supabase/migrations/003_learning_records_adaptive.sql`, `src/services/supabaseAuth.js`, `backend/tests/test_auth_and_learning.py`.
- **Severity:** High.
- **Recommended solution:** Configure `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` in deployment environments per `docs/SUPABASE_SETUP.md`.
- **Dependencies / risks:** Requires manual Supabase project + Google OAuth configuration.
- **Verification method:** `pytest backend/tests/test_auth_and_learning.py` + `vitest run src/test/supabaseFoundation.test.js`.
- **Status:** Partially Implemented.

#### 18. Circuit contribution
- **Current implementation:** `POST /api/suggestions` and `GET /api/suggestions` (`backend/app/api/routes/suggestions.py`, `backend/app/services/suggestion_store.py`, `supabase/migrations/004_circuit_suggestions.sql`) allow authenticated students to submit circuit suggestions with strict validation, duplicate rejection (`409`), student-only ownership, and enforced `status='pending'`. No approval endpoint is exposed to students, and `GET /api/circuits` remains isolated.
- **Issue exists?** No (covered by `backend/tests/test_circuit_suggestions.py`).
- **Evidence:** `backend/app/api/routes/suggestions.py`, `backend/app/schemas/suggestions.py`, `backend/app/services/suggestion_store.py`, `supabase/migrations/004_circuit_suggestions.sql`, `backend/tests/test_circuit_suggestions.py`.
- **Severity:** Low.
- **Recommended solution:** Authorized maintainers review `circuit_suggestions` out-of-band before implementing official circuits in `backend/app/circuits/`.
- **Dependencies / risks:** None.
- **Verification method:** `pytest backend/tests/test_circuit_suggestions.py`.
- **Status:** Already Fixed.

#### 19. Share links
- **Current implementation:** `buildCircuitShareUrl` (`src/utils/circuitUrlParams.js`) reuses `buildCircuitSearchParams` to generate clean circuit URLs without student PII, paired with a **Copy Link** button in `CircuitToolbar.jsx` / `CircuitPage.jsx` with clipboard success feedback and manual URL fallback.
- **Issue exists?** No (covered by `src/test/shareLink.test.jsx`).
- **Evidence:** `src/utils/circuitUrlParams.js`, `src/components/circuits/CircuitToolbar.jsx`, `src/pages/circuits/CircuitPage.jsx`, `src/test/shareLink.test.jsx`.
- **Severity:** Low.
- **Recommended solution:** Maintain URL parameter validation in `parseCircuitSearchParams`.
- **Dependencies / risks:** None.
- **Verification method:** `vitest run src/test/shareLink.test.jsx`.
- **Status:** Already Fixed.

---

### F. Project Housekeeping

#### 20. Documentation
- **Current implementation:** `README.md`, `docs/architecture.md`, `docs/SUPABASE_SETUP.md`, `docs/development-roadmap.md`, and `docs/CODEBASE_AUDIT.md` are synchronized with the actual codebase, environment variables (`.env.example`), API endpoints, and test commands, with stale demo contradictions removed.
- **Issue exists?** No.
- **Evidence:** `README.md`, `docs/architecture.md`, `docs/SUPABASE_SETUP.md`, `docs/development-roadmap.md`, `docs/CODEBASE_AUDIT.md`.
- **Severity:** Low.
- **Recommended solution:** Keep docs updated alongside future CI/monitoring stages.
- **Dependencies / risks:** None.
- **Verification method:** Documentation and command cross-check.
- **Status:** Already Fixed.

#### 21. CI and deployment
- **Current implementation:** `.github/workflows/ci.yml` runs frontend (`npm ci`, `npm test`, `npm run test:engine`, `npm run build`) and backend (`pytest`, `/api/health` startup check) jobs on `main` pushes/PRs. `vercel.json` (SPA rewrite), `render.yaml` (`rootDir: backend`, `requirements.txt`, `/api/health`), and `docs/DEPLOYMENT.md` are configured without hardcoded secrets.
- **Issue exists?** No for CI/CD config foundation (actual cloud deployment requires external Vercel/Render/Supabase dashboard credentials).
- **Evidence:** `.github/workflows/ci.yml`, `vercel.json`, `render.yaml`, `docs/DEPLOYMENT.md`.
- **Severity:** Medium.
- **Recommended solution:** Supply production env vars in Vercel and Render dashboards and use Supabase PostgreSQL for persistent data.
- **Dependencies / risks:** Render local disk is ephemeral; never use local SQLite for production student records or multi-instance rate limits.
- **Verification method:** YAML/JSON validation + `/api/health` startup check + `vite build`.
- **Status:** Already Fixed.

#### 22. Error tracking
- **Current implementation:** Optional Sentry Envelope reporting in `backend/app/core/monitoring.py` (hooked into `app/main.py` unhandled exception handler) and `src/services/monitoring.js` + `src/components/common/ErrorBoundary.jsx` (hooked into `src/App.jsx` / `src/main.jsx`), scrubbing secrets/headers/student context, ignoring `4xx` validation errors, and disabled cleanly when `LUMEN_SENTRY_DSN` / `VITE_SENTRY_DSN` are unset.
- **Issue exists?** No (covered by `backend/tests/test_monitoring.py` and `src/test/monitoring.test.jsx`).
- **Evidence:** `backend/app/core/monitoring.py`, `backend/app/main.py`, `src/services/monitoring.js`, `src/components/common/ErrorBoundary.jsx`, `backend/tests/test_monitoring.py`, `src/test/monitoring.test.jsx`.
- **Severity:** Low.
- **Recommended solution:** Configure `LUMEN_SENTRY_DSN` and `VITE_SENTRY_DSN` in production dashboards if Sentry is enabled.
- **Dependencies / risks:** None.
- **Verification method:** `pytest backend/tests/test_monitoring.py` + `vitest run src/test/monitoring.test.jsx`.
- **Status:** Already Fixed.
