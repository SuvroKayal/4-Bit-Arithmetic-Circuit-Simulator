import sys
from concurrent.futures import TimeoutError as FuturesTimeoutError
from pathlib import Path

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
    tts_service.clear_tts_cache()
    monkeypatch.setenv("LUMEN_RATE_LIMIT_STORAGE", "memory")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_ENABLED", "true")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_MAX_REQUESTS", "30")
    monkeypatch.setenv("TTS_ENABLED", "false")
    monkeypatch.setenv("LUMEN_TTS_ENABLED", "false")
    monkeypatch.setenv("LUMEN_TTS_REQUIRE_AUTH", "false")
    monkeypatch.setenv("TTS_CACHE_MAX_ENTRIES", "32")


def test_tts_request_validation():
    for bad_payload in [
        {"text": "   "},
        {"text": "x" * 4001},
        {"text": "Hello", "voice_description": "override attempt"},
    ]:
        res = client.post("/api/voice/speak", json=bad_payload)
        assert res.status_code == 422


def test_tts_disabled_and_provider_abstraction():
    res = client.post("/api/voice/speak", json={"text": "Sum is 0 because 1 XOR 1 = 0."})
    assert res.status_code == 503

    cfg = TTSSettings(
        enabled=True,
        provider="qwen3",
        space_id="Qwen/Qwen3-TTS",
        api_name="/generate_voice_design",
        language="English",
        voice_description="Teacher voice",
        max_text_length=1200,
        timeout_seconds=90.0,
        hf_token="",
        require_auth=False,
        cache_max_entries=32,
    )
    assert isinstance(tts_service.get_tts_provider(cfg), tts_service.Qwen3TTSProvider)

    with pytest.raises(tts_service.TTSNotConfiguredError):
        tts_service.get_tts_provider(
            TTSSettings(
                enabled=True,
                provider="unsupported",
                space_id="Qwen/Qwen3-TTS",
                api_name="/generate_voice_design",
                language="English",
                voice_description="Teacher voice",
                max_text_length=1200,
                timeout_seconds=90.0,
                hf_token="",
                require_auth=False,
                cache_max_entries=32,
            )
        )


def test_tts_mocked_gradio_success_temp_cleanup_and_cache(monkeypatch):
    monkeypatch.setenv("TTS_ENABLED", "true")
    monkeypatch.setenv("TTS_PROVIDER", "qwen3")
    monkeypatch.setenv("TTS_SPACE_ID", "Qwen/Qwen3-TTS")
    monkeypatch.setenv("TTS_API_NAME", "/generate_voice_design")
    monkeypatch.setenv("TTS_LANGUAGE", "English")

    created_files: list[Path] = []
    call_count = 0

    class FakeJob:
        def __init__(self, tmp_dir: str):
            self.tmp_dir = Path(tmp_dir)

        def result(self, timeout=None):
            audio_file = self.tmp_dir / "generated.wav"
            audio_file.write_bytes(b"RIFFdemo-wav-bytes")
            created_files.append(audio_file)
            return (str(audio_file), "Voice design generation completed successfully!")

    class FakeClient:
        def __init__(self, src, **kwargs):
            self.src = src
            self.download_files = kwargs.get("download_files")

        def submit(self, **kwargs):
            nonlocal call_count
            call_count += 1
            assert kwargs["api_name"] == "/generate_voice_design"
            assert kwargs["language"] == "English"
            assert "English-speaking teacher" in kwargs["voice_description"]
            return FakeJob(self.download_files)

    monkeypatch.setattr(tts_service, "Client", FakeClient)

    res = client.post("/api/voice/speak", json={"text": "Carry-out is 1 when both A and B are 1."})
    assert res.status_code == 200
    assert res.content == b"RIFFdemo-wav-bytes"
    assert res.headers["content-type"] == "audio/wav"
    assert res.headers["x-lumen-tts-provider"] == "qwen3"
    assert res.headers["cache-control"] == "no-store"
    assert call_count == 1
    assert created_files and not created_files[0].exists()

    # Second identical request hits bounded in-memory cache without another Space call
    res2 = client.post("/api/voice/speak", json={"text": "Carry-out is 1 when both A and B are 1."})
    assert res2.status_code == 200
    assert res2.content == b"RIFFdemo-wav-bytes"
    assert call_count == 1


def test_tts_timeout_and_zerogpu_failure(monkeypatch):
    monkeypatch.setenv("TTS_ENABLED", "true")

    class TimeoutJob:
        def result(self, timeout=None):
            raise FuturesTimeoutError("Queue timed out")

    class TimeoutClient:
        def __init__(self, src, **kwargs):
            pass

        def submit(self, **kwargs):
            return TimeoutJob()

    monkeypatch.setattr(tts_service, "Client", TimeoutClient)
    res_timeout = client.post("/api/voice/speak", json={"text": "Test timeout"})
    assert res_timeout.status_code == 504

    class QuotaClient:
        def __init__(self, src, **kwargs):
            raise RuntimeError("ZeroGPU quota exceeded")

    monkeypatch.setattr(tts_service, "Client", QuotaClient)
    res_quota = client.post("/api/voice/speak", json={"text": "Test quota"})
    assert res_quota.status_code == 503
    assert "ZeroGPU" in res_quota.json()["detail"]


def test_tts_auth_and_rate_limit(monkeypatch):
    monkeypatch.setenv("TTS_ENABLED", "true")
    monkeypatch.setenv("LUMEN_TTS_REQUIRE_AUTH", "true")

    unauth = client.post("/api/voice/speak", json={"text": "Requires auth"})
    assert unauth.status_code == 401

    bad_token = client.post(
        "/api/voice/speak",
        headers={"Authorization": "Bearer invalid.jwt.token"},
        json={"text": "Invalid token"},
    )
    assert bad_token.status_code == 401

    class FailClient:
        def __init__(self, src, **kwargs):
            raise RuntimeError("Space unavailable")

    monkeypatch.setattr(tts_service, "Client", FailClient)
    monkeypatch.setenv("LUMEN_TTS_REQUIRE_AUTH", "false")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_MAX_REQUESTS", "1")
    first = client.post("/api/voice/speak", json={"text": "First request"})
    assert first.status_code == 503
    second = client.post("/api/voice/speak", json={"text": "Second request"})
    assert second.status_code == 429
    assert "retry-after" in second.headers
