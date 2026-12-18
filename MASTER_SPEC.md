# LUMEN Master Specification

## 1. Product Overview

LUMEN is an interactive engineering education platform focused on Computer Organization and Digital Logic. It bridges the gap between memorized truth tables and an intuitive understanding of signal flow, intermediate calculations, and hardware arithmetic conventions.

**Tagline:** *Understand the logic. See the connection. Build the knowledge.*

---

## 2. Product Scope & Boundaries

### Included in Current Demo Release
- Focused public site (`/`, `/explore`, `/about`), with `/features` and `/how-it-works` redirecting to `/about`.
- Streamlined application shell (`/app/circuits`, `/app/circuit/:circuitId`, `/app/feedback`), with `/app` and `/app/dashboard` redirecting directly to `/app/circuits`.
- Six interactive circuit simulators (`/app/circuit/:circuitId`) with direct SVG input interaction, Predict Mode, Step-by-Step `operationMap` highlighting, Shareable URL state (`URLSearchParams`), clickable Truth Table rows, 18 deterministic goal-based challenges with `localStorage` progress tracking, and single-warning offline fallback.
- Python/FastAPI backend serving as the primary calculation source of truth.
- Centralized frontend API client (`src/services/api.js`) with input validation, abortable requests, loading states, and offline fallback.
- State-reactive SVG circuit diagrams for all six circuits.
- Light, Dark, and System color themes persisted in `localStorage`.
- Automated backend (`pytest`) and frontend (`vitest`, `node --test`) test suites.

### Explicitly Excluded from Current Demo Release (Targeted in Adaptive AI Roadmap)
- Student authentication and persistent server-side accounts (planned in Adaptive AI Phase 2).
- PostgreSQL persistence for learning records (planned in Adaptive AI Phase 1).
- Teacher/admin inspection dashboards (explicitly excluded from the initial Adaptive AI release; student-only inspection).
- Payment gateways or community-contributed circuits.

---

## 3. Functional Requirements

1. **Six Circuit Simulators:** Each circuit must expose concept overview, purpose/applications, working principle, Boolean/arithmetic rule, interactive input controls, output indicators, intermediate calculation steps, dynamic truth table, reset button, example configurations, and previous/next navigation.
2. **State Isolation:** Navigating between simulator routes must reset inputs and filter states cleanly so stale values never leak across circuits.
3. **API Validation & Safety:** All simulation and feedback payloads must be validated with Pydantic schemas; invalid circuit IDs return `404`, invalid inputs return `422`, and unhandled exceptions return `500` without exposing stack traces.
4. **Diagram Fidelity:** SVG diagrams must reflect live simulation state (selected MUX channel, ripple carry/borrow propagation, arithmetic mode, and active outputs).

---

## 4. Non-Functional Requirements

- **Responsiveness:** Clean layout across desktop, tablet (`<=1000px`), and mobile (`<=720px`) without horizontal overflow.
- **Accessibility:** Native interactive controls, `aria-label` / `aria-pressed` attributes, keyboard focus visibility, and semantic landmarks.
- **Determinism:** Frontend and backend engines produce identical outputs for all input combinations.
- **Windows 11 Compatibility:** Standard `python -m venv`, `pip`, `uvicorn`, and `npm` workflows.

---

## 5. Architecture Overview

### Frontend (`src/`)
- `src/App.jsx` & `src/routes/AppRoutes.jsx`: `BrowserRouter` and route definitions.
- `src/layouts/`: `PublicLayout.jsx` and `WorkspaceLayout.jsx`.
- `src/pages/`: Modular public (`HomePage`, `SimplePage`, `ExplorePage`), workspace (`DashboardPage`, `LibraryPage`, `FeedbackPage`, `NotFoundPage`), and simulator (`CircuitPage`) pages.
- `src/components/`: `CircuitDiagram.jsx`, `circuits/` (`InputControls`, `OutputSummary`, `StepsList`, `TruthTable`), and `common/` (`Logo`, `ThemeToggle`, `CircuitCard`).
- `src/services/api.js`: Centralized `fetch` wrapper with `validateCircuitInputs`, `simulateCircuitApi`, `fetchTruthTableApi`, `fetchCircuits`, `fetchCircuitDetail`, `submitFeedbackApi`, and `checkHealth`.
- `src/circuitEngine.js`: Mathematically identical JS engine used strictly as an explicitly labeled offline fallback when the FastAPI backend is unreachable, plus independent unit testing.
- `src/styles.css`: Tokenized design system with `[data-theme="dark"]` and responsive rules.

