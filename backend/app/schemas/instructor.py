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


class ConversationTurn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["student", "tutor"]
    text: str = Field(min_length=1, max_length=400)


class AskWhyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    circuitId: str = Field(min_length=1, max_length=64)
    inputs: dict[str, Any]
    selectedOperationId: str | None = Field(default=None, max_length=64)
    question: str | None = Field(default=None, max_length=300)
    studentAnswer: str | None = Field(default=None, max_length=120)
    history: list[ConversationTurn] = Field(default_factory=list, max_length=6)
    level: Literal["standard", "simplified"] | None = None


class AskWhyResponse(BaseModel):
    circuitId: str
    observedOutputs: dict[str, Any]
    explanation: str
    hint: str
    followUpQuestion: str
    source: Literal["ai", "deterministic-fallback"]
    provider: str
    fallbackReason: str | None = None
    personalized: bool = False
