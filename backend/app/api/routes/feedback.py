from fastapi import APIRouter, HTTPException, Request

from app.circuits.registry import CIRCUIT_BY_ID
from app.schemas.feedback import FeedbackItem, FeedbackRequest, FeedbackResponse
from app.services.feedback_store import (
    DuplicateFeedbackError,
    FeedbackStoreError,
    get_feedback_store,
)
from app.core.auth import extract_verified_student_id

router = APIRouter(prefix="/feedback", tags=["feedback"])


@router.post("", response_model=FeedbackResponse, status_code=201)
def submit_feedback(payload: FeedbackRequest, request: Request):
    circuit_id = payload.circuitId.strip() if payload.circuitId else None
    if circuit_id and circuit_id not in CIRCUIT_BY_ID:
        raise HTTPException(status_code=422, detail=f"Unknown circuitId '{circuit_id}'.")

    # Only associate student_id from a cryptographically verified backend token; never trust body fields.
    student_id = extract_verified_student_id(request)

    try:
        store = get_feedback_store()
        saved = store.create_feedback(
            student_id=student_id,
            category=payload.category,
            subject=payload.subject,
            message=payload.message,
            circuit_id=circuit_id,
            explanation_id=payload.explanationId.strip() if payload.explanationId else None,
            activity_type=payload.activityType.strip() if payload.activityType else None,
        )
    except DuplicateFeedbackError:
        raise HTTPException(status_code=409, detail="Duplicate feedback submission already recorded.")
    except FeedbackStoreError:
        raise HTTPException(
            status_code=503,
            detail="Feedback storage is temporarily unavailable. Please try again later.",
        )

    return FeedbackResponse(
        id=saved["id"],
        status="accepted",
        persisted=True,
        notice="Feedback saved to persistent storage.",
        category=saved["category"],
        subject=saved["subject"],
        circuitId=saved.get("circuitId"),
        createdAt=saved.get("createdAt"),
    )


@router.get("", response_model=list[FeedbackItem])
def list_my_feedback(request: Request):
    student_id = extract_verified_student_id(request)
    if not student_id:
        raise HTTPException(
            status_code=401,
            detail="Authentication required to view your submitted feedback.",
        )

    try:
        store = get_feedback_store()
        return store.list_student_feedback(student_id)
    except FeedbackStoreError:
        raise HTTPException(
            status_code=503,
            detail="Feedback storage is temporarily unavailable. Please try again later.",
        )
