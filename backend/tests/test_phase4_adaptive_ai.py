import json
import sys
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core import auth as core_auth  # noqa: E402
from app.core import database as core_db  # noqa: E402
from app.main import app  # noqa: E402
from app.services import ai_teaching_service  # noqa: E402
from tests.test_mongo_and_google_auth import _FakeDB  # noqa: E402

client = TestClient(app)

SAMPLE_NODES = [
    {"id": "sw_a", "type": "SWITCH", "config": {"value": 1}},
    {"id": "sw_b", "type": "SWITCH", "config": {"value": 0}},
    {"id": "xor1", "type": "XOR"},
    {"id": "led", "type": "PROBE", "label": "Y"},
]
SAMPLE_WIRES = [
    {"id": "w1", "fromNode": "sw_a", "fromPin": "q", "toNode": "xor1", "toPin": "a"},
    {"id": "w2", "fromNode": "sw_b", "fromPin": "q", "toNode": "xor1", "toPin": "b"},
    {"id": "w3", "fromNode": "xor1", "fromPin": "y", "toNode": "led", "toPin": "d"},
]


def test_graph_explain_deterministic_step_and_gemini_prompt(monkeypatch):
    captured = {}
    original_post = ai_teaching_service.httpx.Client.post

    class FakeResp:
        def raise_for_status(self):
            return None

        def json(self):
            return {
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {
                                    "text": json.dumps(
                                        {
                                            "explanation": "XOR outputs 1 because inputs 1 and 0 differ.",
                                            "hint": "Check both input switches.",
                                            "followUpQuestion": "What if sw_b becomes 1?",
                                        }
                                    )
                                }
                            ]
                        }
                    }
                ]
            }

    def fake_post(self, url, *args, headers=None, json=None, **kwargs):
        if not str(url).startswith("https://generativelanguage.googleapis.com"):
            return original_post(self, url, *args, headers=headers, json=json, **kwargs)
        captured["prompt"] = json["contents"][0]["parts"][0]["text"]
        return FakeResp()

    monkeypatch.setenv("LUMEN_AI_PROVIDER", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "test-phase4-key")
    monkeypatch.setenv("LUMEN_AI_CACHE_ENABLED", "false")
    monkeypatch.setattr(ai_teaching_service.httpx.Client, "post", fake_post)

    res = client.post(
        "/api/instructor/graph-explain",
        json={
            "simulationVersion": 7,
            "circuitName": "Custom XOR",
            "mode": "step",
            "stepIndex": 2,
            "level": "technical",
            "nodes": SAMPLE_NODES,
            "wires": SAMPLE_WIRES,
            "question": "Why is Y high?",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["simulationVersion"] == 7
    assert body["valid"] is True
    assert body["activeStep"]["nodeId"] == "xor1"
    assert body["probeOutputs"]["led"]["value"] == 1
    assert "Simulation Version: 7" in captured["prompt"]
    assert "Why is Y high?" in captured["prompt"]


def test_graph_explain_rejects_invalid_cycle_without_calling_ai():
    res = client.post(
        "/api/instructor/graph-explain",
        json={
            "simulationVersion": 3,
            "nodes": [{"id": "n1", "type": "NOT"}, {"id": "n2", "type": "NOT"}],
            "wires": [
                {"id": "w1", "fromNode": "n1", "fromPin": "y", "toNode": "n2", "toPin": "a"},
                {"id": "w2", "fromNode": "n2", "fromPin": "y", "toNode": "n1", "toPin": "a"},
            ],
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["valid"] is False
    assert body["simulationVersion"] == 3
    assert "validation error" in body["explanation"].lower()


def test_assess_distinguishes_single_mistake_from_recurring_misconception(monkeypatch):
    fake_db = _FakeDB()

    async def fake_get_db():
        return fake_db

    monkeypatch.setattr(core_db.db_manager, "get_db", fake_get_db)
    monkeypatch.setenv("MONGODB_URI", "mongodb://localhost:27017")
    monkeypatch.setenv("LUMEN_AUTH_SECRET", "test-phase4-secret-123456")

    tok = core_auth.create_session_token(user_id="usr_phase4")
    headers = {"Authorization": f"Bearer {tok}"}

    # First wrong answer: observedMistake set, inferredMisconception still None
    r1 = client.post(
        "/api/instructor/assess",
        headers=headers,
        json={
            "circuitId": "custom-builder",
            "conceptKey": "xor1",
            "studentAnswer": "0",
            "nodes": SAMPLE_NODES,
            "wires": SAMPLE_WIRES,
        },
    )
    assert r1.status_code == 200
    b1 = r1.json()
    assert b1["isCorrect"] is False
    assert b1["expectedAnswer"] == "1"
    assert b1["observedMistake"] is not None
    assert b1["inferredMisconception"] is None
    assert b1["recorded"] is True

    # Second wrong answer: recurring pattern reaches threshold -> inferredMisconception surfaced
    r2 = client.post(
        "/api/instructor/assess",
        headers=headers,
        json={
            "circuitId": "custom-builder",
            "conceptKey": "xor1",
            "studentAnswer": "0",
            "nodes": SAMPLE_NODES,
            "wires": SAMPLE_WIRES,
        },
    )
    assert r2.status_code == 200
    assert r2.json()["inferredMisconception"] is not None

    # Correct answer
    r3 = client.post(
        "/api/instructor/assess",
        headers=headers,
        json={
            "circuitId": "custom-builder",
            "conceptKey": "xor1",
            "studentAnswer": "1",
            "nodes": SAMPLE_NODES,
            "wires": SAMPLE_WIRES,
        },
    )
    assert r3.status_code == 200
    assert r3.json()["isCorrect"] is True
