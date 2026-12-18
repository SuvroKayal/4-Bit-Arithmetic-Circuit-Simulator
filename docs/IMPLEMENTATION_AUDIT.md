# LUMEN — Implementation Audit

**Audit Date:** 2026-12-17
**Repository:** `c:\Users\suvro\Downloads\LUMEN`
**Scope:** Full inspection of existing frontend, circuit engines, tests, and documentation prior to stabilization, backend integration, and test expansion.

---

## 1. Existing Features

- **Public Website:** Multi-route marketing and educational site (`/`, `/about`, `/features`, `/how-it-works`, `/explore`) with editorial typography, hero 4:1 MUX preview, feature cards, and circuit cards.
- **Student Workspace:** Persistent sidebar + topbar shell with `/workspace/dashboard`, `/workspace/circuits` (searchable & category-filterable library), and `/workspace/feedback`.
- **Six Circuit Simulators:** Dedicated routes under `/workspace/circuits/:circuitId` for:
  1. `mux-4to1` (4:1 Multiplexer)
  2. `full-adder` (Full Adder)
  3. `adder-4bit` (4-bit Adder)
  4. `full-subtractor` (Full Subtractor)
  5. `subtractor-4bit` (4-bit Subtractor)
  6. `arithmetic-unit` (4-bit Arithmetic Unit)
- **Theme System:** Light and dark mode persisted in `localStorage` via `document.documentElement.dataset.theme`.
- **Circuit Engine:** Deterministic JavaScript calculation functions in `src/circuitEngine.js` with truth-table generation.

---

## 2. Working Components

- `src/circuitEngine.js`: Core `fullAdder`, `fullSubtractor`, `simulateMux`, `simulateFullAdder`, `simulateAdder4`, `simulateFullSubtractor`, and `simulateSubtractor4` calculations are mathematically sound for single simulations.
- `test/circuits.test.mjs`: All 10 existing `node --test` unit tests pass.
- `src/data.js`: Clean metadata structure for all 6 circuits (descriptions, rules, principles, examples, input/output labels).
- `src/styles.css`: Well-structured CSS design tokens, responsive breakpoints (`1000px`, `720px`), light/dark themes, and clean typography.
- `PublicLayout`, `WorkspaceLayout`, `Home`, `SimplePage`, `Explore`, `Dashboard`, `Library`, and `NotFound` render cleanly and follow a cohesive design system.

---

## 3. Incomplete Components

1. **Circuit Diagrams (`CircuitDiagram` in `src/App.jsx`):**
   - Currently renders a single generic 3-input/1-output SVG template for all six circuits with hardcoded labels (`A / D`, `B / S`, `Cin`).
   - Does not show the 4 data inputs + 2 select lines or the selected path for `mux-4to1`.
   - Does not show 4 ripple-carry full-adder stages or carry propagation for `adder-4bit`.
   - Does not show 4 ripple-borrow stages or borrow propagation for `subtractor-4bit`.
   - Does not show operation mode, `NOT(B) + 1` or carry/borrow flags for `arithmetic-unit`.
   - Does not show both outputs (`Sum`/`Cout` or `Diff`/`Bout`) on 1-bit adder/subtractor diagrams.
2. **Backend Service:**
   - No `backend/` directory or Python/FastAPI service exists yet. All calculations and feedback submissions are local-only in the browser.
3. **System Theme Support:**
   - `ThemeToggle` only toggles between `light` and `dark`; `system` theme preference (`prefers-color-scheme`) is not supported.
4. **Input Validation & Error States:**
   - Truth table numeric filters (`A`, `B`) do not clamp/validate out-of-range inputs cleanly.
   - No loading/error/stale-response handling exists because there is no API client yet.

---

## 4. Bugs & Architectural Weaknesses

1. **Stale State Leak Across Circuit Navigation (`CircuitPage` in `src/App.jsx`):**
   - `CircuitPage` uses `useState(() => ({ ...defaultInputs[circuitId] }))` without resetting when `circuitId` route parameter changes. Navigating between circuits via Previous/Next buttons keeps the previous circuit's `inputs` object, causing incorrect or undefined inputs (e.g., `d0..d3` leaked into `full-adder`).
   - `TruthTable` also retains `filters` state across circuit changes.
2. **4-bit Adder Truth Table Fixes `Cin = 0` (`src/circuitEngine.js`):**
   - `truthTableFor('adder-4bit')` only iterates `a` (0..15) and `b` (0..15) with `cin: 0` (256 rows) instead of all 16 × 16 × 2 = 512 combinations (`cin` ∈ {0, 1}).
3. **4-bit Arithmetic Unit Subtraction Representation (`src/circuitEngine.js`):**
   - `simulateArithmetic` computes `raw = a - b; result = (raw + 16) & 15` rather than explicitly performing and explaining two's-complement subtraction `A + NOT(B) + 1` in its intermediate steps.
   - `truthTableFor('arithmetic-unit')` fixes `b: 0` (64 rows), which hides `A + B` and `A − B` behavior when `B != 0`.