### Backend (`backend/app/`)
- `main.py`: FastAPI app factory, CORS middleware (`localhost:3000`, `localhost:5173`), global exception handler.
- `api/routes/`: `health.py`, `circuits.py`, `feedback.py`.
- `schemas/`: Strict Pydantic models (`MuxInputs`, `FullAdderInputs`, `Adder4BitInputs`, `FullSubtractorInputs`, `Subtractor4BitInputs`, `ArithmeticUnitInputs`, `FeedbackRequest`).
- `services/simulation_service.py`: Input validation and dispatch to circuit engines + `operation_mapping.py`.
- `circuits/`: Pure Python deterministic modules (`multiplexer.py`, `full_adder.py`, `adder_4bit.py`, `full_subtractor.py`, `subtractor_4bit.py`, `arithmetic_unit.py`, `operation_mapping.py`, `registry.py`).

---

## 6. Circuit Specifications

1. **4:1 Multiplexer (`mux-4to1`):** Inputs `d0..d3, s0, s1` ∈ `{0,1}`; Output `y = D[(s1 << 1) | s0]`. 64 truth-table combinations.
2. **Full Adder (`full-adder`):** Inputs `a, b, cin` ∈ `{0,1}`; `Sum = A ⊕ B ⊕ Cin`, `Cout = AB + ACin + BCin`. 8 combinations.
3. **4-bit Adder (`adder-4bit`):** Inputs `a, b` ∈ `0..15`, `cin` ∈ `{0,1}`; 4 ripple-carry full-adder stages; Outputs `sum` (4-bit), `cout`, and per-stage `stages`. 512 combinations (`16 × 16 × 2`).
4. **Full Subtractor (`full-subtractor`):** Inputs `a, b, bin` ∈ `{0,1}`; `Difference = A ⊕ B ⊕ Bin`, `Bout = (~A·B) + (~A·Bin) + (B·Bin)`. 8 combinations.
5. **4-bit Subtractor (`subtractor-4bit`):** Inputs `a, b` ∈ `0..15`; 4 ripple-borrow full-subtractor stages; Outputs `difference` (modulo-16 two's-complement), `borrow` (`1` if `A < B`), `underflow` (`bool`), `twosComplement`. 256 combinations.
6. **4-bit Arithmetic Unit (`arithmetic-unit`):** Inputs `a, b` ∈ `0..15`, `operation` ∈ `{"add", "sub", "inc", "dec"}` (`00`, `01`, `10`, `11`). Subtraction uses `A + NOT(B) + 1`; addition/increment set carry/overflow, subtraction/decrement set borrow/underflow.

---

## 7. Data Flow

1. User interacts with input controls or example buttons in `CircuitPage`.
2. `validateCircuitInputs` validates inputs client-side.
3. `CircuitPage` dispatches `POST /api/circuits/{circuitId}/simulate` via `src/services/api.js` with an `AbortController` signal.
4. `TruthTable` dispatches `GET /api/circuits/{circuitId}/truth-table` via `fetchTruthTableApi` with an `AbortController` signal.
5. FastAPI validates payloads via Pydantic, executes the pure Python circuit engine, and returns outputs, intermediate steps, stage data, and truth-table rows.
6. React updates `CircuitDiagram`, `OutputSummary`, `StepsList`, and `TruthTable` with the latest non-aborted backend response, or explicitly labels an offline fallback if the backend is unreachable.

---

## 8. Acceptance Criteria

- All 6 circuit engines verified exhaustively in both Python (`pytest`) and JavaScript (`node --test`).
- All public, workspace, simulator, and 404 routes render and refresh cleanly.
- Backend API endpoints respond with validated JSON and proper HTTP status codes (`200`, `201`, `404`, `422`, `500`).
- Vitest + React Testing Library tests pass.
- `vite build` succeeds without errors.

---

## 9. Adaptive AI & Persistence Architecture (Confirmed Decisions)

Detailed gap analysis, relational schema design, and existing-file mappings are documented in [docs/ADAPTIVE_AI_AUDIT.md](docs/ADAPTIVE_AI_AUDIT.md).

### 9.1 Student Data Storage
- **Authoritative Database:** PostgreSQL integrated via **SQLAlchemy 2.x** and **Alembic** migrations.
- `localStorage` (`src/utils/progressStore.js`) is **not** an authoritative store for student learning records; it serves only as a non-authoritative offline/unauthenticated cache.

### 9.2 Authentication & Student-Only Inspection Permissions
- **Authentication:** Email/password with Argon2id hashing and **HttpOnly, SameSite=Lax** session cookies backed by a `student_sessions` table (`allow_credentials=True` on explicit CORS origins in `backend/app/main.py`).
- **Permissions:** Student-only inspection in the initial release. Every student can access only their own records; no cross-student inspection and no teacher/admin dashboard.
- **Authorization:** Enforced strictly on the backend (`get_current_student` dependency); frontend-supplied student IDs are never trusted.

### 9.3 Student Intelligence Profile (Relational Schema)
PostgreSQL persists `students`, `student_sessions`, `learning_sessions`, `circuit_activities`, `challenge_attempts` (correct/incorrect answers and hint usage), `concept_mastery`, `misconception_records`, `mastery_snapshots` (progress over time), and `learning_recommendations` with foreign keys, `ON DELETE CASCADE`, `CHECK` constraints, and student-scoped indexes.

### 9.4 Honest AI Mentor
- **Deterministic Backend Authority:** Python services calculate all correctness, mastery scores, and misconception evidence. The AI never invents mastery scores or progress.
- **Pedagogical Contract:** `GeminiTeachingProvider` (preserving the existing `AITeachingProvider` and `DeterministicFallbackProvider` abstraction in `backend/app/services/ai_teaching_service.py`) must clearly identify incorrect answers, explain why using verified gate/signal values, avoid automatic agreement or generic praise, distinguish verified mistakes from uncertain diagnoses, cite recurring misconception evidence, and motivate using measurable backend-verified improvement.

### 9.5 Privacy & Data Management
- Strict `student_id` record isolation and secure session revocation.
- Minimal, PII-free context sharing with external AI providers (`GeminiTeachingProvider` / `OpenAITeachingProvider`).
- Self-service student data export (`GET /api/students/me/export`) and deletion (`DELETE /api/students/me`).
- Pre-migration PostgreSQL backups (`pg_dump`) and tested Alembic `upgrade`/`downgrade` scripts.

### 9.6 Phased Implementation Roadmap
1. **Phase 1 — Database Foundation:** PostgreSQL + SQLAlchemy 2.x + Alembic initial schema.
2. **Phase 2 — Student Authentication & Ownership:** Auth endpoints, HttpOnly cookie sessions, `get_current_student`, and frontend Auth UI.
3. **Phase 3 — Learning Event Collector & Profile Persistence:** Persist sessions, circuit activities, challenge attempts, and hints.
4. **Phase 4 — Deterministic Mastery & Misconception Engine:** Compute mastery scores, `mastery_snapshots`, misconceptions anchored to `operation_mapping.py`, and recommendations.
5. **Phase 5 — Honest AI Mentor & Adaptive Teaching:** Extend `AITeachingProvider` and `instructorOrchestrator.js` with honest diagnosis and adaptive guidance.
6. **Phase 6 — My Learning Intelligence Dashboard & Privacy:** Student-only `/app/dashboard` view plus data export and deletion endpoints.

### 9.7 Landing Page, Entry Flow & Theme Palettes
- **Minimal Landing Page (`/`):** Dashboard-style entry point featuring only the LUMEN identity, concise platform description, and a prominent `Enter LUMEN` CTA. No interactive circuit simulators, explanatory circuit demonstrations, lengthy theory, or redundant marketing sections on `/`; the dashboard, Circuit Library, and Instructor live inside `/app/*`.
- **`Enter LUMEN` Entry Flow:** Navigates to `/app`, routing authenticated students to `/app/dashboard` (and `/app/circuits` / `/app/circuit/:circuitId`) and unauthenticated users to sign in once Phase 2/6 are implemented.
- **Confirmed Light Theme Palette (`:root`):** Soft Pearl (`#F2F0E9`) primary background, Deep Midnight Teal (`#0B3048`) primary dark surfaces, text, and structural elements, and Lime (`#B9F12F`) primary accent used sparingly for highlights and key actions.
- **Preserved Dark Theme Palette (`:root[data-theme="dark"]`):** Jet Black (`#080808`), Warm Light Grey (`#D6D2CB`), and Electric Lime (`#D9FF36`). Semantic CSS tokens (`--accent`, `--accent-ink`, `--accent-border`) must be used across components so both themes remain consistent.
