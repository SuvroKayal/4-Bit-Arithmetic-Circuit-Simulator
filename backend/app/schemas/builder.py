from typing import Any
from pydantic import BaseModel, ConfigDict, Field


class GraphNodeInput(BaseModel):
    model_config = ConfigDict(extra="allow")
    id: str = Field(min_length=1, max_length=64)
    type: str = Field(min_length=1, max_length=64)
    label: str | None = Field(default=None, max_length=64)
    x: float = 0
    y: float = 0
    rotation: int = 0
    config: dict[str, Any] = Field(default_factory=dict)


class GraphWireInput(BaseModel):
    model_config = ConfigDict(extra="allow")
    id: str = Field(min_length=1, max_length=64)
    fromNode: str = Field(min_length=1, max_length=64)
    fromPin: str = Field(min_length=1, max_length=32)
    toNode: str = Field(min_length=1, max_length=64)
    toPin: str = Field(min_length=1, max_length=32)


class CircuitGraphSimulateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    nodes: list[GraphNodeInput] = Field(default_factory=list, max_length=200)
    wires: list[GraphWireInput] = Field(default_factory=list, max_length=400)
    sequentialState: dict[str, dict[str, Any]] = Field(default_factory=dict)
    resetSequential: bool = False


class CircuitGraphSimulateResponse(BaseModel):
    valid: bool
    nodeOutputs: dict[str, dict[str, int]]
    wireStates: dict[str, int]
    probeOutputs: dict[str, dict[str, Any]]
    sequentialState: dict[str, dict[str, Any]]
    operationTrace: list[dict[str, Any]]
    diagnostics: dict[str, list[str]]
