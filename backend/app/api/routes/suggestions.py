from fastapi import APIRouter, Depends, HTTPException

from app.core.auth import AuthenticatedStudent, require_current_student
from app.schemas.suggestions import CircuitSuggestionRequest, CircuitSuggestionResponse
from app.services.suggestion_store import (
    DuplicateSuggestionError,
    SuggestionStoreError,
    get_suggestion_store,
)

router = APIRouter(prefix="/suggestions", tags=["suggestions"])


@router.post("", response_model=CircuitSuggestionResponse, status_code=201)
def submit_circuit_suggestion(
    payload: CircuitSuggestionRequest,
    student: AuthenticatedStudent = Depends(require_current_student),
):
    try:
        store = get_suggestion_store()
        return store.create_suggestion(
            student_id=student.student_id,
            title=payload.title,
            category=payload.category,
            description=payload.description,
            learning_purpose=payload.learningPurpose,
            configuration=payload.configuration,
        )
    except DuplicateSuggestionError:
        raise HTTPException(status_code=409, detail="Duplicate circuit suggestion already submitted.")
    except SuggestionStoreError:
        raise HTTPException(
            status_code=503,
            detail="Suggestion storage is temporarily unavailable. Please try again later.",
        )


@router.get("", response_model=list[CircuitSuggestionResponse])
def list_my_suggestions(student: AuthenticatedStudent = Depends(require_current_student)):
    try:
        store = get_suggestion_store()
        return store.list_student_suggestions(student.student_id)
    except SuggestionStoreError:
        raise HTTPException(
            status_code=503,
            detail="Suggestion storage is temporarily unavailable. Please try again later.",
        )
