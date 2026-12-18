# LUMEN

**Understand the logic. See the connection. Build the knowledge.**

LUMEN is an interactive engineering education platform for learning Computer Organization and Digital Logic by changing inputs, following live signal paths, tracing intermediate calculations, and verifying results against complete truth tables.

---

## Features

- **Public Website:** Focused editorial site (`/`, `/explore`, and `/about` via footer) with an interactive Full Adder preview and prominent **Enter LUMEN** CTA.
- **Engineering Application (`/app/*`):** Streamlined workspace shell opening directly into the **Circuit Library** (`/app/circuits`), with **Simulator Labs** (`/app/circuit/:circuitId`) and **Feedback & Suggestions** (`/app/feedback`). Legacy `/app/dashboard`, `/workspace/*`, `/features`, and `/how-it-works` routes redirect cleanly.
- **Focused Circuit Library:** Displays the six implemented circuits alongside a **Suggest a Circuit** tile (`circuitCategories` planning metadata is preserved in `src/data.js` for future expansion).
- **Six Live Interactive Circuit Simulators:**
  1. **4:1 Multiplexer** (`/app/circuit/mux-4to1`)
  2. **Full Adder** (`/app/circuit/full-adder`)
  3. **4-bit Adder** (`/app/circuit/adder-4bit`)
  4. **Full Subtractor** (`/app/circuit/full-subtractor`)
  5. **4-bit Subtractor** (`/app/circuit/subtractor-4bit`)
  6. **4-bit Arithmetic Unit** (`/app/circuit/arithmetic-unit`)
- **LUMEN Instructor (Guided & Interactive Modes):** Deterministic lesson orchestrator (`src/utils/instructorOrchestrator.js`) and `InstructorPanel` built on Phase 1 `operationMap`, supporting Guided playback (`Pause`, `Resume`, `Replay`, `Previous`, `Next`, `Stop`) and Interactive gate-by-gate Q&A synchronized with SVG gate/wire highlights.
- **Goal-Based Challenges & Local Progress:** 18 deterministic practice challenges (3 per circuit) validated against the FastAPI backend simulation, with `localStorage` progress tracking (visited circuits, completed circuits, solved challenges, completion percentage) and safe Reset Progress / corruption handling.
- **State-Reactive SVG Diagrams:** Full-width centerpiece schematics (`CircuitWire`, `LogicGate`, `MultiplexerBlock`, `SignalNode`, `CircuitStage`) driven directly by backend intermediate gate/stage signals, with a hover/focus Signal Inspector and mobile horizontal scroll.
- **Interactive Landing Page:** Features a live interactive Full Adder schematic in the hero, 5 platform capabilities, 6-circuit schematic-thumbnail showcase, and 4-step methodology.
- **FastAPI Backend:** Deterministic Python calculation engines, Pydantic request/response validation, safe error handling, and Phase 1 Circuit Operation Mapping (`operationMap`) linking gate-level operations to stable SVG element IDs.
- **Visual Identity & Themes:** Jet Black (`#080808`), Warm Light Grey (`#D6D2CB`), and Electric Lime (`#D9FF36`) palette with high-readability typography scale, subtle pixel-inspired engineering accents, and Light, Dark, and System (`prefers-color-scheme`) modes persisted in `localStorage`.

---

## Technology Stack

### Frontend
- React, React Router DOM, Vite, Lucide React
- Tokenized CSS design system (`src/styles.css`)
- Vitest & React Testing Library

### Backend
- Python 3.12+, FastAPI, Pydantic, Uvicorn
- Pytest & HTTPX

---

## Repository Structure

