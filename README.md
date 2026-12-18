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

## Prerequisites

- **Python 3.12** recommended (3.12+)
- **Node.js and npm** (Node.js 18+ recommended)
- **Git**
- **VS Code** or **Antigravity** (optional)

Verify your installations in PowerShell:

```powershell
python --version
node --version
npm --version
git --version
```

---

## Backend Setup (Windows PowerShell)

1. Open a PowerShell terminal and start the FastAPI server:

```powershell
# Navigate to project root
cd C:\Users\suvro\Downloads\LUMEN

# Activate the existing virtual environment
backend\.venv\Scripts\Activate.ps1

# Navigate to backend
cd backend

# Start FastAPI server
python -m uvicorn app.main:app --reload
```

> **Note:** If `backend\.venv` does not exist yet on a fresh setup, create it from the project root with `python -m venv backend\.venv` and install runtime dependencies with `backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt` (or `backend\requirements-dev.txt` to include `pytest` for development/testing).

If PowerShell blocks script execution when activating the virtual environment, run this temporary session-only command and then activate again:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
backend\.venv\Scripts\Activate.ps1
```

Once running, the backend is available at:
- **API:** `http://127.0.0.1:8000`
- **Swagger documentation:** `http://127.0.0.1:8000/docs`
- **Health check:** `http://127.0.0.1:8000/api/health`

Keep this backend terminal open while using LUMEN.

---

## Frontend Setup (Second Terminal)

The frontend must run in a **separate** PowerShell terminal alongside the backend.

```powershell
# Navigate to project root
cd C:\Users\suvro\Downloads\LUMEN

# Install dependencies (first-time setup only)
npm install

# Start Vite development server
npm run dev
```

- The default frontend URL is `http://localhost:3000`.
- If port `3000` is occupied, Vite may select another port—always open the actual URL printed in the Vite terminal output.
- Vite proxies `/api/*` requests to `http://127.0.0.1:8000`.
- Keep **both** the backend and frontend terminals open while using LUMEN.

---

## AI Instructor Configuration (Optional)

AI integration is **optional**. All circuit simulations, truth tables, and guided lessons work without an AI API key using the built-in deterministic instructor fallback.

Supported environment variables (see [.env.example](.env.example)):

- `LUMEN_AI_PROVIDER` — `none` (default, deterministic fallback), `gemini`, or `openai`
- `LUMEN_AI_API_KEY` — API key for the selected provider (never exposed to frontend code)
- `LUMEN_AI_MODEL` — Model name (default `gemini-2.5-flash`; set an OpenAI model such as `gpt-4o-mini` if using `openai`)
- `LUMEN_AI_TIMEOUT_SECONDS` — Request timeout in seconds (default `8.0`, clamped between `1.0` and `30.0`)
- `LUMEN_AI_MAX_REQUESTS_PER_MINUTE` — In-memory rate limit per minute (default `30`, minimum `1`)

### Configuring the Backend Environment

`backend/app/core/config.py` reads these settings directly from process environment variables (`os.getenv`). You can configure them in either of two ways:

