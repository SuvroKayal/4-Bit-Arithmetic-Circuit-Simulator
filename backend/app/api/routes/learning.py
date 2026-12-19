from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field

from app.circuits.registry import CIRCUIT_BY_ID
from app.core.auth import AuthenticatedStudent, require_current_student
from app.core.config import get_mongo_settings
from app.core.database import DatabaseUnavailableError, db_manager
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
from app.services.mongo_repository import mongo_repo

router = APIRouter(prefix="/learning", tags=["learning"])


def _use_mongo() -> bool:
    return bool(get_mongo_settings().uri or db_manager.is_connected)


class AttemptCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    circuitId: str = Field(min_length=1, max_length=64)
    conceptKey: str = Field(min_length=1, max_length=64)
    sessionId: str | None = Field(default=None, max_length=64)
    questionId: str | None = Field(default=None, max_length=64)
    isCorrect: bool
    hintUsed: bool = False
    mistakeCode: str | None = Field(default=None, max_length=64)
    misconceptionCode: str | None = Field(default=None, max_length=64)


class CircuitRunCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    circuitId: str = Field(min_length=1, max_length=64)
    inputs: dict[str, Any]
    outputs: dict[str, Any]
    matchedPrediction: bool | None = None


class MistakeCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    circuitId: str = Field(min_length=1, max_length=64)
    conceptKey: str = Field(min_length=1, max_length=64)
    mistakeCode: str = Field(min_length=1, max_length=64)
    misconceptionCode: str | None = Field(default=None, max_length=64)
    details: str | None = Field(default=None, max_length=300)


class LessonProgressRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    circuitId: str = Field(min_length=1, max_length=64)
    visited: bool = True
    completedSteps: int = Field(default=0, ge=0, le=100)


class SavedCircuitRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    circuitId: str | None = Field(default=None, max_length=64)
    name: str = Field(min_length=1, max_length=100)
    description: str = Field(default="", max_length=400)
    nodes: list[dict[str, Any]] = Field(default_factory=list, max_length=200)
    wires: list[dict[str, Any]] = Field(default_factory=list, max_length=400)


@router.post("/sessions", response_model=LearningSessionResponse, status_code=201)
async def create_learning_session(
    payload: LearningSessionCreateRequest,
    student: AuthenticatedStudent = Depends(require_current_student),
):
    circuit_id = payload.activeCircuitId.strip() if payload.activeCircuitId else None
    if circuit_id and circuit_id not in CIRCUIT_BY_ID:
        raise HTTPException(status_code=422, detail=f"Unknown circuitId '{circuit_id}'.")
    if _use_mongo():
        try:
            return await mongo_repo.create_session(student.student_id, circuit_id)
        except DatabaseUnavailableError:
            raise HTTPException(status_code=503, detail="Database is temporarily unavailable.")
    try:
        return get_learning_store().create_session(student.student_id, circuit_id)
    except LearningStoreError:
        raise HTTPException(status_code=503, detail="Learning storage temporarily unavailable.")


@router.get("/sessions")
async def list_learning_sessions(
    limit: int = Query(default=20, ge=1, le=100),
    skip: int = Query(default=0, ge=0),
    student: AuthenticatedStudent = Depends(require_current_student),
) -> dict:
    try:
        sessions = await mongo_repo.list_sessions(student.student_id, limit=limit, skip=skip)
        return {"sessions": sessions, "count": len(sessions)}
    except DatabaseUnavailableError:
        raise HTTPException(status_code=503, detail="Database is temporarily unavailable.")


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


@router.post("/attempts", status_code=201)
async def record_attempt(
    payload: AttemptCreateRequest,
    student: AuthenticatedStudent = Depends(require_current_student),
) -> dict:
    try:
        return await mongo_repo.record_attempt(
            user_id=student.student_id,
            session_id=payload.sessionId,
            circuit_id=payload.circuitId.strip(),
            concept_key=payload.conceptKey.strip(),
            question_id=payload.questionId,
            is_correct=payload.isCorrect,
            hint_used=payload.hintUsed,
            mistake_code=payload.mistakeCode,
            misconception_code=payload.misconceptionCode,
        )
    except DatabaseUnavailableError:
        raise HTTPException(status_code=503, detail="Database is temporarily unavailable.")


