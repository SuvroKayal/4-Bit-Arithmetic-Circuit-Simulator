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
- **Security & Error Handling:** `create_app()` configures explicit CORS origins for local development and a global exception handler that returns `500` without leaking stack traces.
