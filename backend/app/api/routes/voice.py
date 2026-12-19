from fastapi import APIRouter, Depends, HTTPException, Request, Response

from app.core.auth import require_current_student
from app.core.config import get_tts_settings
from app.schemas.voice import SpeakRequest
from app.services.rate_limiter import enforce_instructor_rate_limit
from app.services.tts_service import (
    TTSNotConfiguredError,
    TTSTimeoutError,
    TTSUnavailableError,
    synthesize_speech,
)

router = APIRouter(prefix="/voice", tags=["voice"])


def _enforce_voice_auth(request: Request) -> None:
    cfg = get_tts_settings()
    has_auth_header = bool(request.headers.get("authorization", "").strip())
    if cfg.require_auth or has_auth_header:
        require_current_student(request)


@router.post(
    "/speak",
    dependencies=[Depends(_enforce_voice_auth), Depends(enforce_instructor_rate_limit)],
)
def speak_text(payload: SpeakRequest):
    cfg = get_tts_settings()
    try:
        result = synthesize_speech(
            payload.text,
            language=payload.language,
            voice=payload.voice,
            style=payload.style,
            settings=cfg,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except TTSTimeoutError as exc:
        raise HTTPException(status_code=504, detail=str(exc)) from exc
    except (TTSNotConfiguredError, TTSUnavailableError) as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    return Response(
        content=result.audio_bytes,
        media_type=result.content_type,
        headers={
            "X-LUMEN-TTS-Provider": result.provider,
            "Cache-Control": "no-store",
        },
    )
