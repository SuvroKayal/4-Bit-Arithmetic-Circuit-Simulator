import json
import sys
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import AISettings, get_ai_settings  # noqa: E402
from app.main import app  # noqa: E402
from app.services import ai_teaching_service  # noqa: E402

client = TestClient(app)


@pytest.fixture(autouse=True)
def _reset_ai_state(monkeypatch):
    monkeypatch.setenv("LUMEN_AI_CACHE_ENABLED", "false")
    ai_teaching_service._REQUEST_TIMESTAMPS.clear()


def test_gemini_api_key_alias_loaded_when_lumen_key_empty(monkeypatch):
    monkeypatch.setenv("LUMEN_AI_PROVIDER", "gemini")
    monkeypatch.delenv("LUMEN_AI_API_KEY", raising=False)
    monkeypatch.setenv("GEMINI_API_KEY", "test-gemini-alias-key")
    cfg = get_ai_settings()
    assert cfg.provider == "gemini"
    assert cfg.api_key == "test-gemini-alias-key"


def test_gemini_error_cases_return_sanitized_fallback(monkeypatch):
    secret = "fake-secret-key-never-leak"
    cfg = AISettings(
        provider="gemini",
        api_key=secret,
        model="gemini-3.5-flash-lite",
        timeout_seconds=2.0,
        max_requests_per_minute=30,
    )
    sample = {
        "circuitId": "full-adder",
        "circuitName": "Full Adder",
        "operation": {"operationId": "fa-xor1", "gateType": "XOR", "inputs": {"a": 1, "b": 1}, "output": {"xor1": 0}, "expression": "1 XOR 1 = 0"},
        "inputs": {"a": 1, "b": 1, "cin": 0},
        "outputs": {"sum": 0, "cout": 1},
    }

    cases = [
        (401, "authentication failed"),
        (429, "quota or rate limit"),
        (503, "temporarily unavailable"),
    ]
    for status_code, expected_phrase in cases:
        def fake_http_error(*_args, **_kwargs):
            req = httpx.Request("POST", "https://generativelanguage.googleapis.com/v1beta/models/gemini:generateContent")
            resp = httpx.Response(status_code, request=req, text=f"raw provider detail {secret}")
            raise httpx.HTTPStatusError(f"HTTP {status_code}", request=req, response=resp)

        monkeypatch.setattr(ai_teaching_service.httpx.Client, "post", fake_http_error)
        out = ai_teaching_service.explain_operation_with_ai(sample, settings=cfg)
        assert out["source"] == "deterministic-fallback"
        assert expected_phrase in out["fallbackReason"]
        assert secret not in json.dumps(out)

    def fake_timeout(*_args, **_kwargs):
        raise httpx.ReadTimeout("timed out")

    monkeypatch.setattr(ai_teaching_service.httpx.Client, "post", fake_timeout)
    out = ai_teaching_service.explain_operation_with_ai(sample, settings=cfg)
    assert out["source"] == "deterministic-fallback"
    assert "timed out" in out["fallbackReason"]
    assert secret not in json.dumps(out)


def test_ask_why_supports_voice_teacher_history_and_student_answer(monkeypatch):
    captured = {}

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
                                            "explanation": "Sum is 0 because 1 XOR 1 = 0 and Cin is 0.",
                                            "hint": "Check how Cout carries 1 when A=1 and B=1.",
                                            "followUpQuestion": "What would Sum be if Cin became 1?",
                                        }
                                    )
                                }
                            ]
                        }
                    }
                ]
            }

    original_post = ai_teaching_service.httpx.Client.post

    def fake_post(self, url, *args, headers=None, json=None, **kwargs):
        if not str(url).startswith("https://generativelanguage.googleapis.com"):
            return original_post(self, url, *args, headers=headers, json=json, **kwargs)
        captured["url"] = url
        captured["headers"] = headers
        captured["prompt"] = json["contents"][0]["parts"][0]["text"]
        return FakeResp()

    monkeypatch.setenv("LUMEN_AI_PROVIDER", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "test-voice-key")
    monkeypatch.setattr(ai_teaching_service.httpx.Client, "post", fake_post)

    res = client.post(
        "/api/instructor/ask-why",
        json={
            "circuitId": "full-adder",
            "inputs": {"a": 1, "b": 1, "cin": 0},
            "question": "Why is sum zero here?",
            "studentAnswer": "1",
            "history": [
                {"role": "student", "text": "What does XOR do?"},
                {"role": "tutor", "text": "XOR outputs 1 when inputs differ."},
            ],
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["observedOutputs"] == {"sum": 0, "cout": 1}
    assert body["source"] == "ai"
    assert body["provider"] == "gemini"
    assert captured["headers"]["x-goog-api-key"] == "test-voice-key"
    assert "Why is sum zero here?" in captured["prompt"]
    assert "Student Answer" in captured["prompt"]
    assert "What does XOR do?" in captured["prompt"]