```text
LUMEN/
├── backend/
│   ├── app/
│   │   ├── api/routes/         # health.py, circuits.py, feedback.py
│   │   ├── circuits/           # Deterministic Python engines & registry
│   │   ├── schemas/            # Pydantic request/response models
│   │   ├── services/           # Simulation orchestration & validation
│   │   └── main.py             # FastAPI app factory & CORS
│   ├── tests/                  # Pytest suite (engines & API)
│   └── requirements.txt
├── docs/
│   ├── IMPLEMENTATION_AUDIT.md
│   ├── architecture.md
│   ├── circuit-specifications.md
│   ├── api-contracts.md
│   └── development-roadmap.md
├── public/
├── src/
│   ├── components/
│   │   ├── circuits/           # InputControls, OutputSummary, StepsList, TruthTable
│   │   ├── common/             # Logo, ThemeToggle, CircuitCard
│   │   └── CircuitDiagram.jsx  # State-reactive SVG diagrams
│   ├── layouts/                # PublicLayout, WorkspaceLayout
│   ├── pages/
│   │   ├── public/             # HomePage, SimplePage, ExplorePage
│   │   ├── workspace/          # DashboardPage, LibraryPage, FeedbackPage, NotFoundPage
│   │   └── circuits/           # CircuitPage
│   ├── routes/                 # AppRoutes
│   ├── services/api.js         # Centralized frontend API client
│   ├── test/                   # Vitest + RTL tests
│   ├── App.jsx                 # BrowserRouter root
│   ├── circuitEngine.js        # Explicit offline fallback & independent engine tests
│   ├── data.js                 # Circuit metadata & educational copy
│   └── styles.css              # Design tokens & responsive styles
├── test/circuits.test.mjs      # Node exhaustive circuit engine tests
├── MASTER_SPEC.md
├── package.json
└── vite.config.js
```

---

## Windows 11 Installation & Setup

Prerequisites:
- **Node.js 18+** (tested with Node v24.20.0, npm 11.19.0)
- **Python 3.12+**

### 1. Backend Setup

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

Start the FastAPI backend (from `backend/`):

```powershell
uvicorn app.main:app --reload
```

The API will run at `http://127.0.0.1:8000`.

### 2. Frontend Setup

From the repository root:

```powershell
npm install
npm run dev
```

Vite runs at `http://localhost:3000` and proxies `/api/*` requests to `http://127.0.0.1:8000`.

---

## API Endpoints

- `GET /api/health` — Backend health and demo mode status.
- `GET /api/circuits` — List metadata for all 6 circuits.
- `GET /api/circuits/{circuit_id}` — Detailed metadata for a specific circuit.
- `POST /api/circuits/{circuit_id}/simulate` — Validate inputs and return outputs, intermediate steps, and stage states.
- `GET /api/circuits/{circuit_id}/truth-table` — Complete truth table generated from the backend engine.
- `POST /api/instructor/explain` — Generates operation explanations, hints, and follow-up questions using the configured AI provider (`LUMEN_AI_PROVIDER`) with automatic deterministic fallback.
- `POST /api/feedback` — Accepts demo feedback into in-memory storage (non-persistent).

### Optional AI Instructor Environment Variables (Backend Only)

- `LUMEN_AI_PROVIDER` — `none` (default, deterministic fallback), `gemini`, or `openai`
- `LUMEN_AI_API_KEY` — Provider API key (never exposed to frontend)
- `LUMEN_AI_MODEL` — Model name (default `gemini-2.5-flash`)
- `LUMEN_AI_TIMEOUT_SECONDS` — Request timeout in seconds (default `8.0`)
- `LUMEN_AI_MAX_REQUESTS_PER_MINUTE` — In-memory rate limit (default `30`)

---

## Testing & Build Commands

### Backend Tests (Pytest)

```powershell
backend\.venv\Scripts\python.exe -m pytest backend\tests -v
```

### Frontend Tests (Vitest + React Testing Library)

```powershell
npm test
```

### Exhaustive Circuit Engine Tests (Node)

```powershell
npm run test:engine
```

### Production Frontend Build

```powershell
npm run build
```

---

## Demo Limitations

This is a **demo-stage** implementation:
- No user authentication, Google OAuth, or user accounts.
- No AI tutor, Gemini/OpenAI integration, or voice assistant.
- No external database; feedback is stored in memory only and cleared on server restart.
- If the FastAPI backend is offline, the frontend displays an error banner and falls back to the verified local calculation engine so learning is not blocked.

---

## Roadmap & Contributions

See [docs/development-roadmap.md](docs/development-roadmap.md) for planned future integrations (AI tutor, authentication, database persistence, custom circuit builder). Contributions should preserve deterministic engine accuracy, keep frontend/backend contracts synchronized, and include automated tests.
