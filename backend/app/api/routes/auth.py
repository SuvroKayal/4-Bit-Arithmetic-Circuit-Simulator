from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field

from app.core.auth import (
    AuthenticatedStudent,
    create_session_token,
    extract_bearer_token,
    require_current_student,
    revoke_token,
    verify_google_id_token,
    verify_jwt_token,
)
from app.core.config import get_auth_settings
from app.core.database import DatabaseUnavailableError
from app.services.mongo_repository import mongo_repo

router = APIRouter(prefix="/auth", tags=["auth"])


class GoogleSignInRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    idToken: str = Field(min_length=20, max_length=4096)


class ProfileUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    displayName: str = Field(min_length=1, max_length=80)


@router.get("/status")
def auth_status() -> dict:
    cfg = get_auth_settings()
    return {
        "configured": bool(cfg.google_client_id),
        "provider": "google",
        "googleClientId": cfg.google_client_id or None,
    }


@router.post("/google")
async def google_sign_in(payload: GoogleSignInRequest, response: Response) -> dict:
    cfg = get_auth_settings()
    if not cfg.google_client_id:
        raise HTTPException(status_code=503, detail="Google authentication is not configured.")
    if not cfg.session_secret:
        raise HTTPException(status_code=503, detail="Session signing secret is not configured.")

    google_user = verify_google_id_token(payload.idToken, cfg)
    if not google_user:
        raise HTTPException(status_code=401, detail="Invalid or expired Google identity token.")

    try:
        user_doc = await mongo_repo.upsert_google_user(
            google_sub=google_user["google_sub"],
            email=google_user["email"],
            display_name=google_user["display_name"],
            picture=google_user.get("picture"),
        )
    except DatabaseUnavailableError:
        raise HTTPException(status_code=503, detail="Database is temporarily unavailable.")

    user_id = user_doc["user_id"]
    session_token = create_session_token(
        user_id=user_id,
        email=user_doc["email"],
        display_name=user_doc["display_name"],
        settings=cfg,
    )
    response.set_cookie(
        key=cfg.cookie_name,
        value=session_token,
        httponly=True,
        samesite="lax",
        secure=cfg.cookie_secure,
        max_age=cfg.session_ttl_seconds,
        path="/",
    )
    return {
        "authenticated": True,
        "user": {
            "userId": user_id,
            "email": user_doc["email"],
            "displayName": user_doc["display_name"],
            "picture": user_doc.get("picture"),
            "createdAt": user_doc.get("created_at"),
            "lastLoginAt": user_doc.get("last_login_at"),
        },
    }


@router.get("/me")
async def get_me(student: AuthenticatedStudent = Depends(require_current_student)) -> dict:
    try:
        user_doc = await mongo_repo.get_user_by_id(student.student_id)
    except DatabaseUnavailableError:
        user_doc = None

    if user_doc:
        return {
            "studentId": user_doc["user_id"],
            "userId": user_doc["user_id"],
            "email": user_doc.get("email"),
            "displayName": user_doc.get("display_name"),
            "picture": user_doc.get("picture"),
            "createdAt": user_doc.get("created_at"),
            "lastLoginAt": user_doc.get("last_login_at"),
            "authenticated": True,
        }
    return {
        "studentId": student.student_id,
        "authenticated": True,
    }


@router.patch("/me")
async def update_me(
    payload: ProfileUpdateRequest,
    student: AuthenticatedStudent = Depends(require_current_student),
) -> dict:
    cleaned = payload.displayName.strip()
    if not cleaned:
        raise HTTPException(status_code=422, detail="Display name must not be empty.")
    try:
        updated = await mongo_repo.update_user_profile(student.student_id, display_name=cleaned)
    except DatabaseUnavailableError:
        raise HTTPException(status_code=503, detail="Database is temporarily unavailable.")
    if not updated:
        raise HTTPException(status_code=404, detail="User profile not found.")
    return {
        "userId": updated["user_id"],
        "email": updated.get("email"),
        "displayName": updated.get("display_name"),
        "picture": updated.get("picture"),
    }


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response) -> None:
    cfg = get_auth_settings()
    token = extract_bearer_token(request)
    if token:
        student = verify_jwt_token(token, cfg)
        revoke_token(token, student.expires_at if student else None)
    response.delete_cookie(key=cfg.cookie_name, path="/")
