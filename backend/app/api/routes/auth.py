from fastapi import APIRouter, Depends, Request

from app.core.auth import (
    AuthenticatedStudent,
    extract_bearer_token,
    require_current_student,
    revoke_token,
    verify_jwt_token,
)
from app.core.config import get_auth_settings

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/status")
def auth_status() -> dict:
    cfg = get_auth_settings()
    return {
        "configured": bool(cfg.supabase_url and (cfg.jwks_url or cfg.jwt_secret)),
        "provider": "supabase-google",
        "permittedAlgorithms": list(cfg.permitted_algorithms),
        "jwksConfigured": bool(cfg.jwks_url),
        "hs256Configured": bool(cfg.jwt_secret),
    }


@router.get("/me")
def get_me(student: AuthenticatedStudent = Depends(require_current_student)) -> dict:
    return {
        "studentId": student.student_id,
        "authenticated": True,
    }


@router.post("/logout", status_code=204)
def logout(request: Request) -> None:
    token = extract_bearer_token(request)
    if token:
        student = verify_jwt_token(token)
        revoke_token(token, student.expires_at if student else None)
