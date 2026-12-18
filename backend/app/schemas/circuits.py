from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field, StrictInt


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class MuxInputs(StrictModel):
    d0: StrictInt = Field(ge=0, le=1)
    d1: StrictInt = Field(ge=0, le=1)
    d2: StrictInt = Field(ge=0, le=1)
    d3: StrictInt = Field(ge=0, le=1)
    s0: StrictInt = Field(ge=0, le=1)
    s1: StrictInt = Field(ge=0, le=1)


class FullAdderInputs(StrictModel):
    a: StrictInt = Field(ge=0, le=1)
    b: StrictInt = Field(ge=0, le=1)
    cin: StrictInt = Field(ge=0, le=1)


class Adder4BitInputs(StrictModel):
    a: StrictInt = Field(ge=0, le=15)
    b: StrictInt = Field(ge=0, le=15)
    cin: StrictInt = Field(ge=0, le=1)


class FullSubtractorInputs(StrictModel):
    a: StrictInt = Field(ge=0, le=1)
    b: StrictInt = Field(ge=0, le=1)
    bin: StrictInt = Field(ge=0, le=1)


class Subtractor4BitInputs(StrictModel):
    a: StrictInt = Field(ge=0, le=15)
    b: StrictInt = Field(ge=0, le=15)


class ArithmeticUnitInputs(StrictModel):
    a: StrictInt = Field(ge=0, le=15)
    b: StrictInt = Field(ge=0, le=15)
    operation: Literal["add", "sub", "inc", "dec"]


class SimulateRequest(StrictModel):
    inputs: dict[str, Any]


class CircuitOperation(BaseModel):
    stepIndex: int
    operationId: str
    stage: str | None = None
    gateType: str
    svgElementId: str
    wireIds: list[str]
    inputs: dict[str, Any]
    output: dict[str, Any]
    dependsOn: list[str]
    expression: str


class SimulationResponse(BaseModel):
    circuitId: str
    inputs: dict[str, Any]
    outputs: dict[str, Any]
    steps: list[str]
    gates: dict[str, Any] | None = None
    stages: list[dict[str, Any]] | None = None
    operandMux: dict[str, Any] | None = None
    selected: int | None = None
    modeCode: str | None = None
    operationMap: list[CircuitOperation] | None = None


class TruthTableResponse(BaseModel):
    circuitId: str
    count: int
    rows: list[dict[str, Any]]


class CircuitMetadata(BaseModel):
    id: str
    name: str
    short: str
    category: str
    level: str
    accent: str
    symbol: str
    description: str
    why: str
    principle: str
    rule: str
    inputs: list[str]
    outputLabels: list[str]
    defaultInputs: dict[str, Any]
