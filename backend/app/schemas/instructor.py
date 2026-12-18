from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field


class InstructorExplainRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    circuitId: str = Field(min_length=1, max_length=64)
    circuitName: str = Field(min_length=1, max_length=120)
    operation: dict[str, Any]
    inputs: dict[str, Any]
    outputs: dict[str, Any]
    level: Literal["standard", "simplified"] = "standard"


class InstructorExplainResponse(BaseModel):
    explanation: str
    hint: str
    followUpQuestion: str
    source: Literal["ai", "deterministic-fallback"]
    provider: str
    fallbackReason: str | None = None
