from fastapi import APIRouter

from app.schemas.instructor import InstructorExplainRequest, InstructorExplainResponse
from app.services.ai_teaching_service import explain_operation_with_ai

router = APIRouter(prefix="/instructor", tags=["instructor"])


@router.post("/explain", response_model=InstructorExplainResponse)
def explain_operation(payload: InstructorExplainRequest):
    return explain_operation_with_ai(payload.model_dump())