1. **Using `backend/.env` with Uvicorn:**
   Copy `.env.example` to `backend\.env`:

   ```powershell
   Copy-Item .env.example backend\.env
   ```

   Edit `backend\.env` to set `LUMEN_AI_PROVIDER` to `gemini` or `openai` and add your `LUMEN_AI_API_KEY`, then start Uvicorn from `backend\` with `--env-file .env`:

   ```powershell
   python -m uvicorn app.main:app --reload --env-file .env
   ```

2. **Using PowerShell session variables:**
   Set the variables in the backend PowerShell terminal before starting `uvicorn`:

   ```powershell
   $env:LUMEN_AI_PROVIDER = "gemini"
   $env:LUMEN_AI_API_KEY = "your-api-key-here"
   ```

> **Security:** Never commit `backend/.env` (`.env` files are ignored by `.gitignore`) and never expose API keys in frontend code.

---

## API Endpoints

- `GET /api/health` — Backend health and demo mode status.
- `GET /api/circuits` — List metadata for all 6 circuits.
- `GET /api/circuits/{circuit_id}` — Detailed metadata for a specific circuit.
- `POST /api/circuits/{circuit_id}/simulate` — Validate inputs and return outputs, intermediate steps, and stage states.
- `GET /api/circuits/{circuit_id}/truth-table` — Complete truth table generated from the backend engine.
- `POST /api/instructor/explain` — Generates operation explanations, hints, and follow-up questions using the configured AI provider (`LUMEN_AI_PROVIDER`) with automatic deterministic fallback.
- `POST /api/instructor/ask-why` — Explains the current circuit result using backend-verified simulation outputs and optional authenticated adaptive context.
- `POST /api/feedback` & `GET /api/feedback` — Persists feedback (SQLite or Supabase) with duplicate rejection (`409`) and authenticated-only retrieval.
- `GET /api/auth/status`, `GET /api/auth/me`, `POST /api/auth/logout` — Supabase JWT verification (`ES256`/`RS256` JWKS + `HS256`) and token revocation.
- `POST /api/learning/sessions`, `POST /api/learning/events`, `GET /api/learning/profile`, `GET /api/learning/adaptive-context` — Student-owned adaptive learning records (requires verified JWT).
- `POST /api/suggestions` & `GET /api/suggestions` — Student-owned pending circuit suggestion workflow (requires verified JWT).

---

## Testing and Production Build

Run these commands from the project root (`C:\Users\suvro\Downloads\LUMEN`):

```powershell
# Backend tests
backend\.venv\Scripts\python.exe -m pytest backend\tests -v

# Frontend tests
npm test

# Circuit engine tests
npm run test:engine

# Production build
npm run build
```

---

## Troubleshooting

- **Port 8000 or 3000 already in use:**
  - Check which process is using the port in PowerShell: `Get-NetTCPConnection -LocalPort 8000` (or `3000`), then stop the conflicting process with `Stop-Process -Id <PID>` or close the existing terminal.
  - For the frontend, if Vite selects a different port, use the exact URL printed in the Vite terminal.
- **Python virtual environment activation problems:**
  - If `Activate.ps1` is blocked by execution policy, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` and try `backend\.venv\Scripts\Activate.ps1` again.
  - Alternatively, run commands directly with `backend\.venv\Scripts\python.exe` without activating.
- **Missing Node dependencies:**
  - Run `npm install` from the project root (`C:\Users\suvro\Downloads\LUMEN`) before running `npm run dev`, `npm test`, or `npm run build`.
- **Backend unavailable / frontend API connection errors:**
  - Ensure the backend terminal is open and running `python -m uvicorn app.main:app --reload` from `backend\`.
  - Verify `http://127.0.0.1:8000/api/health` responds in your browser. When offline, the frontend displays an error banner and falls back to the local circuit engine.
- **AI provider unavailable (deterministic fallback):**
  - If `LUMEN_AI_PROVIDER` is `none`, the API key is missing/invalid, the rate limit is reached, or the provider request fails, the backend automatically returns a deterministic explanation without crashing.

---

## Current Limitations & Security Notes

- **Supabase Credentials Optional for Local Dev:** Backend JWT verification (`ES256`/`RS256` JWKS + `HS256`), student learning records, and circuit suggestions are implemented, while live Google OAuth sign-in requires configuring Supabase project credentials (see [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md)).
- **Local SQLite Persistence Default:** Feedback, rate limits, AI cache, learning records, and suggestions persist locally in SQLite (WAL mode) across restarts; multi-host production deployments should configure Supabase (`LUMEN_FEEDBACK_STORAGE=supabase`).
- **Offline Simulation Fallback:** If the FastAPI backend is offline or returns `5xx`, the frontend displays a notice and falls back to the verified local calculation engine (`src/circuitEngine.js`).

---

## Documentation Index & Roadmap

- [docs/architecture.md](docs/architecture.md) — System, security, caching, and persistence architecture.
- [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md) — Manual Supabase project, RLS migrations (`001`–`004`), and Google OAuth setup.
- [docs/CODEBASE_AUDIT.md](docs/CODEBASE_AUDIT.md) — 22-item codebase audit and verification status.
- [docs/development-roadmap.md](docs/development-roadmap.md) — Completed stages and remaining backlog.

Contributions should preserve deterministic engine accuracy, keep frontend/backend contracts synchronized, and include automated tests.
