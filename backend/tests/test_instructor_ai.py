import sys
from pathlib import Path

from fastapi.testclient import TestClient
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import AISettings  # noqa: E402
from app.main import app  # noqa: E402
from app.services import ai_teaching_service  # noqa: E402

client = TestClient(app)


@pytest.fixture(autouse=True)
def _disable_cache_for_provider_unit_tests(monkeypatch):
    monkeypatch.setenv("LUMEN_AI_CACHE_ENABLED", "false")

SAMPLE_PAYLOAD = {
    "circuitId": "full-adder",
    "circuitName": "Full Adder",
    "operation": {
        "stepIndex": 0,
        "operationId": "fa-xor1",
        "stage": "core",
        "gateType": "XOR",
        "svgElementId": "fa-xor1",
        "wireIds": ["wire-a-xor1", "wire-b-xor1"],
        "inputs": {"a": 1, "b": 1},
        "output": {"xor1": 0},
        "dependsOn": [],
        "expression": "A ⊕ B = 1 ⊕ 1 = 0",
    },
    "inputs": {"a": 1, "b": 1, "cin": 0},
    "outputs": {"sum": 0, "cout": 1},
    "level": "standard",
}


def test_explain_endpoint_defaults_to_deterministic_fallback():
    res = client.post("/api/instructor/explain", json=SAMPLE_PAYLOAD)
    assert res.status_code == 200
    body = res.json()
    assert body["source"] == "deterministic-fallback"
    assert body["provider"] == "deterministic"
    assert "fa-xor1" in body["explanation"]
    # AI endpoint never returns or overrides circuit outputs
    assert "outputs" not in body


def test_missing_api_key_falls_back_gracefully():
    cfg = AISettings(
        provider="gemini",
        api_key="",
        model="gemini-2.5-flash",
        timeout_seconds=5.0,
        max_requests_per_minute=30,
    )
    out = ai_teaching_service.explain_operation_with_ai(SAMPLE_PAYLOAD, settings=cfg)
    assert out["source"] == "deterministic-fallback"
    assert "not configured" in out["fallbackReason"]


def test_provider_failure_falls_back_without_crashing(monkeypatch):
    def broken_post(*_args, **_kwargs):
        raise TimeoutError("Simulated provider timeout")

    monkeypatch.setattr(ai_teaching_service.httpx.Client, "post", broken_post)
    cfg = AISettings(
        provider="gemini",
        api_key="test-key-not-real",
        model="gemini-2.5-flash",
        timeout_seconds=1.0,
        max_requests_per_minute=30,
    )
    ai_teaching_service._REQUEST_TIMESTAMPS.clear()
    out = ai_teaching_service.explain_operation_with_ai(SAMPLE_PAYLOAD, settings=cfg)
    assert out["source"] == "deterministic-fallback"
    assert "failed or timed out" in out["fallbackReason"]


def test_rate_limit_triggers_deterministic_fallback():
    cfg = AISettings(
        provider="openai",
        api_key="test-key-not-real",
        model="gpt-4o-mini",
        timeout_seconds=1.0,
        max_requests_per_minute=1,
    )
    ai_teaching_service._REQUEST_TIMESTAMPS.clear()
    ai_teaching_service._REQUEST_TIMESTAMPS.append(ai_teaching_service.time.monotonic())
    out = ai_teaching_service.explain_operation_with_ai(SAMPLE_PAYLOAD, settings=cfg)
    assert out["source"] == "deterministic-fallback"
    assert "rate limit" in out["fallbackReason"]


