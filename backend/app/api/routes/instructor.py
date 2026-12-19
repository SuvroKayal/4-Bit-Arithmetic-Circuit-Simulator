from fastapi import APIRouter, Depends, HTTPException, Request

from app.circuits.graph_engine import simulate_circuit_graph
from app.circuits.registry import CIRCUIT_BY_ID
from app.core.auth import extract_verified_student_id
from app.core.config import get_mongo_settings
from app.core.database import DatabaseUnavailableError, db_manager
from app.schemas.instructor import (
    AskWhyRequest,
    AskWhyResponse,
    AssessmentEvaluateRequest,
    AssessmentEvaluateResponse,
    GraphExplainRequest,
    GraphExplainResponse,
    InstructorExplainRequest,
    InstructorExplainResponse,
)
from app.services.adaptive_foundation import build_adaptive_teacher_context
from app.services.ai_teaching_service import explain_operation_with_ai
from app.services.learning_store import LearningStoreError, get_learning_store
from app.services.mongo_repository import mongo_repo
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


@router.post(
    "/graph-explain",
    response_model=GraphExplainResponse,
    dependencies=[Depends(enforce_instructor_rate_limit)],
)
async def graph_explain(payload: GraphExplainRequest, request: Request):
    # Deterministic graph engine is the sole authority for outputs and operation traces.
    sim = simulate_circuit_graph(payload.nodes, payload.wires, payload.sequentialState)
    trace = sim.get("operationTrace") or []
    active_step = None
    if trace:
        if payload.mode == "step" and payload.stepIndex is not None:
            idx = min(payload.stepIndex, len(trace) - 1)
            active_step = trace[idx]
        else:
            active_step = trace[-1]

    if not sim["valid"]:
        errors = sim["diagnostics"].get("errors") or ["Invalid circuit structure."]
        return GraphExplainResponse(
            simulationVersion=payload.simulationVersion,
            valid=False,
            probeOutputs=sim["probeOutputs"],
            operationTrace=trace,
            activeStep=None,
            explanation=f"Circuit validation error: {errors[0]}",
            hint="Inspect your wire connections and remove duplicate drivers or combinational cycles.",
            followUpQuestion="Which wire or feedback path caused the validation error?",
            misconceptionNote="Observed structural connection error in the current graph.",
            source="deterministic-fallback",
            provider="deterministic",
            fallbackReason="Circuit graph has validation errors; AI explanation skipped.",
            personalized=False,
        )

    op_for_ai = {
        "operationId": active_step["nodeId"] if active_step else "custom-graph",
        "stage": "sequential" if (active_step and active_step.get("sequential")) else "combinational",
        "gateType": active_step["type"] if active_step else "GRAPH",
        "inputs": active_step.get("inputs", {}) if active_step else {},
        "output": active_step.get("outputs", {}) if active_step else {},
        "sequential": bool(active_step and active_step.get("sequential")),
        "expression": f"{active_step['type']} evaluates {active_step.get('inputs', {})} -> {active_step.get('outputs', {})}"
        if active_step
        else "Custom circuit graph",
    }

    student_id = extract_verified_student_id(request)
    adaptive_ctx = None
    personalized = False
    misconception_note = None
    if student_id:
        try:
            if get_mongo_settings().uri or db_manager.is_connected:
                profile = await mongo_repo.get_student_profile(student_id)
                repeated = [m["misconceptionCode"] for m in profile.get("repeatedMistakes", []) if m.get("count", 1) >= 2]
                adaptive_ctx = {
                    "weakConcepts": [w["conceptKey"] for w in profile.get("weakConcepts", [])],
                    "repeatedMistakes": repeated,
                }
            else:
                store = get_learning_store()
                raw_ctx = build_adaptive_teacher_context(student_id, store)
                repeated = [m["misconceptionCode"] for m in raw_ctx.get("repeatedMistakes", [])]
                adaptive_ctx = {
                    "weakConcepts": [w["conceptKey"] for w in raw_ctx.get("weakConcepts", [])],
                    "repeatedMistakes": repeated,
                }
            personalized = True
            if repeated:
                misconception_note = f"Inferred recurring misconception from prior attempts: {', '.join(repeated)}."
        except (LearningStoreError, DatabaseUnavailableError):
            adaptive_ctx = None

    explain_payload = {
        "circuitId": "custom-builder",
        "circuitName": payload.circuitName,
        "operation": op_for_ai,
        "inputs": op_for_ai["inputs"],
        "outputs": sim["probeOutputs"] or op_for_ai["output"],
        "level": payload.level,
        "simulationVersion": payload.simulationVersion,
        "learningObjective": payload.learningObjective,
        "personalized": personalized,
    }
    if payload.question:
        explain_payload["question"] = payload.question
    if payload.studentAnswer:
        explain_payload["studentAnswer"] = payload.studentAnswer
    if payload.history:
        explain_payload["history"] = [t.model_dump() for t in payload.history[-6:]]
    if adaptive_ctx:
        explain_payload["adaptiveContext"] = adaptive_ctx

    ai_out = explain_operation_with_ai(explain_payload)
    return GraphExplainResponse(
        simulationVersion=payload.simulationVersion,
        valid=True,
        probeOutputs=sim["probeOutputs"],
        operationTrace=trace,
        activeStep=active_step,
        explanation=ai_out["explanation"],
        hint=ai_out["hint"],
        followUpQuestion=ai_out["followUpQuestion"],
        misconceptionNote=misconception_note,
        source=ai_out["source"],
        provider=ai_out["provider"],
        fallbackReason=ai_out.get("fallbackReason"),
        personalized=personalized,
    )


