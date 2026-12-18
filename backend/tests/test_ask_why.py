import base64
import hashlib
import hmac
import json
import sys
import time
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.main import create_app  # noqa: E402
from app.services import ai_teaching_service, rate_limiter  # noqa: E402


def _make_hs256_jwt(sub: str, secret: str) -> str:
    def b64(obj: dict) -> str:
        raw = json.dumps(obj, separators=(",", ":")).encode("utf-8")
        return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")

    header = b64({"alg": "HS256", "typ": "JWT"})
    payload = b64({"sub": sub, "exp": int(time.time()) + 3600})
    signing_input = f"{header}.{payload}".encode("ascii")
    sig = base64.urlsafe_b64encode(
        hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    ).decode("ascii").rstrip("=")
    return f"{header}.{payload}.{sig}"


def test_ask_why_uses_deterministic_engine_and_handles_invalid_context(monkeypatch):
    rate_limiter.reset_memory_rate_limiter()
    monkeypatch.setenv("LUMEN_AI_PROVIDER", "none")
    monkeypatch.setenv("LUMEN_AI_CACHE_ENABLED", "false")
    client = TestClient(create_app())

    res = client.post(
        "/api/instructor/ask-why",
        json={"circuitId": "full-adder", "inputs": {"a": 1, "b": 1, "cin": 0}},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["observedOutputs"] == {"sum": 0, "cout": 1}
    assert body["source"] == "deterministic-fallback"
    assert body["personalized"] is False

    # Unknown circuit -> 404; invalid inputs -> 422
    assert (
        client.post("/api/instructor/ask-why", json={"circuitId": "unknown", "inputs": {"a": 1}}).status_code == 404
    )
    assert (
        client.post("/api/instructor/ask-why", json={"circuitId": "full-adder", "inputs": {"a": 9}}).status_code == 422
    )


def test_ask_why_gemini_failure_falls_back_without_leaking_key(monkeypatch):
    rate_limiter.reset_memory_rate_limiter()
    secret_key = "AIza-fake-ask-why-secret"
    monkeypatch.setenv("LUMEN_AI_PROVIDER", "gemini")
    monkeypatch.setenv("LUMEN_AI_API_KEY", secret_key)
    monkeypatch.setenv("LUMEN_AI_CACHE_ENABLED", "false")

    def broken_gemini(*_args, **_kwargs):
        raise TimeoutError(f"Upstream timeout with key {secret_key}")

    monkeypatch.setattr(ai_teaching_service.GeminiTeachingProvider, "generate_explanation", broken_gemini)
    client = TestClient(create_app())

    res = client.post(
        "/api/instructor/ask-why",
        json={"circuitId": "mux-4to1", "inputs": {"d0": 0, "d1": 1, "d2": 0, "d3": 0, "s0": 1, "s1": 0}},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["observedOutputs"] == {"y": 1}
    assert body["source"] == "deterministic-fallback"
    assert secret_key not in res.text


def test_ask_why_personalized_isolation_and_no_invented_mastery(monkeypatch, tmp_path):
    rate_limiter.reset_memory_rate_limiter()
    jwt_secret = "test-jwt-secret-not-real"
    monkeypatch.setenv("SUPABASE_JWT_SECRET", jwt_secret)
    monkeypatch.setenv("LUMEN_LEARNING_STORAGE", "sqlite")
    monkeypatch.setenv("LUMEN_LEARNING_DB_PATH", str(tmp_path / "ask_why_learning.db"))
    monkeypatch.setenv("LUMEN_AI_PROVIDER", "none")
    monkeypatch.setenv("LUMEN_AI_CACHE_ENABLED", "false")
    monkeypatch.delenv("SUPABASE_URL", raising=False)

    token_a = _make_hs256_jwt("student-a", jwt_secret)
    token_b = _make_hs256_jwt("student-b", jwt_secret)
    client = TestClient(create_app())

    # Student A has 2 repeated mistakes on full-adder -> verified misconception, still insufficient data for mastery
    for idx in range(2):
        client.post(
            "/api/learning/events",
            headers={"Authorization": f"Bearer {token_a}"},
            json={
                "circuitId": "full-adder",
                "conceptKey": "full-adder-carry",
                "eventType": "question_attempt",
                "questionId": f"q-{idx}",
                "isCorrect": False,
                "misconceptionCode": "carry_ignored",
            },
        )

    res_a = client.post(
        "/api/instructor/ask-why",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"circuitId": "full-adder", "inputs": {"a": 1, "b": 1, "cin": 0}},
    )
    assert res_a.status_code == 200
    body_a = res_a.json()
    assert body_a["personalized"] is True
    assert "carry_ignored" in body_a["explanation"]

    # Student B must NOT see Student A's misconception
    res_b = client.post(
        "/api/instructor/ask-why",
        headers={"Authorization": f"Bearer {token_b}"},
        json={"circuitId": "full-adder", "inputs": {"a": 1, "b": 1, "cin": 0}},
    )
    assert res_b.status_code == 200
    assert "carry_ignored" not in res_b.json()["explanation"]

    # Viewing explanation must record explanation_viewed without inventing mastery
    ctx_a = client.get("/api/learning/adaptive-context", headers={"Authorization": f"Bearer {token_a}"}).json()
    assert any(ev["eventType"] == "explanation_viewed" for ev in ctx_a["recentAttempts"])
    assert ctx_a["strengths"] == []
