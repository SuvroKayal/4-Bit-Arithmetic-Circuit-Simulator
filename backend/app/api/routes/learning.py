from fastapi import APIRouter, Depends, HTTPException

from app.circuits.registry import CIRCUIT_BY_ID
from app.core.auth import AuthenticatedStudent, require_current_student
from app.schemas.learning import (
    AdaptiveTeacherContextResponse,
    LearningEventRequest,
    LearningEventResponse,
    LearningSessionCreateRequest,
    LearningSessionResponse,
    LocalProgressImportRequest,
)
from app.services.adaptive_foundation import build_adaptive_teacher_context
from app.services.learning_store import LearningStoreError, get_learning_store

router = APIRouter(prefix="/learning", tags=["learning"])


@router.post("/sessions", response_model=LearningSessionResponse, status_code=201)
def create_learning_session(
    payload: LearningSessionCreateRequest,
    student: AuthenticatedStudent = Depends(require_current_student),
):
    circuit_id = payload.activeCircuitId.strip() if payload.activeCircuitId else None
    if circuit_id and circuit_id not in CIRCUIT_BY_ID:
        raise HTTPException(status_code=422, detail=f"Unknown circuitId '{circuit_id}'.")
    try:
        store = get_learning_store()
        return store.create_session(student.student_id, circuit_id)
    except LearningStoreError:
        raise HTTPException(status_code=503, detail="Learning storage temporarily unavailable.")


@router.post("/events", response_model=LearningEventResponse, status_code=201)
def record_learning_event(
    payload: LearningEventRequest,
    student: AuthenticatedStudent = Depends(require_current_student),
):
    circuit_id = payload.circuitId.strip()
    if circuit_id not in CIRCUIT_BY_ID:
        raise HTTPException(status_code=422, detail=f"Unknown circuitId '{circuit_id}'.")
    try:
        store = get_learning_store()
        return store.record_event(
            student_id=student.student_id,
            session_id=payload.sessionId,
            circuit_id=circuit_id,
            concept_key=payload.conceptKey.strip(),
            event_type=payload.eventType,
            question_id=payload.questionId,
            is_correct=payload.isCorrect,
            hint_used=payload.hintUsed,
            mistake_code=payload.mistakeCode,
            misconception_code=payload.misconceptionCode,
            context=payload.context,
        )
    except LearningStoreError:
        raise HTTPException(status_code=503, detail="Learning storage temporarily unavailable.")


@router.get("/profile")
def get_learning_profile(student: AuthenticatedStudent = Depends(require_current_student)) -> dict:
    try:
        store = get_learning_store()
        return store.get_student_profile(student.student_id)
    except LearningStoreError:
        raise HTTPException(status_code=503, detail="Learning storage temporarily unavailable.")


@router.get("/adaptive-context", response_model=AdaptiveTeacherContextResponse)
def get_adaptive_context(student: AuthenticatedStudent = Depends(require_current_student)):
    try:
        store = get_learning_store()
        return build_adaptive_teacher_context(student.student_id, store)
    except LearningStoreError:
        raise HTTPException(status_code=503, detail="Learning storage temporarily unavailable.")


@router.post("/import-local")
def import_local_progress(
    payload: LocalProgressImportRequest,
    student: AuthenticatedStudent = Depends(require_current_student),
) -> dict:
    try:
        store = get_learning_store()
        imported_circuits = 0
        for cid in payload.circuitsVisited:
            if cid in CIRCUIT_BY_ID:
                store.record_event(
                    student_id=student.student_id,
                    session_id=None,
                    circuit_id=cid,
                    concept_key=cid,
                    event_type="circuit_visit",
                    question_id=None,
                    is_correct=None,
                    hint_used=False,
                    mistake_code=None,
                    misconception_code=None,
                    context={"source": "localStorage-migration"},
                )
                imported_circuits += 1
        return {"importedCircuits": imported_circuits, "status": "imported"}
    except LearningStoreError:
        raise HTTPException(status_code=503, detail="Learning storage temporarily unavailable.")
