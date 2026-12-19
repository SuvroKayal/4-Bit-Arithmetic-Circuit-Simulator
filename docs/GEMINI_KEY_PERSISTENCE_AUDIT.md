# Gemini API Key Persistence Audit

**Audit Date:** 2026-12-19  
**Status:** Key Intact & Preserved in `backend/.env` (Not Tracked by Git)

## 1. Summary of Findings

- **Where the key is stored:** `backend/.env` (`GEMINI_API_KEY`), which is excluded from Git by `.gitignore` (`.env` and `.env.*` rules).
- **Git tracking status:** `git ls-files .env backend/.env` confirms neither `.env` nor `backend/.env` is tracked in Git. Only `.env.example` and `.gitignore` are tracked.
- **Backend loading verification:** Calling `load_backend_env()` and `get_ai_settings()` in `backend/app/core/config.py` resolves `provider="gemini"`, `model="gemini-3.5-flash-lite"`, and a non-empty `api_key` (`has_api_key=True`, length 53).

## 2. Root Cause of Perceived Key Disappearance

1. **Tracked `.env.example` vs. Ignored `backend/.env`:**  
   `.env.example` is a Git-tracked template file and was open in the editor (`Active Document: .env.example`). When a key was pasted into `.env.example`, pre-commit secret-scanning rules correctly restored `.env.example` to an empty placeholder (`GEMINI_API_KEY=`) so the secret would never be committed to Git. Meanwhile, the real key in `backend/.env` was never deleted.
2. **Test-Runner Isolation (`pytest` Guard):**  
   `load_backend_env()` in `backend/app/core/config.py` intentionally skips loading `.env` when `pytest` or `PYTEST_CURRENT_TEST` is active so automated tests run deterministically offline without consuming Gemini quota. Running `uvicorn app.main:app` (production/local server) loads `backend/.env` automatically.
3. **Historical Variable Naming (Resolved in Stage 18):**  
   Before Stage 18, `config.py` only read `os.getenv("LUMEN_AI_API_KEY")` and did not parse `.env` files on startup. Stage 18 added `load_backend_env()` and `GEMINI_API_KEY` fallback when `LUMEN_AI_PROVIDER=gemini`.

## 3. Affected Files Inspected

- `backend/.env` (preserved untouched; contains `LUMEN_AI_PROVIDER`, `GEMINI_API_KEY`, `LUMEN_AI_MODEL`, `LUMEN_AI_TIMEOUT_SECONDS`, `LUMEN_AI_MAX_REQUESTS_PER_MINUTE`)
- `.env.example` (placeholder-only template tracked by Git)
- `.gitignore` (excludes `.env`, `.env.*`, `*.db`, `.lumen_*.db`; keeps `!.env.example`)
- `backend/app/core/config.py` (`load_backend_env`, `get_ai_settings`)
- `backend/app/services/ai_teaching_service.py` (`GeminiTeachingProvider` using `x-goog-api-key` header)

## 4. Recommended Prevention Measures

1. Edit **only** `backend/.env` for local secrets — never paste real keys into `.env.example`.
2. Keep `.gitignore` rules for `.env` and `.env.*` intact.
3. Never log, print, or serialize `AISettings.api_key` in backend logs, API responses, or test outputs.
4. Keep the `pytest` isolation guard in `load_backend_env()` so CI and local tests never accidentally depend on `backend/.env`.