4. **Monolithic Frontend File (`src/App.jsx`):**
   - All layouts, pages, diagrams, controls, and router live in a single 96-line minified-style file, making maintenance and component-level testing harder.
5. **Missing `node_modules` / Build & Test Tooling:**
   - `vite` is not installed locally yet (`npm run build` fails until `npm install` is run).
   - Vitest and React Testing Library are not configured yet.

---

## 5. Missing Backend Functionality

- No `backend/` directory.
- Missing FastAPI application (`backend/app/main.py`) with CORS configuration.
- Missing Pydantic request/response schemas (`backend/app/schemas/`).
- Missing Python deterministic circuit engines (`backend/app/circuits/`) and simulation service (`backend/app/services/simulation_service.py`).
- Missing required endpoints:
  - `GET /api/health`
  - `GET /api/circuits`
  - `GET /api/circuits/{circuit_id}`
  - `POST /api/circuits/{circuit_id}/simulate`
  - `GET /api/circuits/{circuit_id}/truth-table` (helpful for backend truth-table verification)
  - `POST /api/feedback` (in-memory demo storage, no external DB)
- Missing `pytest` test suite (`backend/tests/`).

---

## 6. Testing Gaps

- No backend tests exist.
- Frontend tests (`test/circuits.test.mjs`) only check 10 basic assertions; they do not exhaustively verify:
  - All 64 MUX combinations.
  - All 8 Full Adder combinations.
  - All 512 4-bit Adder combinations (`cin` ∈ {0, 1}).
  - All 8 Full Subtractor combinations.
  - All 256 4-bit Subtractor combinations including `0−0`, `0−1`, `15−0`, `15−15`, `8−3`, `3−8`.
  - Arithmetic Unit `A + NOT(B) + 1` subtraction and all 4 modes.
- No UI/component/routing tests using Vitest + React Testing Library (route rendering, circuit navigation state reset, input changes, reset button, API integration, loading/error states, theme switching).

---

## 7. Documentation Inaccuracies

- `README.md`, `MASTER_SPEC.md`, `architecture.md`, and `requirements.md` describe LUMEN as a browser-only static demo with a deferred FastAPI backend. Once the FastAPI backend and frontend integration are implemented, these documents must be updated to reflect the live full-stack architecture and Windows 11 commands.
- `docs/architecture.md`, `docs/circuit-specifications.md`, `docs/api-contracts.md`, and `docs/development-roadmap.md` do not exist yet.

---

## 8. Deployment Readiness

- **Current state:** Not ready for full-stack deployment; `node_modules` not installed, no `vite.config.js` proxy for `/api`, no backend service, and no SPA fallback/CORS configuration.
- **Target state:** Frontend builds cleanly with `vite build`, backend runs cleanly with `uvicorn app.main:app`, all Vitest + Pytest tests pass, and demo limitations (in-memory feedback, no auth/AI/DB) are clearly documented.

---

## Prioritized Implementation Plan

1. **Phase 1 — Circuit Engine Verification:**
   - Fix `truthTableFor('adder-4bit')` to cover all 512 combinations (`cin` ∈ {0, 1}).
   - Update `simulateArithmetic` to explicitly compute and explain `A + NOT(B) + 1` for subtraction, and expose full intermediate steps.
   - Ensure `CircuitPage` and `TruthTable` reset state cleanly when `circuitId` changes.
2. **Phase 2 — FastAPI Backend:**
   - Build `backend/` with modular `circuits/`, `schemas/`, `services/`, `api/routes/`, and `main.py`.
   - Implement all required endpoints with strict Pydantic validation, safe error handling, and CORS.
   - Add exhaustive `pytest` tests for all 6 circuits, edge cases, validation errors, and API endpoints.
3. **Phase 3 — Frontend & Backend Integration:**
   - Create `src/services/api.ts` (or `api.js`) as the centralized API client with abort/stale-response protection, loading states, and graceful fallback/error reporting when backend is unavailable.
   - Add `vite.config.js` with `/api` proxy to `http://127.0.0.1:8000` and Vitest configuration.
4. **Phase 4 — UI, Diagrams & Theme Quality:**
   - Upgrade `CircuitDiagram` to render accurate, state-reactive SVG diagrams for all 6 circuits (MUX selected path, 1-bit FA/FS gates & carry/borrow, 4-bit Adder ripple carry, 4-bit Subtractor ripple borrow, 4-bit Arithmetic Unit mode + `A + NOT(B) + 1` + flags).
   - Add `light` / `dark` / `system` theme support.
   - Verify all public, workspace, simulator, and 404 routes, plus responsive mobile/tablet/desktop layouts.
5. **Phase 5 — Automated Testing:**
   - Install frontend dependencies (`npm install`) and Vitest + React Testing Library.
   - Run full `pytest`, `vitest`, `node --test`, and `npm run build` suites.
6. **Phase 6 — Documentation:**
   - Update `README.md`, `MASTER_SPEC.md`, and create `docs/architecture.md`, `docs/circuit-specifications.md`, `docs/api-contracts.md`, and `docs/development-roadmap.md`.
