from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field


class LearningSessionCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    activeCircuitId: str | None = Field(default=None, max_length=64)


class LearningSessionResponse(BaseModel):
    id: str
    activeCircuitId: str | None = None
    startedAt: str


class LearningEventRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sessionId: str | None = Field(default=None, max_length=64)
    circuitId: str = Field(min_length=1, max_length=64)
    conceptKey: str = Field(min_length=1, max_length=64)
    eventType: Literal["circuit_visit", "question_attempt", "challenge_attempt", "hint_used"]
    questionId: str | None = Field(default=None, max_length=64)
    isCorrect: bool | None = None
    hintUsed: bool = False
    mistakeCode: str | None = Field(default=None, max_length=64)
    misconceptionCode: str | None = Field(default=None, max_length=64)
    context: dict[str, Any] = Field(default_factory=dict)


class LearningEventResponse(BaseModel):
    id: str
    circuitId: str
    conceptKey: str
    eventType: str
    createdAt: str


class LocalProgressImportRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    circuitsVisited: list[str] = Field(default_factory=list, max_length=20)
    challengesAttempted: list[str] = Field(default_factory=list, max_length=50)
    challengesSolved: list[str] = Field(default_factory=list, max_length=50)


class ConceptMasteryItem(BaseModel):
    conceptKey: str
    circuitId: str | None = None
    attemptsTotal: int
    attemptsCorrect: int
    hintsUsedTotal: int
    masteryScore: float | None = None
    evidenceStatus: Literal["insufficient_data", "emerging", "developing", "mastered"]
    updatedAt: str


class MisconceptionItem(BaseModel):
    misconceptionCode: str
    conceptKey: str
    circuitId: str
    occurrenceCount: int
    status: Literal["suspected", "verified", "resolved"]
    firstSeenAt: str
    lastSeenAt: str


class AdaptiveTeacherContextResponse(BaseModel):
    studentId: str
    strengths: list[ConceptMasteryItem]
    weakConcepts: list[ConceptMasteryItem]
    insufficientDataConcepts: list[ConceptMasteryItem]
    repeatedMistakes: list[MisconceptionItem]
    suspectedMistakes: list[MisconceptionItem]
    recentAttempts: list[dict[str, Any]]
    recommendations: list[dict[str, Any]]
    evidencePolicy: str
