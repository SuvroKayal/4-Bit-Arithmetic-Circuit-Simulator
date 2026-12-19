# LUMEN — Master Product & Architecture Specification

**Status:** Consolidated Architecture Baseline (Phase 1)  
**Target Platform:** Windows-first local development, web deployment  
**Budget Policy:** Free-tier / zero-paid-dependency architecture

---

## 1. Product Vision

LUMEN is an AI-powered, reading-first interactive Digital Electronics learning platform. It bridges theory and hardware intuition across three core pillars:

1. **Circuit Builder (Free-Form Simulator):** A blackboard-style digital logic workspace where students construct, wire, test, inspect, and save their own combinational and sequential circuits.
2. **Study Circuits:** Predefined, syllabus-aligned digital circuits (starting with 6 core modules and expanding progressively along the MAKAUT Digital Electronics syllabus) with structured explanations, truth tables, and practice challenges.
3. **Adaptive AI Teacher:** An honest digital-logic tutor powered by Gemini that explains verified deterministic simulation results, traces signal transitions, identifies misconceptions, asks targeted follow-up questions, and adapts to recorded student evidence.

---

## 2. Locked Architecture Decisions

| Area | Locked Decision |
|---|---|
| **Database** | **MongoDB** (replaces all Supabase/SQLite/PostgreSQL plans) |
| **Authentication** | **Google Sign-In only** (replaces Supabase Auth and password auth) |
| **AI Teaching Provider** | **Gemini** (`backend/app/services/ai_teaching_service.py`, `x-goog-api-key` header) |
| **Voice Output** | **Qwen3-TTS** (`Qwen/Qwen3-TTS` `/generate_voice_design` via `gradio_client`) + browser `SpeechSynthesis` fallback |
| **Voice Input** | Browser Web Speech API (`SpeechRecognition`) with manual text fallback |
| **Circuit Authority** | **Deterministic simulation engine** is the sole authority for all outputs and truth tables |
| **AI Authority Boundary** | Explanation and pedagogy only; AI **never** calculates or overrides circuit outputs |
| **Explanation Modes** | Automatic live explanations + student-controlled step-by-step explanations |
| **Development & Budget** | Windows-first development; avoid paid services and paid dependencies |

---

## 3. Functional Requirements

1. **Circuit Builder:** Drag/place logic gates, switches, clocks, and output probes; draw/validate/delete wires; move and rearrange components; run deterministic simulations; inspect live wire states; save and reopen personal circuits.
2. **Study Circuits:** Interactive schematics, step-by-step operation traces, dynamic truth tables, Predict Mode, and goal-based challenges for all implemented syllabus circuits.
3. **AI & Voice Tutor:** Live and step-by-step Gemini explanations grounded in verified outputs; contextual follow-up questions (`Ask Why`); on-demand expressive Qwen3-TTS playback with Pause/Resume/Stop and `SpeechSynthesis` fallback.
4. **Student Workspace & Privacy:** Google Sign-In, personal learning dashboard, evidence-based mastery tracking, student-only record inspection, and self-service export/deletion.

---

## 4. System Architecture

```text
React + Vite Frontend (Light #0B3048 / Dark #080808, Reading-First UI)
  ├── Public Landing (/) — Pixel-Tech entry, zero circuit visuals
  ├── Student Dashboard & Study Circuits (/app/circuits, /app/circuit/:id)
  └── Circuit Builder Canvas (Phase 3)
        │  HTTPS / JSON (Google ID Token + Abortable Requests)
        ▼
FastAPI Backend (Python 3.12, Windows-first)
  ├── Auth & Ownership Layer (Google ID Token verification -> MongoDB users)
  ├── Deterministic Circuit Engine (Combinational + Sequential graph solver)
  ├── AI Teaching Service (GeminiTeachingProvider + DeterministicFallbackProvider)
  ├── Voice Service (Qwen3TTSProvider via gradio_client + bounded LRU cache)
  └── Learning & Persistence Layer (MongoDB repositories + rate limiter)
```

---

## 5. Database Architecture (MongoDB)

All persistent application state moves from SQLite/Supabase to **MongoDB** using `student_id` (`ObjectId` / Google `sub` index) ownership enforcement on the backend:

