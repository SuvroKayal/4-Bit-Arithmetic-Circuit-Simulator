# LUMEN requirements

## Current release

LUMEN is a multi-route React/Vite educational product with a public website, responsive student workspace, six functioning deterministic circuit simulators, SVG diagrams, input controls, outputs, intermediate steps, truth tables, examples, reset behavior, feedback demo state, light/dark theme persistence, and direct routes.

The six circuits are 4:1 Multiplexer, Full Adder, 4-bit Adder, Full Subtractor, 4-bit Subtractor, and 4-bit Arithmetic Unit. Outputs come from `src/circuitEngine.js`; truth tables use those same engine functions.

## Scope boundaries

No real authentication, AI provider, external database, payment system, or production feedback persistence is included. The current implementation is a browser-first demonstration because the managed Webdev project is configured around a React web runtime. A future FastAPI adapter remains a follow-up boundary, not a falsely claimed completed integration.

## UX rules

Public pages should feel like a calm engineering education product. Workspace pages should feel like a compact professional instrument. Theme choice persists in localStorage. Demo data is labeled as demo data. Mobile navigation must remain usable. Unknown routes must show a custom 404 message. Active signal states must be visually distinct without relying on color alone.
