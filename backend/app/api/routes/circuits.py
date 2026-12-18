from fastapi import APIRouter

from app.schemas.circuits import (
    CircuitMetadata,
    SimulateRequest,
    SimulationResponse,
    TruthTableResponse,
)
from app.services.simulation_service import (
    get_circuit_detail,
    get_truth_table,
    list_circuits,
    run_simulation,
)

router = APIRouter(prefix="/circuits", tags=["circuits"])


@router.get("", response_model=list[CircuitMetadata])
def get_all_circuits():
    return list_circuits()


@router.get("/{circuit_id}", response_model=CircuitMetadata)
def get_circuit(circuit_id: str):
    return get_circuit_detail(circuit_id)


@router.post("/{circuit_id}/simulate", response_model=SimulationResponse)
def simulate_circuit(circuit_id: str, payload: SimulateRequest):
    return run_simulation(circuit_id, payload.inputs)


@router.get("/{circuit_id}/truth-table", response_model=TruthTableResponse)
def circuit_truth_table(circuit_id: str):
    return get_truth_table(circuit_id)
