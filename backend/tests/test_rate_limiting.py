import base64
import hashlib
import hmac
import json
import sys
import time
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.main import app  # noqa: E402
from app.services import rate_limiter  # noqa: E402

client = TestClient(app)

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


def _make_hs256_jwt(sub: str, secret: str, exp_offset: int = 3600) -> str:
    def b64(obj: dict) -> str:
        raw = json.dumps(obj, separators=(",", ":")).encode("utf-8")
        return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")

    header = b64({"alg": "HS256", "typ": "JWT"})
    payload = b64({"sub": sub, "exp": int(time.time()) + exp_offset})
    signing_input = f"{header}.{payload}".encode("ascii")
    sig = base64.urlsafe_b64encode(
        hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    ).decode("ascii").rstrip("=")
    return f"{header}.{payload}.{sig}"


def test_within_and_exceeding_limit_returns_429_and_retry_after(monkeypatch):
    rate_limiter.reset_memory_rate_limiter()
    monkeypatch.setenv("LUMEN_RATE_LIMIT_ENABLED", "true")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_MAX_REQUESTS", "2")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_WINDOW_SECONDS", "60")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_STORAGE", "memory")

    assert client.post("/api/instructor/explain", json=SAMPLE_PAYLOAD).status_code == 200
    assert client.post("/api/instructor/explain", json=SAMPLE_PAYLOAD).status_code == 200

    blocked = client.post("/api/instructor/explain", json=SAMPLE_PAYLOAD)
    assert blocked.status_code == 429
    assert "Retry-After" in blocked.headers
    assert int(blocked.headers["Retry-After"]) >= 1


