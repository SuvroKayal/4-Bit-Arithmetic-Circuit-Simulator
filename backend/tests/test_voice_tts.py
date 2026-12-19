import sys
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import TTSSettings  # noqa: E402
from app.main import app  # noqa: E402
from app.services import rate_limiter, tts_service  # noqa: E402

client = TestClient(app)


@pytest.fixture(autouse=True)
def _reset_rate_limiter_and_tts(monkeypatch):
    rate_limiter.reset_memory_rate_limiter()
    monkeypatch.setenv("LUMEN_RATE_LIMIT_STORAGE", "memory")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_ENABLED", "true")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_MAX_REQUESTS", "30")
    monkeypatch.setenv("LUMEN_TTS_ENABLED", "false")
    monkeypatch.delenv("LUMEN_TTS_SERVICE_URL", raising=False)
    monkeypatch.delenv("LUMEN_TTS_SERVICE_TOKEN", raising=False)
    monkeypatch.setenv("LUMEN_TTS_REQUIRE_AUTH", "false")


def test_tts_request_validation():
    for bad_payload in [
        {"text": "   ", "language": "en", "voice": "configured_voice", "style": "warm_teacher"},
        {"text": "x" * 4001, "language": "en", "voice": "configured_voice", "style": "warm_teacher"},
        {"text": "Hello", "language": "fr", "voice": "configured_voice", "style": "warm_teacher"},
        {"text": "Hello", "language": "en", "voice": "unknown_voice", "style": "warm_teacher"},
        {"text": "Hello", "language": "en", "voice": "configured_voice", "style": "unknown_style"},
    ]:
        res = client.post("/api/voice/speak", json=bad_payload)
        assert res.status_code == 422


def test_tts_provider_abstraction_and_disabled_503():
    cfg = TTSSettings(
        enabled=True,
        provider="qwen3",
        service_url="https://tts.example.invalid/speak",
        service_token="tok",
        timeout_seconds=5.0,
        max_text_length=1200,
        require_auth=False,
    )
    provider = tts_service.get_tts_provider(cfg)
    assert isinstance(provider, tts_service.Qwen3TTSProvider)

    with pytest.raises(tts_service.TTSNotConfiguredError):
        tts_service.get_tts_provider(
            TTSSettings(
                enabled=True,
                provider="unsupported",
                service_url="https://tts.example.invalid/speak",
                service_token="",
                timeout_seconds=5.0,
                max_text_length=1200,
                require_auth=False,
            )
        )

    res = client.post("/api/voice/speak", json={"text": "Sum is 0 because 1 XOR 1 = 0."})
    assert res.status_code == 503


def test_tts_mocked_success_timeout_and_unavailable(monkeypatch):
    monkeypatch.setenv("LUMEN_TTS_ENABLED", "true")
    monkeypatch.setenv("LUMEN_TTS_PROVIDER", "qwen3")
    monkeypatch.setenv("LUMEN_TTS_SERVICE_URL", "https://tts.example.invalid/synthesize")
    monkeypatch.setenv("LUMEN_TTS_SERVICE_TOKEN", "tts-secret-token")
    monkeypatch.setenv("GEMINI_API_KEY", "gemini-should-never-be-sent")

    captured = {}
    original_post = tts_service.httpx.Client.post

    class FakeAudioResp:
        content = b"RIFFdemo-wav-bytes"
        headers = {"content-type": "audio/wav"}

        def raise_for_status(self):
            return None

    def fake_success_post(self, url, *args, headers=None, json=None, **kwargs):
        if not str(url).startswith("https://tts.example.invalid"):
            return original_post(self, url, *args, headers=headers, json=json, **kwargs)
        captured["url"] = url
        captured["headers"] = headers
        captured["json"] = json
        return FakeAudioResp()

    monkeypatch.setattr(tts_service.httpx.Client, "post", fake_success_post)
    res = client.post(
        "/api/voice/speak",
        json={
            "text": "Carry-out is 1 when both A and B are 1.",
            "language": "en",
            "voice": "configured_voice",
            "style": "warm_teacher",
        },
    )
    assert res.status_code == 200
    assert res.content == b"RIFFdemo-wav-bytes"
    assert res.headers["content-type"] == "audio/wav"
    assert res.headers["x-lumen-tts-provider"] == "qwen3"
    assert res.headers["cache-control"] == "no-store"
    assert captured["headers"]["Authorization"] == "Bearer tts-secret-token"
    assert "gemini-should-never-be-sent" not in str(captured["headers"])

    def fake_timeout_post(self, url, *args, headers=None, json=None, **kwargs):
        if not str(url).startswith("https://tts.example.invalid"):
            return original_post(self, url, *args, headers=headers, json=json, **kwargs)
        raise httpx.ReadTimeout("TTS timed out")

    monkeypatch.setattr(tts_service.httpx.Client, "post", fake_timeout_post)
    res_timeout = client.post("/api/voice/speak", json={"text": "Test timeout"})
    assert res_timeout.status_code == 504

    def fake_unavailable_post(self, url, *args, headers=None, json=None, **kwargs):
        if not str(url).startswith("https://tts.example.invalid"):
            return original_post(self, url, *args, headers=headers, json=json, **kwargs)
        req = httpx.Request("POST", url)
        resp = httpx.Response(503, request=req)
        raise httpx.HTTPStatusError("Unavailable", request=req, response=resp)

    monkeypatch.setattr(tts_service.httpx.Client, "post", fake_unavailable_post)
    res_unavail = client.post("/api/voice/speak", json={"text": "Test unavailable"})
    assert res_unavail.status_code == 503
    assert "tts-secret-token" not in res_unavail.text


def test_tts_auth_and_rate_limit(monkeypatch):
    monkeypatch.setenv("LUMEN_TTS_ENABLED", "true")
    monkeypatch.setenv("LUMEN_TTS_SERVICE_URL", "https://tts.example.invalid/synthesize")
    monkeypatch.setenv("LUMEN_TTS_REQUIRE_AUTH", "true")

    unauth = client.post("/api/voice/speak", json={"text": "Requires auth"})
    assert unauth.status_code == 401

    bad_token = client.post(
        "/api/voice/speak",
        headers={"Authorization": "Bearer invalid.jwt.token"},
        json={"text": "Invalid token"},
    )
    assert bad_token.status_code == 401

    monkeypatch.setenv("LUMEN_TTS_REQUIRE_AUTH", "false")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_MAX_REQUESTS", "1")
    first = client.post("/api/voice/speak", json={"text": "First request"})
    assert first.status_code == 503  # Allowed through rate limiter, hits unmocked unreachable URL -> 503
    second = client.post("/api/voice/speak", json={"text": "Second request"})
    assert second.status_code == 429
    assert "retry-after" in second.headers
