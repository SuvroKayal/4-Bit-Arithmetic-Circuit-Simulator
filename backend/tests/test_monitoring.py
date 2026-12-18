import json
import sys
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core import monitoring  # noqa: E402
from app.main import create_app  # noqa: E402


def test_monitoring_disabled_by_default_does_not_send_events(monkeypatch):
    monkeypatch.delenv("LUMEN_SENTRY_DSN", raising=False)
    called = {"count": 0}
    monkeypatch.setattr(monitoring, "send_sentry_event", lambda *_a, **_kw: called.__setitem__("count", 1) or True)

    assert monitoring.capture_backend_exception(RuntimeError("boom")) is False
    assert called["count"] == 0


def test_monitoring_captures_unhandled_500_with_scrubbing_and_env(monkeypatch):
    monkeypatch.setenv("LUMEN_SENTRY_DSN", "https://pubkey@sentry.example.invalid/42")
    monkeypatch.setenv("LUMEN_ENV", "production")
    monkeypatch.setenv("LUMEN_SENTRY_ENABLED", "true")

    sent = {}

    class OkResp:
        status_code = 200

    def fake_post(_self, url, **kwargs):
        sent["url"] = url
        sent["headers"] = kwargs.get("headers", {})
        sent["content"] = kwargs.get("content", "")
        return OkResp()

    monkeypatch.setattr(monitoring.httpx.Client, "post", fake_post)

    app = create_app()

    @app.get("/api/test-crash")
    def crash_route():
        raise RuntimeError("Crash with Bearer secret-jwt-xyz and AIzaSecretKey12345")

    client = TestClient(app, raise_server_exceptions=False)
    res = client.get(
        "/api/test-crash",
        headers={
            "Authorization": "Bearer secret-jwt-xyz",
            "x-goog-api-key": "AIzaSecretKey12345",
        },
    )
    assert res.status_code == 500
    assert sent["url"] == "https://sentry.example.invalid/api/42/envelope/"
    assert "secret-jwt-xyz" not in sent["content"]
    assert "AIzaSecretKey12345" not in sent["content"]

    event_payload = json.loads(sent["content"].splitlines()[2])
    assert event_payload["environment"] == "production"
    assert event_payload["request"]["headers"]["authorization"] == "[REDACTED]"
    assert event_payload["request"]["headers"]["x-goog-api-key"] == "[REDACTED]"


def test_expected_validation_errors_are_not_sent_to_monitoring(monkeypatch):
    monkeypatch.setenv("LUMEN_SENTRY_DSN", "https://pubkey@sentry.example.invalid/42")
    called = {"count": 0}
    monkeypatch.setattr(monitoring, "capture_backend_exception", lambda *_a, **_kw: called.__setitem__("count", 1) or True)

    client = TestClient(create_app())
    assert client.get("/api/circuits/does-not-exist").status_code == 404
    assert client.post("/api/feedback", json={"category": "   ", "subject": "a", "message": "b"}).status_code == 422
    assert called["count"] == 0


def test_monitoring_transport_failure_never_breaks_app(monkeypatch):
    monkeypatch.setenv("LUMEN_SENTRY_DSN", "https://pubkey@sentry.example.invalid/42")
    monkeypatch.setenv("LUMEN_ENV", "development")

    def broken_post(*_a, **_kw):
        raise ConnectionError("Sentry unreachable")

    monkeypatch.setattr(monitoring.httpx.Client, "post", broken_post)
    assert monitoring.capture_backend_exception(RuntimeError("App error")) is False