| Collection | Purpose | Key Indexes |
|---|---|---|
| `users` | Google-authenticated student profile (`google_sub`, `email`, `name`, `created_at`) | Unique `google_sub`, unique `email` |
| `saved_circuits` | Student-built Circuit Builder graphs (`user_id`, `name`, `nodes`, `wires`, `updated_at`) | `(user_id, updated_at DESC)` |
| `learning_sessions` | Study session start/end, active circuit, duration | `(user_id, started_at DESC)` |
| `circuit_runs` | Executed simulations & predictions (`user_id`, `circuit_id`, `inputs`, `outputs`, `matched_prediction`) | `(user_id, circuit_id, created_at DESC)` |
| `student_attempts` | Challenge & quiz answers (`user_id`, `circuit_id`, `concept_key`, `is_correct`, `hint_used`) | `(user_id, concept_key, created_at DESC)` |
| `misconceptions` | Recurring error patterns linked to gate/operation IDs | `(user_id, misconception_code)` |
| `concept_mastery` | Deterministic mastery state computed strictly from recorded attempt evidence | Unique `(user_id, concept_key)` |
| `lesson_progress` | Visited study circuits and step completion state | Unique `(user_id, circuit_id)` |
| `learning_recommendations` | Evidence-backed next topics and weak-concept revision items | `(user_id, priority DESC)` |
| `feedback_submissions` | Student feedback & circuit suggestions (`status: pending\|accepted\|rejected`) | `(user_id, created_at DESC)` |

**Mastery Integrity Rule:** Viewing an explanation or completing a lesson **never** grants concept mastery. Mastery requires deterministic backend evaluation over sufficient verified `student_attempts`.

---

## 6. Google Authentication Architecture

- **Sign-In Flow:** Frontend uses **Google Sign-In only** (Google Identity Services / OAuth 2.0) to obtain a Google ID token, sent to FastAPI `POST /api/auth/google`.
- **Backend Verification:** FastAPI verifies the Google ID token signature (Google JWKS), `iss` (`accounts.google.com`), `aud` (configured `GOOGLE_CLIENT_ID`), `exp`, and `sub`, upserts the `users` document in MongoDB, and issues an application session/JWT (or verifies the Google-backed session on every protected route).
- **Zero Frontend Trust:** Backend dependencies derive `student_id` exclusively from verified tokens—never from request bodies or query parameters.
- **No Password Storage:** Passwords and Supabase Auth are excluded.

---

## 7. Circuit Builder Architecture (Unified Graph Engine)

A single reusable simulation core will power both **custom Circuit Builder graphs** and **Study Circuits**:

1. **Component Registry:** Typed definitions for inputs (`SWITCH`, `CLOCK`, `NIBBLE_INPUT`), combinational gates (`AND`, `OR`, `NOT`, `NAND`, `NOR`, `XOR`, `XNOR`, `MUX`), sequential elements (`SR_LATCH`, `D_FF`, `JK_FF`, `T_FF`, `REGISTER`, `COUNTER`), and outputs (`LED`, `PROBE`, `HEX_DISPLAY`).
2. **Terminals & Graph Model:** Every node exposes typed input/output pins; wires connect `sourceNode.pin -> targetNode.pin`.
3. **Validation & Routing:** Rejects output-to-output shorts, multi-driver contention on single-driver pins, and unclocked combinational feedback loops with clear diagnostic errors.
4. **Combinational & Sequential Evaluation:**
   - Combinational subgraphs evaluate in topological order, emitting deterministic outputs and an ordered `operationMap` trace.
   - **Sequential Circuits:** Maintain persistent per-circuit state (`q`, `prev_clock`) and transition strictly on clock edges (`rising`/`falling`), never treated as stateless combinational gates.

---

## 8. Study Circuits Architecture

- **Implemented Foundations (6 modules):** `mux-4to1`, `full-adder`, `adder-4bit`, `full-subtractor`, `subtractor-4bit`, `arithmetic-unit` (Python + JS parity verified).
- **Syllabus Expansion:** Progressive additions aligned with the **MAKAUT Digital Electronics** syllabus (logic gates, Boolean minimization/K-maps, decoders/encoders, comparators, latches/flip-flops, shift registers, synchronous/asynchronous counters) built on the unified Circuit Engine.

---

## 9. AI Teaching & Synchronization Architecture