def test_http_401_429_503_and_malformed_json_fall_back_safely(monkeypatch):
    import httpx

    for status_code in (401, 429, 503):
        def fake_http_error(*_args, **_kwargs):
            req = httpx.Request("POST", "https://example.invalid")
            resp = httpx.Response(status_code, request=req)
            raise httpx.HTTPStatusError(f"HTTP {status_code}", request=req, response=resp)

        monkeypatch.setenv("LUMEN_AI_CACHE_ENABLED", "false")
        monkeypatch.setattr(ai_teaching_service.httpx.Client, "post", fake_http_error)
        ai_teaching_service._REQUEST_TIMESTAMPS.clear()
        cfg = AISettings(
            provider="openai",
            api_key="test-key-not-real",
            model="gpt-4o-mini",
            timeout_seconds=2.0,
            max_requests_per_minute=30,
        )
        out = ai_teaching_service.explain_operation_with_ai(SAMPLE_PAYLOAD, settings=cfg)
        assert out["source"] == "deterministic-fallback"

    class MalformedResp:
        def raise_for_status(self):
            return None

        def json(self):
            return {"choices": [{"message": {"content": "not-valid-json"}}]}

    monkeypatch.setattr(ai_teaching_service.httpx.Client, "post", lambda *_a, **_kw: MalformedResp())
    ai_teaching_service._REQUEST_TIMESTAMPS.clear()
    out = ai_teaching_service.explain_operation_with_ai(
        SAMPLE_PAYLOAD,
        settings=AISettings(
            provider="openai",
            api_key="test-key-not-real",
            model="gpt-4o-mini",
            timeout_seconds=2.0,
            max_requests_per_minute=30,
        ),
    )
    assert out["source"] == "deterministic-fallback"


def test_gemini_sends_api_key_in_header_not_url(monkeypatch):
    import json

    secret_key = "AIza-fake-test-secret-do-not-leak"
    captured = {}

    class SuccessGeminiResp:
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
                                            "explanation": "XOR outputs 0 when inputs match.",
                                            "hint": "Check A and B.",
                                            "followUpQuestion": "What if B flips?",
                                        }
                                    )
                                }
                            ]
                        }
                    }
                ]
            }

    def fake_post(_self, url, **kwargs):
        captured["url"] = url
        captured["headers"] = kwargs.get("headers", {})
        return SuccessGeminiResp()

    monkeypatch.setenv("LUMEN_AI_CACHE_ENABLED", "false")
    monkeypatch.setattr(ai_teaching_service.httpx.Client, "post", fake_post)
    ai_teaching_service._REQUEST_TIMESTAMPS.clear()
    cfg = AISettings(
        provider="gemini",
        api_key=secret_key,
        model="gemini-2.5-flash",
        timeout_seconds=3.0,
        max_requests_per_minute=30,
    )
    out = ai_teaching_service.explain_operation_with_ai(SAMPLE_PAYLOAD, settings=cfg)
    assert out["source"] == "ai"
    assert out["provider"] == "gemini"
    assert secret_key not in captured["url"]
    assert "key=" not in captured["url"]
    assert captured["headers"].get("x-goog-api-key") == secret_key


def test_gemini_error_and_logs_do_not_expose_api_key(monkeypatch, caplog):
    import httpx
    import json

    secret_key = "AIza-fake-test-secret-do-not-leak"

    def fake_http_error(_self, url, **_kwargs):
        req = httpx.Request("POST", url)
        resp = httpx.Response(503, request=req)
        raise httpx.HTTPStatusError("HTTP 503", request=req, response=resp)

    monkeypatch.setenv("LUMEN_AI_CACHE_ENABLED", "false")
    monkeypatch.setattr(ai_teaching_service.httpx.Client, "post", fake_http_error)
    ai_teaching_service._REQUEST_TIMESTAMPS.clear()
    cfg = AISettings(
        provider="gemini",
        api_key=secret_key,
        model="gemini-2.5-flash",
        timeout_seconds=2.0,
        max_requests_per_minute=30,
    )
    out = ai_teaching_service.explain_operation_with_ai(SAMPLE_PAYLOAD, settings=cfg)
    assert out["source"] == "deterministic-fallback"
    assert secret_key not in json.dumps(out)
    assert secret_key not in caplog.text
