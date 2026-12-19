# Stage 20 — Qwen3-TTS Integration & Gemini Key Persistence Report

## 1. Gemini Key Disappearance Root Cause
- Documented in full in `docs/GEMINI_KEY_PERSISTENCE_AUDIT.md`.
- `.env.example` (Git-tracked template open in the IDE) had an accidental key paste cleared back to a placeholder by pre-commit secret-scanning rules, while the real key remained intact in the Git-ignored `backend/.env`.
- `load_backend_env()` in `backend/app/core/config.py` intentionally skips `.env` loading when `pytest` is running so automated tests remain deterministic and offline, while `uvicorn` loads `backend/.env` automatically.

## 2. Gemini Key Preservation
- **Preserved:** Yes. `backend/.env` was never modified, overwritten, or tracked by Git (`git ls-files backend/.env` is empty).

## 3. Gemini Loading Verification
- Verified via `load_backend_env(force=True)` + `get_ai_settings()`: `provider="gemini"`, `model="gemini-3.5-flash-lite"`, `has_api_key=True` (key length 53).

## 4. TTS Architecture & Files Changed
- **Flow:** `Student question -> Gemini Teaching API -> Final educational answer -> POST /api/voice/speak -> Qwen3TTSProvider (gradio_client) -> Audio playback (with SpeechSynthesis fallback)`.
- **Backend Files:**
  - `backend/requirements.txt` (added lightweight `gradio_client>=2.0.0,<3.0.0`; no PyTorch/CUDA/model weights)
  - `backend/app/core/config.py` (`TTSSettings`, `get_tts_settings()`, `DEFAULT_TTS_VOICE_DESCRIPTION`)
  - `backend/app/services/tts_service.py` (`Qwen3TTSProvider` using `gradio_client.Client`, `tempfile.TemporaryDirectory()` cleanup, bounded in-memory LRU cache)
  - `backend/app/schemas/voice.py` (`SpeakRequest` validating non-empty trimmed `text`)
  - `backend/app/api/routes/voice.py` (`POST /api/voice/speak` with auth & rate limits)
  - `backend/tests/test_voice_tts.py` (mocked backend TTS tests)
  - `.env.example` (placeholder-only TTS config variables)
- **Frontend Files:**
  - `src/services/api.js` (`speakTextApi({ text })`)
  - `src/utils/voiceEngine.js` (`segmentTextForSpeech`, `playAudioBlob`, `pauseAudio`, `resumeAudio`, `stopAudio`)
  - `src/components/circuits/PredictionResultStrip.jsx` (Listen, Pause/Resume, Stop Voice, loading state, duplicate-request guard, fallback)
  - `src/test/expressiveTtsPrep.test.jsx` (mocked frontend playback & segmentation tests)

## 5. Actual Provider Endpoint Used
- **Space:** `Qwen/Qwen3-TTS`
- **Endpoint:** `api_name="/generate_voice_design"`
- **Inputs:** `text`, `language="English"`, `voice_description` (server-configured teacher prompt)
- **Outputs:** `(generated_audio filepath, status)`

## 6. Backend API Behavior
- `POST /api/voice/speak` accepts `{"text": "..."}`, enforces non-empty trimmed text (`<= TTS_MAX_TEXT_LENGTH`), optional auth / invalid Bearer token rejection (`401`), and `enforce_instructor_rate_limit` (`429`).
- Returns `audio/wav` (`Cache-Control: no-store`, `X-LUMEN-TTS-Provider: qwen3`), `503` when disabled/unconfigured/ZeroGPU-unavailable, and `504` on timeout.
- Controlled live end-to-end check (`synthesize_speech` with `TTS_ENABLED=true`): **Succeeded** (`provider=qwen3`, `mime=audio/wav`, `bytes=179414`, ~22s).

## 7. Frontend Controls Implemented
- **Listen** (manual trigger only; no auto-play; disabled while generating to prevent duplicate requests)
- **Pause / Resume**
- **Stop Voice**
- **Loading state** (`GENERATING AUDIO…`) and safe sentence-boundary segmentation (`segmentTextForSpeech`) for long answers.
- Audio stops automatically on circuit navigation or new Ask Why answers, keeping the text answer visible at all times.

## 8. Fallback Behavior
- When `TTS_ENABLED=false` (default) or Qwen3-TTS returns `503`/`504`/network error, the frontend automatically falls back to browser `window.speechSynthesis` (or shows a clear error state if unsupported).

## 9. Test Results
- **Backend (`pytest`):** **68 passed, 0 failed**.
- **Frontend (`vitest run`):** **17 test files passed, 47 tests passed**.
- **Circuit Engine (`npm run test:engine`):** **6 passed, 0 failed**.
- **Production Build (`npm run build`):** **Succeeded** in `2.16s`.
- **`git diff --check`:** **Exited 0**.

## 10. Security & Privacy Checks
- `TTS_HF_TOKEN` and `GEMINI_API_KEY` remain backend-only; Gemini keys are never sent to Hugging Face.
- Temporary audio directories are isolated per request via `tempfile.TemporaryDirectory()` and cleaned up immediately; no user-controlled file paths.
- Student IDs, learning history, and conversation logs are not sent to Hugging Face.
- Secret scan on `git diff` confirmed zero real credentials in tracked files.

## 11. Known Limitations
- Public Hugging Face ZeroGPU Spaces enforce a 60-second execution limit and daily free-tier GPU quota; latency is ~20–30s per request.
- `TTS_ENABLED` defaults to `false` until explicitly enabled in `backend/.env`.

## 12. Commit Status
- Committed locally on branch `main` (not pushed to GitHub).
