import sys
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.main import app  # noqa: E402

client = TestClient(app)


def test_health_endpoint():
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["service"] == "lumen-backend"
    assert body["database"] in ("unconfigured", "connected", "unavailable")


def test_list_circuits_returns_all_six():
    res = client.get("/api/circuits")
    assert res.status_code == 200
    items = res.json()
    assert len(items) == 6
    ids = [item["id"] for item in items]
    assert ids == [
        "mux-4to1",
        "full-adder",
        "adder-4bit",
        "full-subtractor",
        "subtractor-4bit",
        "arithmetic-unit",
    ]


def test_get_circuit_detail_and_404():
    res = client.get("/api/circuits/full-adder")
    assert res.status_code == 200
    assert res.json()["id"] == "full-adder"

    missing = client.get("/api/circuits/does-not-exist")
    assert missing.status_code == 404


def test_simulate_valid_circuits():
    mux = client.post(
        "/api/circuits/mux-4to1/simulate",
        json={"inputs": {"d0": 0, "d1": 1, "d2": 0, "d3": 1, "s0": 1, "s1": 0}},
    )
    assert mux.status_code == 200
    assert mux.json()["outputs"]["y"] == 1
    assert mux.json()["selected"] == 1

    adder4 = client.post(
        "/api/circuits/adder-4bit/simulate",
        json={"inputs": {"a": 15, "b": 1, "cin": 0}},
    )
    assert adder4.status_code == 200
    assert adder4.json()["outputs"] == {"sum": 0, "cout": 1}

    alu = client.post(
        "/api/circuits/arithmetic-unit/simulate",
        json={"inputs": {"a": 3, "b": 8, "operation": "sub"}},
    )
    assert alu.status_code == 200
    assert alu.json()["outputs"]["result"] == 11
    assert alu.json()["outputs"]["flag"] == 1


def test_simulate_validation_errors():
    # Out of range 4-bit input
    bad_range = client.post(
        "/api/circuits/adder-4bit/simulate",
        json={"inputs": {"a": 16, "b": 2, "cin": 0}},
    )
    assert bad_range.status_code == 422

    # Missing required field
    missing_field = client.post(
        "/api/circuits/full-adder/simulate",
        json={"inputs": {"a": 1, "b": 0}},
    )
    assert missing_field.status_code == 422

    # Invalid bit value
    bad_bit = client.post(
        "/api/circuits/full-subtractor/simulate",
        json={"inputs": {"a": 2, "b": 0, "bin": 0}},
    )
    assert bad_bit.status_code == 422

    # Invalid operation
    bad_op = client.post(
        "/api/circuits/arithmetic-unit/simulate",
        json={"inputs": {"a": 1, "b": 2, "operation": "mul"}},
    )
    assert bad_op.status_code == 422

    # Invalid circuit ID
    bad_id = client.post(
        "/api/circuits/unknown-circuit/simulate",
        json={"inputs": {"a": 1}},
    )
    assert bad_id.status_code == 404


def test_truth_table_endpoint():
    res = client.get("/api/circuits/adder-4bit/truth-table")
    assert res.status_code == 200
    body = res.json()
    assert body["circuitId"] == "adder-4bit"
    assert body["count"] == 512


def test_feedback_endpoint(monkeypatch, tmp_path):
    monkeypatch.setenv("LUMEN_FEEDBACK_STORAGE", "sqlite")
    monkeypatch.setenv("LUMEN_FEEDBACK_DB_PATH", str(tmp_path / "api_feedback.db"))

    res = client.post(
        "/api/feedback",
        json={
            "category": "Bug Report",
            "subject": "Carry label",
            "message": "The carry path was very clear.",
        },
    )
    assert res.status_code == 201
    body = res.json()
    assert body["status"] == "accepted"
    assert body["persisted"] is True

    invalid = client.post(
        "/api/feedback",
        json={"category": "Bug Report", "subject": "", "message": "Empty subject"},
    )
    assert invalid.status_code == 422


def test_cors_origins_from_env_and_wildcard_rejection(monkeypatch):
    from app.core.config import get_cors_origins
    from app.main import create_app

    monkeypatch.setenv("LUMEN_CORS_ORIGINS", "https://lumen.example.com/, *, http://localhost:3000")
    assert get_cors_origins() == ["https://lumen.example.com", "http://localhost:3000"]

    env_client = TestClient(create_app())
    allowed = env_client.get("/api/health", headers={"Origin": "https://lumen.example.com"})
    assert allowed.headers.get("access-control-allow-origin") == "https://lumen.example.com"

    disallowed = env_client.get("/api/health", headers={"Origin": "https://evil.example.com"})
    assert "access-control-allow-origin" not in disallowed.headers