```text
Student interaction
  -> Deterministic Simulation Engine (verified outputs + structured operationMap trace)
  -> Debounced / Stale-Safe Request (AbortController + hash check)
  -> Gemini Teaching Service (honest explanation, misconception diagnosis, follow-up)
  -> Synchronized UI (text answer + highlighted SVG/canvas nodes + optional Voice)
```

- **Explanation Modes:**
  - **Automatic Live Mode:** Triggers after meaningful circuit settles (debounced, e.g. `400–600ms`, cancelling in-flight stale requests via `AbortController`).
  - **Step-by-Step & Ask Why Mode:** Student-controlled stepping through `operationMap` or conversational follow-ups (`history` up to 6 turns).
- **Caching & Cost Control:** Shared cache keys include `(prompt_version, model, circuit_id, operation, inputs, outputs, question)`; personalized/conversational payloads bypass shared caching.

---

## 10. Voice Architecture

- **Input (STT):** Browser `SpeechRecognition` populates an editable draft field before submission; manual text input is always available.
- **Output (TTS):**
  - Primary expressive voice: `POST /api/voice/speak` -> `Qwen3TTSProvider` (`gradio_client` -> `Qwen/Qwen3-TTS`, `/generate_voice_design`, server-configured `English` teacher voice).
  - Long answers are segmented along sentence boundaries (`segmentTextForSpeech`) without truncation; identical segments use a bounded in-memory LRU cache.
  - Automatic fallback to browser `SpeechSynthesis` when `TTS_ENABLED=false` or ZeroGPU is queued/unavailable.
  - Manual **Listen**, **Pause / Resume**, and **Stop** controls; never auto-plays.

---

## 11. Security & Privacy Requirements

- Secrets (`GEMINI_API_KEY`, `GOOGLE_CLIENT_ID`, `MONGODB_URI`, optional `TTS_HF_TOKEN`) live exclusively in backend environment variables (`backend/.env`, gitignored); `.env.example` holds placeholders only.
- Student PII and learning histories are isolated per verified `user_id` and never forwarded to Hugging Face TTS.
- Temporary TTS audio files live inside `tempfile.TemporaryDirectory()` and are deleted immediately after reading bytes.
- Rate limiting protects AI and TTS routes against abuse.

---

## 12. Testing & Acceptance Criteria

- **Automated Suites:** `pytest` (backend unit, API, auth, DB, AI, TTS, cross-engine), `vitest` (frontend components, hooks, accessibility, voice/AI mocks), `node --test` (JS circuit engine), and `vite build`.
- **External Provider Policy:** Automated tests mock Gemini, Google JWKS, MongoDB (where isolated), and Qwen3-TTS; live quota is never consumed in CI.
- **Truthfulness Gate:** A feature is marked complete only when verified end-to-end against its acceptance criteria.

---

## 13. Consolidated 5-Phase Development Roadmap

1. **Phase 1 — Product Specification and Architecture** *(Completed)*
2. **Phase 2 — Backend, MongoDB and Google Authentication** *(Completed: `AsyncMongoClient` lifecycle & indexes, `MongoLearningRepository`, Google ID token verification + `HttpOnly` sessions, protected `/api/learning/*` & `/api/auth/*` endpoints, frontend `AuthContext`, `/login` page, and `ProtectedAppRoute`)*
3. **Phase 3 — Complete Interactive Circuit Simulator** *(Completed: `COMPONENT_REGISTRY` & deterministic Python/JS `simulate_circuit_graph` supporting basic gates, combinational blocks, and edge-triggered sequential latches/FFs/registers/counters, `POST /api/circuits/graph/simulate`, and free-form `/app/builder` workspace with wiring, undo/redo, zoom/pan, clock stepping, and save/load)*
4. **Phase 4 — Adaptive AI Teacher** *(Completed: `POST /api/instructor/graph-explain` & `/api/instructor/assess`, `BuilderInstructorPanel` with debounced automatic live explanations, `simulationVersion` stale-response protection, guided step-by-step trace highlighting, interactive assessment distinguishing single mistakes from recurring misconceptions, and Qwen3-TTS / `SpeechSynthesis` controls)*
5. **Phase 5 — Student Experience and Production Release** *(Completed: Evidence-based recommendations in `MongoLearningRepository`, `/app/profile` account & learning history view, Saved Circuits dashboard integration, E2E journey tests, `docs/DEPLOYMENT.md`, and `docs/FINAL_ACCEPTANCE_REPORT.md`)*