def test_authenticated_users_have_independent_limits(monkeypatch):
    rate_limiter.reset_memory_rate_limiter()
    secret = "test-jwt-secret-not-real"
    monkeypatch.setenv("SUPABASE_JWT_SECRET", secret)
    monkeypatch.setenv("LUMEN_RATE_LIMIT_ENABLED", "true")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_MAX_REQUESTS", "1")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_WINDOW_SECONDS", "60")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_STORAGE", "memory")

    token_a = _make_hs256_jwt("student-a", secret)
    token_b = _make_hs256_jwt("student-b", secret)

    res_a1 = client.post(
        "/api/instructor/explain",
        json=SAMPLE_PAYLOAD,
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert res_a1.status_code == 200

    # Student A is now rate limited
    res_a2 = client.post(
        "/api/instructor/explain",
        json=SAMPLE_PAYLOAD,
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert res_a2.status_code == 429

    # Student B has an independent quota
    res_b1 = client.post(
        "/api/instructor/explain",
        json=SAMPLE_PAYLOAD,
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert res_b1.status_code == 200


def test_spoofed_forwarding_headers_are_ignored_without_trusted_proxy(monkeypatch):
    rate_limiter.reset_memory_rate_limiter()
    monkeypatch.setenv("LUMEN_RATE_LIMIT_ENABLED", "true")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_MAX_REQUESTS", "1")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_WINDOW_SECONDS", "60")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_STORAGE", "memory")
    monkeypatch.setenv("LUMEN_TRUSTED_PROXIES", "")

    # Even with different spoofed X-Forwarded-For and X-Student-Id headers, same client IP is limited
    res1 = client.post(
        "/api/instructor/explain",
        json=SAMPLE_PAYLOAD,
        headers={"X-Forwarded-For": "203.0.113.10", "X-Student-Id": "forged-1"},
    )
    assert res1.status_code == 200

    res2 = client.post(
        "/api/instructor/explain",
        json=SAMPLE_PAYLOAD,
        headers={"X-Forwarded-For": "203.0.113.99", "X-Student-Id": "forged-2"},
    )
    assert res2.status_code == 429


def test_trusted_proxy_extracts_real_client_ip_and_rejects_malformed_xff(monkeypatch):
    rate_limiter.reset_memory_rate_limiter()
    monkeypatch.setenv("LUMEN_RATE_LIMIT_ENABLED", "true")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_MAX_REQUESTS", "1")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_WINDOW_SECONDS", "60")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_STORAGE", "memory")
    # TestClient uses 'testclient' as host in some Starlette versions or 127.0.0.1; test resolve_client_ip directly too
    from types import SimpleNamespace

    fake_req = SimpleNamespace(
        client=SimpleNamespace(host="10.0.0.5"),
        headers={"x-forwarded-for": "198.51.100.42, 10.0.0.5"},
    )
    assert rate_limiter.resolve_client_ip(fake_req, ("10.0.0.0/8",)) == "198.51.100.42"

    malformed_req = SimpleNamespace(
        client=SimpleNamespace(host="10.0.0.5"),
        headers={"x-forwarded-for": "not-an-ip"},
    )
    assert rate_limiter.resolve_client_ip(malformed_req, ("10.0.0.0/8",)) == "10.0.0.5"


def test_window_reset_and_sqlite_persistence_across_instances(tmp_path):
    db_file = tmp_path / "ratelimit.db"
    backend1 = rate_limiter.SQLiteRateLimitBackend(str(db_file))
    backend2 = rate_limiter.SQLiteRateLimitBackend(str(db_file))

    t0 = 1000.0
    assert backend1.check_and_record("ip:1.2.3.4", max_requests=2, window_seconds=30, now=t0).allowed is True
    assert backend1.check_and_record("ip:1.2.3.4", max_requests=2, window_seconds=30, now=t0 + 1).allowed is True

    # Simulated second worker / restart sees persisted count and blocks
    blocked = backend2.check_and_record("ip:1.2.3.4", max_requests=2, window_seconds=30, now=t0 + 2)
    assert blocked.allowed is False
    assert blocked.retry_after >= 28

    # After window expires, requests are allowed again
    reset = backend2.check_and_record("ip:1.2.3.4", max_requests=2, window_seconds=30, now=t0 + 31)
    assert reset.allowed is True


def test_storage_failure_fails_closed_with_503(monkeypatch):
    class BrokenBackend:
        def check_and_record(self, **_kwargs):
            raise RuntimeError("Storage offline")

    monkeypatch.setenv("LUMEN_RATE_LIMIT_ENABLED", "true")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_FAIL_CLOSED", "true")
    monkeypatch.setattr(rate_limiter, "get_rate_limit_backend", lambda _s: BrokenBackend())

    res = client.post("/api/instructor/explain", json=SAMPLE_PAYLOAD)
    assert res.status_code == 503
    assert "Retry-After" in res.headers


def test_invalid_expired_wrong_alg_and_wrong_issuer_jwt_fall_back_to_ip(monkeypatch):
    rate_limiter.reset_memory_rate_limiter()
    secret = "test-jwt-secret-not-real"
    monkeypatch.setenv("SUPABASE_JWT_SECRET", secret)
    monkeypatch.setenv("SUPABASE_URL", "https://project.supabase.co")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_ENABLED", "true")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_MAX_REQUESTS", "1")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_WINDOW_SECONDS", "60")
    monkeypatch.setenv("LUMEN_RATE_LIMIT_STORAGE", "memory")

    def b64(obj: dict) -> str:
        raw = json.dumps(obj, separators=(",", ":")).encode("utf-8")
        return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")

    # 1. Valid token with matching issuer gets user-scoped quota
    h = b64({"alg": "HS256", "typ": "JWT"})
    p_valid = b64({"sub": "student-valid", "iss": "https://project.supabase.co/auth/v1", "exp": int(time.time()) + 300})
    sig_valid = base64.urlsafe_b64encode(
        hmac.new(secret.encode("utf-8"), f"{h}.{p_valid}".encode("ascii"), hashlib.sha256).digest()
    ).decode("ascii").rstrip("=")
    assert client.post(
        "/api/instructor/explain",
        json=SAMPLE_PAYLOAD,
        headers={"Authorization": f"Bearer {h}.{p_valid}.{sig_valid}"},
    ).status_code == 200

    # 2. Expired token -> rejected, falls back to IP (consumes the 1 IP slot)
    expired = _make_hs256_jwt("student-expired", secret, exp_offset=-60)
    assert client.post(
        "/api/instructor/explain",
        json=SAMPLE_PAYLOAD,
        headers={"Authorization": f"Bearer {expired}"},
    ).status_code == 200

    # 3. Wrong signature, alg=none, wrong issuer, malformed -> all fall back to same IP and hit 429
    bad_sig = _make_hs256_jwt("student-bad-sig", "wrong-secret")
    alg_none = f"{b64({'alg': 'none', 'typ': 'JWT'})}.{p_valid}."
    p_wrong_iss = b64({"sub": "student-wrong-iss", "iss": "https://evil.example.com", "exp": int(time.time()) + 300})
    sig_wrong_iss = base64.urlsafe_b64encode(
        hmac.new(secret.encode("utf-8"), f"{h}.{p_wrong_iss}".encode("ascii"), hashlib.sha256).digest()
    ).decode("ascii").rstrip("=")

    for bad_token in (bad_sig, alg_none, f"{h}.{p_wrong_iss}.{sig_wrong_iss}", "not-a-jwt"):
        res = client.post(
            "/api/instructor/explain",
            json=SAMPLE_PAYLOAD,
            headers={"Authorization": f"Bearer {bad_token}"},
        )
        assert res.status_code == 429


def test_sqlite_concurrent_access_never_exceeds_limit(tmp_path):
    from concurrent.futures import ThreadPoolExecutor

    db_file = tmp_path / "concurrent_ratelimit.db"

    def hit(_idx: int) -> bool:
        backend = rate_limiter.SQLiteRateLimitBackend(str(db_file))
        return backend.check_and_record("ip:10.0.0.1", max_requests=5, window_seconds=60, now=2000.0).allowed

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(hit, range(12)))

    assert results.count(True) == 5
    assert results.count(False) == 7