@router.post(
    "/assess",
    response_model=AssessmentEvaluateResponse,
    dependencies=[Depends(enforce_instructor_rate_limit)],
)
async def assess_student_answer(payload: AssessmentEvaluateRequest, request: Request):
    sim = simulate_circuit_graph(payload.nodes, payload.wires, payload.sequentialState)
    if not sim["valid"]:
        raise HTTPException(status_code=422, detail="Cannot assess an invalid circuit graph.")

    expected_val = None
    if sim["probeOutputs"]:
        first_probe = next(iter(sim["probeOutputs"].values()))
        expected_val = str(first_probe.get("value", 0))
    elif sim["operationTrace"]:
        last_out = sim["operationTrace"][-1].get("outputs") or {}
        if payload.targetPin in last_out:
            expected_val = str(last_out[payload.targetPin])
        elif last_out:
            expected_val = str(next(iter(last_out.values())))
    if expected_val is None:
        expected_val = "0"

    normalized = payload.studentAnswer.strip()
    is_correct = normalized == expected_val
    observed_mistake = None if is_correct else f"Answered '{normalized}' when deterministic simulation produced '{expected_val}'."
    inferred_misconception = None
    recorded = False

    student_id = extract_verified_student_id(request)
    if student_id:
        mistake_code = None if is_correct else f"{payload.questionType}-mismatch"
        misconception_code = None if is_correct else f"{payload.conceptKey}-logic-error"
        try:
            if get_mongo_settings().uri or db_manager.is_connected:
                await mongo_repo.record_attempt(
                    user_id=student_id,
                    session_id=None,
                    circuit_id=payload.circuitId,
                    concept_key=payload.conceptKey,
                    question_id=f"{payload.questionType}:{payload.conceptKey}",
                    is_correct=is_correct,
                    hint_used=payload.hintUsed,
                    mistake_code=mistake_code,
                    misconception_code=misconception_code,
                )
                profile = await mongo_repo.get_student_profile(student_id)
                repeated = [
                    m["misconceptionCode"]
                    for m in profile.get("repeatedMistakes", [])
                    if m.get("count", 1) >= 2
                ]
                if not is_correct and repeated:
                    inferred_misconception = (
                        f"Recurring pattern observed across multiple attempts: {', '.join(repeated)}."
                    )
                recorded = True
        except DatabaseUnavailableError:
            recorded = False

    explanation = (
        f"Verified: the deterministic output for {payload.conceptKey} is {expected_val}."
        if is_correct
        else f"Incorrect. Deterministic simulation produced {expected_val}, not {normalized}. Trace the active inputs through each gate."
    )
    hint = f"Check the inputs feeding {payload.conceptKey} and trace their values step by step."

    return AssessmentEvaluateResponse(
        isCorrect=is_correct,
        expectedAnswer=expected_val,
        explanation=explanation,
        hint=hint,
        observedMistake=observed_mistake,
        inferredMisconception=inferred_misconception,
        recorded=recorded,
    )
