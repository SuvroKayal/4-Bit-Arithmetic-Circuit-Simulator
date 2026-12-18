# LUMEN Development Roadmap

## Completed (Demo Release 01)
- Public multi-route site and student workspace UI.
- Six deterministic digital logic simulators (`mux-4to1`, `full-adder`, `adder-4bit`, `full-subtractor`, `subtractor-4bit`, `arithmetic-unit`).
- State-reactive SVG circuit diagrams for all six circuits.
- Python/FastAPI backend with Pydantic validation, CORS, and `pytest` suite.
- Frontend API integration (`src/services/api.js`) with Vitest + React Testing Library test suite.
- Light, Dark, and System theme persistence.

## Deferred Future Integrations
- **AI Tutor:** Gemini-powered context-aware explanations consuming deterministic simulation results and step traces.
- **Authentication:** Google OAuth and user account management protecting personalized workspace features.
- **Database Persistence:** Storing user progress, saved circuit configurations, and feedback.
- **Expanded Engineering Curriculum:** Custom circuit builder, sequential logic (flip-flops, registers, counters), and voice learning assistant.
