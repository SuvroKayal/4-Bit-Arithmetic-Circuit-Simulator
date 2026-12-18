import base64
import hashlib
import hmac
import json
import sys
import time
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core import auth as core_auth  # noqa: E402
from app.main import create_app  # noqa: E402
from app.services import learning_store  # noqa: E402


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip("=")


def _make_hs256_jwt(
    sub: str,
    secret: str,
    *,
    exp_offset: int = 3600,
    iss: str | None = None,
    aud: str | None = "authenticated",
) -> str:
    header = _b64(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode("utf-8"))
    claims: dict = {"sub": sub, "exp": int(time.time()) + exp_offset}
    if iss is not None:
        claims["iss"] = iss
    if aud is not None:
        claims["aud"] = aud
    payload = _b64(json.dumps(claims, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header}.{payload}".encode("ascii")
    sig = _b64(hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest())
    return f"{header}.{payload}.{sig}"


def test_auth_status_me_logout_and_token_validation(monkeypatch):
    secret = "test-jwt-secret-not-real"
    monkeypatch.setenv("SUPABASE_URL", "https://demo.supabase.co")
    monkeypatch.setenv("SUPABASE_JWT_SECRET", secret)
    monkeypatch.setenv("LUMEN_JWT_AUDIENCE", "authenticated")

    client = TestClient(create_app())

    status = client.get("/api/auth/status")
    assert status.status_code == 200
    assert status.json()["configured"] is True
    assert "ES256" in status.json()["permittedAlgorithms"]

    # Unauthenticated /me -> 401
    assert client.get("/api/auth/me").status_code == 401

    # Valid HS256 token -> 200
    valid_token = _make_hs256_jwt(
        "student-uuid-1",
        secret,
        iss="https://demo.supabase.co/auth/v1",
        aud="authenticated",
    )
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {valid_token}"})
    assert me.status_code == 200
    assert me.json() == {"studentId": "student-uuid-1", "authenticated": True}

    # Wrong audience -> 401
    wrong_aud = _make_hs256_jwt(
        "student-uuid-1",
        secret,
        iss="https://demo.supabase.co/auth/v1",
        aud="anon",
    )
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {wrong_aud}"}).status_code == 401

    # Expired -> 401
    expired = _make_hs256_jwt(
        "student-uuid-1",
        secret,
        exp_offset=-60,
        iss="https://demo.supabase.co/auth/v1",
    )
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired}"}).status_code == 401

    # Logout revokes token
    assert client.post("/api/auth/logout", headers={"Authorization": f"Bearer {valid_token}"}).status_code == 204
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {valid_token}"}).status_code == 401


def _is_probable_prime(n: int) -> bool:
    if n < 2:
        return False
    for p in (2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37):
        if n == p:
            return True
        if n % p == 0:
            return False
    d, s = n - 1, 0
    while d % 2 == 0:
        d //= 2
        s += 1
    for a in (2, 3, 5, 7, 11, 13):
        x = pow(a, d, n)
        if x in (1, n - 1):
            continue
        for _ in range(s - 1):
            x = (x * x) % n
            if x == n - 1:
                break
        else:
            return False
    return True


def _next_prime(start: int) -> int:
    cand = start | 1
    while not _is_probable_prime(cand):
        cand += 2
    return cand


