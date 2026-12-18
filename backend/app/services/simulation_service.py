from fastapi import HTTPException
from pydantic import ValidationError

from app.circuits.operation_mapping import build_operation_map
from app.circuits.registry import CIRCUIT_BY_ID, CIRCUIT_METADATA, SIMULATORS, TRUTH_TABLES
from app.schemas.circuits import (
    Adder4BitInputs,
    ArithmeticUnitInputs,
    FullAdderInputs,
    FullSubtractorInputs,
    MuxInputs,
    Subtractor4BitInputs,
)

INPUT_SCHEMAS = {
    "mux-4to1": MuxInputs,
    "full-adder": FullAdderInputs,
    "adder-4bit": Adder4BitInputs,
    "full-subtractor": FullSubtractorInputs,
    "subtractor-4bit": Subtractor4BitInputs,
    "arithmetic-unit": ArithmeticUnitInputs,
}


def list_circuits() -> list[dict]:
    return CIRCUIT_METADATA


def get_circuit_detail(circuit_id: str) -> dict:
    circuit = CIRCUIT_BY_ID.get(circuit_id)
    if not circuit:
        raise HTTPException(status_code=404, detail=f"Circuit '{circuit_id}' not found.")
    return circuit


def run_simulation(circuit_id: str, raw_inputs: dict) -> dict:
    if circuit_id not in SIMULATORS:
        raise HTTPException(status_code=404, detail=f"Circuit '{circuit_id}' not found.")

    schema = INPUT_SCHEMAS[circuit_id]
    try:
        validated = schema.model_validate(raw_inputs)
    except ValidationError as exc:
        raise HTTPException(
            status_code=422,
            detail={
                "message": "Invalid circuit inputs.",
                "errors": [
                    {
                        "field": ".".join(str(part) for part in err["loc"]),
                        "message": err["msg"],
                    }
                    for err in exc.errors()
                ],
            },
        ) from exc

    result = SIMULATORS[circuit_id](validated.model_dump())
    operation_map = build_operation_map(circuit_id, result)
    return {"circuitId": circuit_id, **result, "operationMap": operation_map}


def get_truth_table(circuit_id: str) -> dict:
    if circuit_id not in TRUTH_TABLES:
        raise HTTPException(status_code=404, detail=f"Circuit '{circuit_id}' not found.")
    rows = TRUTH_TABLES[circuit_id]()
    return {"circuitId": circuit_id, "count": len(rows), "rows": rows}