@router.post("/runs", status_code=201)
async def record_circuit_run(
    payload: CircuitRunCreateRequest,
    student: AuthenticatedStudent = Depends(require_current_student),
) -> dict:
    try:
        return await mongo_repo.record_circuit_run(
            user_id=student.student_id,
            circuit_id=payload.circuitId.strip(),
            inputs=payload.inputs,
            outputs=payload.outputs,
            matched_prediction=payload.matchedPrediction,
        )
    except DatabaseUnavailableError:
        raise HTTPException(status_code=503, detail="Database is temporarily unavailable.")


@router.post("/mistakes", status_code=201)
async def record_mistake(
    payload: MistakeCreateRequest,
    student: AuthenticatedStudent = Depends(require_current_student),
) -> dict:
    try:
        return await mongo_repo.record_mistake(
            user_id=student.student_id,
            circuit_id=payload.circuitId.strip(),
            concept_key=payload.conceptKey.strip(),
            mistake_code=payload.mistakeCode.strip(),
            misconception_code=payload.misconceptionCode,
            details=payload.details,
        )
    except DatabaseUnavailableError:
        raise HTTPException(status_code=503, detail="Database is temporarily unavailable.")


@router.post("/progress", status_code=200)
async def upsert_lesson_progress(
    payload: LessonProgressRequest,
    student: AuthenticatedStudent = Depends(require_current_student),
) -> dict:
    try:
        return await mongo_repo.upsert_lesson_progress(
            user_id=student.student_id,
            circuit_id=payload.circuitId.strip(),
            visited=payload.visited,
            completed_steps=payload.completedSteps,
        )
    except DatabaseUnavailableError:
        raise HTTPException(status_code=503, detail="Database is temporarily unavailable.")


@router.get("/history")
async def get_learning_history(
    limit: int = Query(default=25, ge=1, le=100),
    skip: int = Query(default=0, ge=0),
    student: AuthenticatedStudent = Depends(require_current_student),
) -> dict:
    try:
        return await mongo_repo.get_learning_history(student.student_id, limit=limit, skip=skip)
    except DatabaseUnavailableError:
        raise HTTPException(status_code=503, detail="Database is temporarily unavailable.")


@router.post("/saved-circuits", status_code=201)
async def save_circuit(
    payload: SavedCircuitRequest,
    student: AuthenticatedStudent = Depends(require_current_student),
) -> dict:
    try:
        saved = await mongo_repo.save_circuit(
            user_id=student.student_id,
            circuit_id=payload.circuitId,
            name=payload.name.strip(),
            description=payload.description.strip(),
            nodes=payload.nodes,
            wires=payload.wires,
        )
    except DatabaseUnavailableError:
        raise HTTPException(status_code=503, detail="Database is temporarily unavailable.")
    if not saved:
        raise HTTPException(status_code=404, detail="Saved circuit not found or not owned by user.")
    return saved


@router.get("/saved-circuits")
async def list_saved_circuits(
    limit: int = Query(default=20, ge=1, le=100),
    skip: int = Query(default=0, ge=0),
    student: AuthenticatedStudent = Depends(require_current_student),
) -> dict:
    try:
        items = await mongo_repo.list_saved_circuits(student.student_id, limit=limit, skip=skip)
        return {"circuits": items, "count": len(items)}
    except DatabaseUnavailableError:
        raise HTTPException(status_code=503, detail="Database is temporarily unavailable.")


@router.delete("/saved-circuits/{circuit_id}", status_code=204)
async def delete_saved_circuit(
    circuit_id: str,
    student: AuthenticatedStudent = Depends(require_current_student),
) -> None:
    try:
        deleted = await mongo_repo.delete_saved_circuit(student.student_id, circuit_id)
    except DatabaseUnavailableError:
        raise HTTPException(status_code=503, detail="Database is temporarily unavailable.")
    if not deleted:
        raise HTTPException(status_code=404, detail="Saved circuit not found or not owned by user.")


@router.get("/profile")
async def get_learning_profile(student: AuthenticatedStudent = Depends(require_current_student)) -> dict:
    if _use_mongo():
        try:
            return await mongo_repo.get_student_profile(student.student_id)
        except DatabaseUnavailableError:
            raise HTTPException(status_code=503, detail="Database is temporarily unavailable.")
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
