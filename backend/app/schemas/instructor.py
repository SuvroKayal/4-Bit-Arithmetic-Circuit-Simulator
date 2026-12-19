from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field


class InstructorExplainRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    circuitId: str = Field(min_length=1, max_length=64)
    circuitName: str = Field(min_length=1, max_length=120)
    operation: dict[str, Any]
    inputs: dict[str, Any]
    outputs: dict[str, Any]
    level: Literal["standard", "simplified", "technical"] = "standard"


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
    level: Literal["standard", "simplified", "technical"] | None = None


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


class GraphExplainRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    simulationVersion: int = Field(ge=1)
    circuitName: str = Field(default="Custom Circuit", min_length=1, max_length=120)
    mode: Literal["live", "step"] = "live"
    stepIndex: int | None = Field(default=None, ge=0)
    level: Literal["standard", "simplified", "technical"] = "standard"
    nodes: list[dict[str, Any]] = Field(default_factory=list, max_length=200)
    wires: list[dict[str, Any]] = Field(default_factory=list, max_length=400)
    sequentialState: dict[str, dict[str, Any]] = Field(default_factory=dict)
    question: str | None = Field(default=None, max_length=300)
    studentAnswer: str | None = Field(default=None, max_length=120)
    history: list[ConversationTurn] = Field(default_factory=list, max_length=6)
    learningObjective: str | None = Field(default=None, max_length=160)


class GraphExplainResponse(BaseModel):
    simulationVersion: int
    valid: bool
    probeOutputs: dict[str, Any]
    operationTrace: list[dict[str, Any]]
    activeStep: dict[str, Any] | None = None
    explanation: str
    hint: str
    followUpQuestion: str
    misconceptionNote: str | None = None
    source: Literal["ai", "deterministic-fallback"]
    provider: str
    fallbackReason: str | None = None
    personalized: bool = False


class AssessmentEvaluateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    circuitId: str = Field(min_length=1, max_length=64)
    conceptKey: str = Field(min_length=1, max_length=64)
    questionType: Literal["prediction", "truth_table", "state_transition", "circuit_building"] = "prediction"
    targetPin: str = Field(default="value", min_length=1, max_length=32)
    studentAnswer: str = Field(min_length=1, max_length=64)
    hintUsed: bool = False
    nodes: list[dict[str, Any]] = Field(default_factory=list, max_length=200)
    wires: list[dict[str, Any]] = Field(default_factory=list, max_length=400)
    sequentialState: dict[str, dict[str, Any]] = Field(default_factory=dict)


class AssessmentEvaluateResponse(BaseModel):
    isCorrect: bool
    expectedAnswer: str
    explanation: str
    hint: str
    observedMistake: str | None = None
    inferredMisconception: str | None = None
    recorded: bool = False
