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
from app.services import suggestion_store  # noqa: E402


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


def test_suggestion_submission_persistence_and_official_library_isolation(monkeypatch, tmp_path):
    secret = "test-jwt-secret-not-real"
    monkeypatch.setenv("SUPABASE_JWT_SECRET", secret)
    monkeypatch.setenv("LUMEN_SUGGESTION_DB_PATH", str(tmp_path / "suggestions.db"))
    monkeypatch.delenv("SUPABASE_URL", raising=False)

    token = _make_hs256_jwt("student-1", secret)
    app1 = TestClient(create_app())

    # Unauthenticated requests rejected
    assert (
        app1.post(
            "/api/suggestions",
            json={
                "title": "D Flip-Flop",
                "category": "Sequential Logic",
                "description": "Edge-triggered D flip-flop with preset and clear.",
                "learningPurpose": "Helps students understand clocked memory elements.",
            },
        ).status_code
        == 401
    )
    assert app1.get("/api/suggestions").status_code == 401

    res = app1.post(
        "/api/suggestions",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": "D Flip-Flop",
            "category": "Sequential Logic",
            "description": "Edge-triggered D flip-flop with preset and clear.",
            "learningPurpose": "Helps students understand clocked memory elements.",
            "configuration": {"inputs": ["D", "CLK"], "outputs": ["Q", "Qbar"]},
        },
    )
    assert res.status_code == 201
    created = res.json()
    assert created["status"] == "pending"
    assert created["createdAt"]

    # Official circuit library remains untouched (only 6 official circuits)
    official = app1.get("/api/circuits").json()
    assert len(official) == 6
    assert all(c["id"] != created["id"] for c in official)

    # Recreate app to verify persistence
    app2 = TestClient(create_app())
    listed = app2.get("/api/suggestions", headers={"Authorization": f"Bearer {token}"})
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    assert listed.json()[0]["title"] == "D Flip-Flop"


def test_suggestion_validation_duplicates_ownership_and_no_student_approval(monkeypatch, tmp_path):
    secret = "test-jwt-secret-not-real"
    monkeypatch.setenv("SUPABASE_JWT_SECRET", secret)
    monkeypatch.setenv("LUMEN_SUGGESTION_DB_PATH", str(tmp_path / "suggestions_sec.db"))
    monkeypatch.delenv("SUPABASE_URL", raising=False)

    token_a = _make_hs256_jwt("student-a", secret)
    token_b = _make_hs256_jwt("student-b", secret)
    client = TestClient(create_app())

    # Reject forged status or studentId
    assert (
        client.post(
            "/api/suggestions",
            headers={"Authorization": f"Bearer {token_a}"},
            json={
                "title": "JK Flip-Flop",
                "category": "Sequential",
                "description": "Master-slave JK flip-flop demonstration.",
                "learningPurpose": "Shows toggle and hold states clearly.",
                "status": "accepted",
            },
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/suggestions",
            headers={"Authorization": f"Bearer {token_a}"},
            json={
                "title": "JK Flip-Flop",
                "category": "Sequential",
                "description": "Master-slave JK flip-flop demonstration.",
                "learningPurpose": "Shows toggle and hold states clearly.",
                "studentId": "student-b",
            },
        ).status_code
        == 422
    )

    payload = {
        "title": "JK Flip-Flop",
        "category": "Sequential",
        "description": "Master-slave JK flip-flop demonstration.",
        "learningPurpose": "Shows toggle and hold states clearly.",
    }
    created = client.post("/api/suggestions", headers={"Authorization": f"Bearer {token_a}"}, json=payload)
    assert created.status_code == 201
    sug_id = created.json()["id"]

    # Duplicate rejected with 409
    assert client.post("/api/suggestions", headers={"Authorization": f"Bearer {token_a}"}, json=payload).status_code == 409

    # Student B cannot see Student A's suggestion
    assert client.get("/api/suggestions", headers={"Authorization": f"Bearer {token_b}"}).json() == []

    # Ordinary students have no approval endpoint (404/405)
    assert client.patch(f"/api/suggestions/{sug_id}", headers={"Authorization": f"Bearer {token_a}"}).status_code in (
        404,
        405,
    )


def test_suggestion_database_failure_returns_503(monkeypatch):
    secret = "test-jwt-secret-not-real"
    monkeypatch.setenv("SUPABASE_JWT_SECRET", secret)
    monkeypatch.delenv("SUPABASE_URL", raising=False)

    class BrokenStore:
        def create_suggestion(self, **_kwargs):
            raise suggestion_store.SuggestionStoreError("Internal /secret/sug.db error")

    monkeypatch.setattr("app.api.routes.suggestions.get_suggestion_store", lambda: BrokenStore())
    client = TestClient(create_app())
    token = _make_hs256_jwt("student-a", secret)

    res = client.post(
        "/api/suggestions",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "title": "SR Latch",
            "category": "Sequential",
            "description": "Cross-coupled NOR SR latch simulator.",
            "learningPurpose": "Introduces bistable feedback.",
        },
    )
    assert res.status_code == 503
    assert "/secret/sug.db" not in res.text
