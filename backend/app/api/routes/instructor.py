from fastapi import APIRouter, Depends, HTTPException, Request

from app.circuits.registry import CIRCUIT_BY_ID
from app.core.auth import extract_verified_student_id
from app.schemas.instructor import (
    AskWhyRequest,
    AskWhyResponse,
    InstructorExplainRequest,
    InstructorExplainResponse,
)
from app.services.adaptive_foundation import build_adaptive_teacher_context
from app.services.ai_teaching_service import explain_operation_with_ai
from app.services.learning_store import LearningStoreError, get_learning_store
from app.services.rate_limiter import enforce_instructor_rate_limit
from app.services.simulation_service import run_simulation

router = APIRouter(prefix="/instructor", tags=["instructor"])


@router.post(
    "/explain",
    response_model=InstructorExplainResponse,
    dependencies=[Depends(enforce_instructor_rate_limit)],
)
def explain_operation(payload: InstructorExplainRequest):
    return explain_operation_with_ai(payload.model_dump())


@router.post(
    "/ask-why",
    response_model=AskWhyResponse,
    dependencies=[Depends(enforce_instructor_rate_limit)],
)
def ask_why(payload: AskWhyRequest, request: Request):
    circuit = CIRCUIT_BY_ID.get(payload.circuitId)
    if not circuit:
        raise HTTPException(status_code=404, detail=f"Unknown circuit '{payload.circuitId}'.")

    # Deterministic circuit engine is the sole authority for circuit outputs.
    sim_result = run_simulation(payload.circuitId, payload.inputs)
    op_map = sim_result.get("operationMap") or []
    selected_op = None
    if payload.selectedOperationId:
        selected_op = next(
            (op for op in op_map if op.get("operationId") == payload.selectedOperationId),
            None,
        )
    if selected_op is None:
        selected_op = op_map[-1] if op_map else {
            "operationId": f"{payload.circuitId}-core",
            "stage": "core",
            "gateType": "LOGIC",
            "inputs": sim_result["inputs"],
            "output": sim_result["outputs"],
            "expression": circuit["rule"],
        }

    student_id = extract_verified_student_id(request)
    adaptive_ctx = None
    personalized = False
    level = payload.level or "standard"

    if student_id:
        try:
            store = get_learning_store()
            adaptive_ctx = build_adaptive_teacher_context(student_id, store)
            personalized = True
            if payload.level is None and any(
                w.get("circuitId") == payload.circuitId for w in adaptive_ctx.get("weakConcepts", [])
            ):
                level = "simplified"
            # Record explanation_viewed event without inflating concept_mastery.
            store.record_event(
                student_id=student_id,
                session_id=None,
                circuit_id=payload.circuitId,
                concept_key=selected_op.get("operationId", payload.circuitId),
                event_type="explanation_viewed",
                question_id=None,
                is_correct=None,
                hint_used=False,
                mistake_code=None,
                misconception_code=None,
                context={"question": payload.question} if payload.question else {},
            )
        except LearningStoreError:
            adaptive_ctx = None

    explain_payload = {
        "circuitId": payload.circuitId,
        "circuitName": circuit["name"],
        "operation": selected_op,
        "inputs": sim_result["inputs"],
        "outputs": sim_result["outputs"],
        "level": level,
        "personalized": personalized,
    }
    if payload.question:
        explain_payload["question"] = payload.question
    if payload.studentAnswer:
        explain_payload["studentAnswer"] = payload.studentAnswer
    if payload.history:
        explain_payload["history"] = [turn.model_dump() for turn in payload.history[-6:]]
    if adaptive_ctx:
        # Share only anonymized learning evidence (never studentId or PII).
        explain_payload["adaptiveContext"] = {
            "weakConcepts": [w["conceptKey"] for w in adaptive_ctx.get("weakConcepts", [])],
            "repeatedMistakes": [m["misconceptionCode"] for m in adaptive_ctx.get("repeatedMistakes", [])],
            "insufficientData": [i["conceptKey"] for i in adaptive_ctx.get("insufficientDataConcepts", [])],
        }

    ai_out = explain_operation_with_ai(explain_payload)
    return AskWhyResponse(
        circuitId=payload.circuitId,
        observedOutputs=sim_result["outputs"],
        explanation=ai_out["explanation"],
        hint=ai_out["hint"],
        followUpQuestion=ai_out["followUpQuestion"],
        source=ai_out["source"],
        provider=ai_out["provider"],
        fallbackReason=ai_out.get("fallbackReason"),
        personalized=personalized,
    )