def test_rs256_asymmetric_jwks_verification(monkeypatch):
    p = _next_prime((1 << 255) + 12345)
    q = _next_prime((1 << 255) + 67890)
    n = p * q
    e = 65537
    d = pow(e, -1, (p - 1) * (q - 1))
    k = (n.bit_length() + 7) // 8

    header_b64 = _b64(json.dumps({"alg": "RS256", "kid": "test-rsa-1"}, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64(
        json.dumps(
            {
                "sub": "student-rsa",
                "iss": "https://demo.supabase.co/auth/v1",
                "aud": "authenticated",
                "exp": int(time.time()) + 300,
            },
            separators=(",", ":"),
        ).encode("utf-8")
    )
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    digest_info = bytes.fromhex("3031300d060960864801650304020105000420") + hashlib.sha256(signing_input).digest()
    ps_len = k - len(digest_info) - 3
    em = b"\x00\x01" + (b"\xff" * ps_len) + b"\x00" + digest_info
    sig_int = pow(int.from_bytes(em, "big"), d, n)
    token = f"{header_b64}.{payload_b64}.{_b64(sig_int.to_bytes(k, 'big'))}"

    jwk = {
        "kty": "RSA",
        "kid": "test-rsa-1",
        "n": _b64(n.to_bytes(k, "big")),
        "e": _b64(e.to_bytes((e.bit_length() + 7) // 8, "big")),
    }
    monkeypatch.setenv("SUPABASE_URL", "https://demo.supabase.co")
    monkeypatch.delenv("SUPABASE_JWT_SECRET", raising=False)
    monkeypatch.setattr(core_auth, "_fetch_jwks", lambda _url: [jwk])

    client = TestClient(create_app())
    res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200
    assert res.json()["studentId"] == "student-rsa"


def test_learning_records_mastery_evidence_ownership_and_persistence(monkeypatch, tmp_path):
    secret = "test-jwt-secret-not-real"
    db_path = tmp_path / "learning.db"
    monkeypatch.setenv("SUPABASE_JWT_SECRET", secret)
    monkeypatch.setenv("LUMEN_LEARNING_STORAGE", "sqlite")
    monkeypatch.setenv("LUMEN_LEARNING_DB_PATH", str(db_path))
    monkeypatch.delenv("SUPABASE_URL", raising=False)

    token_a = _make_hs256_jwt("student-a", secret)
    token_b = _make_hs256_jwt("student-b", secret)

    app1 = TestClient(create_app())

    # Unauthenticated access rejected
    assert app1.get("/api/learning/profile").status_code == 401
    assert app1.get("/api/learning/adaptive-context").status_code == 401

    # Forged studentId in body rejected
    assert (
        app1.post(
            "/api/learning/sessions",
            headers={"Authorization": f"Bearer {token_a}"},
            json={"activeCircuitId": "full-adder", "studentId": "student-b"},
        ).status_code
        == 422
    )

    session = app1.post(
        "/api/learning/sessions",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"activeCircuitId": "full-adder"},
    )
    assert session.status_code == 201
    session_id = session.json()["id"]

    # Record 2 attempts on full-adder -> insufficient data (< 3), masteryScore must remain None
    for idx in range(2):
        res = app1.post(
            "/api/learning/events",
            headers={"Authorization": f"Bearer {token_a}"},
            json={
                "sessionId": session_id,
                "circuitId": "full-adder",
                "conceptKey": "full-adder-carry",
                "eventType": "question_attempt",
                "questionId": f"q-{idx}",
                "isCorrect": False,
                "hintUsed": True,
                "misconceptionCode": "carry_ignored",
            },
        )
        assert res.status_code == 201

    ctx_early = app1.get("/api/learning/adaptive-context", headers={"Authorization": f"Bearer {token_a}"}).json()
    assert len(ctx_early["insufficientDataConcepts"]) == 1
    assert ctx_early["insufficientDataConcepts"][0]["masteryScore"] is None
    assert ctx_early["weakConcepts"] == []
    # 2 occurrences of carry_ignored -> promoted from suspected to verified
    assert len(ctx_early["repeatedMistakes"]) == 1
    assert ctx_early["repeatedMistakes"][0]["misconceptionCode"] == "carry_ignored"

    # 3rd attempt establishes deterministic mastery score
    app1.post(
        "/api/learning/events",
        headers={"Authorization": f"Bearer {token_a}"},
        json={
            "sessionId": session_id,
            "circuitId": "full-adder",
            "conceptKey": "full-adder-carry",
            "eventType": "question_attempt",
            "questionId": "q-2",
            "isCorrect": True,
            "hintUsed": False,
        },
    )

    # Recreate app to verify persistence + Student B isolation
    app2 = TestClient(create_app())
    ctx_a = app2.get("/api/learning/adaptive-context", headers={"Authorization": f"Bearer {token_a}"}).json()
    assert len(ctx_a["weakConcepts"]) == 1
    assert ctx_a["weakConcepts"][0]["masteryScore"] is not None
    assert len(ctx_a["recommendations"]) >= 1

    ctx_b = app2.get("/api/learning/adaptive-context", headers={"Authorization": f"Bearer {token_b}"}).json()
    assert ctx_b["weakConcepts"] == []
    assert ctx_b["repeatedMistakes"] == []
    assert ctx_b["recentAttempts"] == []


def test_learning_database_failure_returns_503(monkeypatch):
    secret = "test-jwt-secret-not-real"
    monkeypatch.setenv("SUPABASE_JWT_SECRET", secret)
    monkeypatch.delenv("SUPABASE_URL", raising=False)

    class BrokenLearningStore:
        def get_student_profile(self, _student_id: str):
            raise learning_store.LearningStoreError("Internal /secret/learning.db failure")

    monkeypatch.setattr("app.api.routes.learning.get_learning_store", lambda: BrokenLearningStore())
    client = TestClient(create_app())
    token = _make_hs256_jwt("student-a", secret)
    res = client.get("/api/learning/profile", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 503
    assert "/secret/learning.db" not in res.text
