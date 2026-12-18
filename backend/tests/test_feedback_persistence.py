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
from app.services import feedback_store  # noqa: E402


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


def test_feedback_persists_across_app_recreation(monkeypatch, tmp_path):
    db_path = tmp_path / "feedback_persist.db"
    secret = "test-jwt-secret-not-real"
    monkeypatch.setenv("LUMEN_FEEDBACK_STORAGE", "sqlite")
    monkeypatch.setenv("LUMEN_FEEDBACK_DB_PATH", str(db_path))
    monkeypatch.setenv("SUPABASE_JWT_SECRET", secret)

    token = _make_hs256_jwt("student-1", secret)

    app1 = TestClient(create_app())
    res = app1.post(
        "/api/feedback",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "category": "Circuit Clarity",
            "subject": "Full Adder XOR2",
            "message": "Step 2 explanation helped clarify Sum.",
            "circuitId": "full-adder",
            "explanationId": "fa-xor2",
            "activityType": "lesson_step",
        },
    )
    assert res.status_code == 201
    created = res.json()
    assert created["persisted"] is True
    assert created["circuitId"] == "full-adder"
    assert created["createdAt"]

    # Recreate FastAPI app instance to simulate server restart
    app2 = TestClient(create_app())
    listed = app2.get("/api/feedback", headers={"Authorization": f"Bearer {token}"})
    assert listed.status_code == 200
    items = listed.json()
    assert len(items) == 1
    assert items[0]["id"] == created["id"]
    assert items[0]["circuitId"] == "full-adder"
    assert items[0]["explanationId"] == "fa-xor2"


def test_feedback_validation_and_duplicate_rejection(monkeypatch, tmp_path):
    monkeypatch.setenv("LUMEN_FEEDBACK_STORAGE", "sqlite")
    monkeypatch.setenv("LUMEN_FEEDBACK_DB_PATH", str(tmp_path / "feedback_dup.db"))
    app = TestClient(create_app())

    # Blank whitespace rejected
    assert (
        app.post("/api/feedback", json={"category": "   ", "subject": "Hi", "message": "Body"}).status_code
        == 422
    )
    # Unknown circuitId rejected
    assert (
        app.post(
            "/api/feedback",
            json={"category": "Bug", "subject": "Bad", "message": "Body", "circuitId": "unknown-circuit"},
        ).status_code
        == 422
    )
    # Frontend-supplied studentId rejected (extra="forbid")
    assert (
        app.post(
            "/api/feedback",
            json={"category": "Bug", "subject": "Hi", "message": "Body", "studentId": "forged"},
        ).status_code
        == 422
    )

    payload = {"category": "Bug", "subject": "Carry bit", "message": "Minor typo in step 1."}
    assert app.post("/api/feedback", json=payload).status_code == 201
    assert app.post("/api/feedback", json=payload).status_code == 409


def test_feedback_student_ownership_and_unauthenticated_get_rejected(monkeypatch, tmp_path):
    secret = "test-jwt-secret-not-real"
    monkeypatch.setenv("LUMEN_FEEDBACK_STORAGE", "sqlite")
    monkeypatch.setenv("LUMEN_FEEDBACK_DB_PATH", str(tmp_path / "feedback_owner.db"))
    monkeypatch.setenv("SUPABASE_JWT_SECRET", secret)
    app = TestClient(create_app())

    # Unauthenticated GET cannot inspect any feedback
    assert app.get("/api/feedback").status_code == 401

    token_a = _make_hs256_jwt("student-a", secret)
    token_b = _make_hs256_jwt("student-b", secret)

    app.post(
        "/api/feedback",
        headers={"Authorization": f"Bearer {token_a}"},
        json={"category": "Idea", "subject": "A subject", "message": "A message"},
    )
    app.post(
        "/api/feedback",
        headers={"Authorization": f"Bearer {token_b}"},
        json={"category": "Idea", "subject": "B subject", "message": "B message"},
    )
    # Anonymous submission
    app.post(
        "/api/feedback",
        json={"category": "Idea", "subject": "Anon subject", "message": "Anon message"},
    )

    a_items = app.get("/api/feedback", headers={"Authorization": f"Bearer {token_a}"}).json()
    b_items = app.get("/api/feedback", headers={"Authorization": f"Bearer {token_b}"}).json()

    assert [i["subject"] for i in a_items] == ["A subject"]
    assert [i["subject"] for i in b_items] == ["B subject"]


def test_feedback_database_failure_returns_503_without_leaking_details(monkeypatch):
    class BrokenStore:
        def create_feedback(self, **_kwargs):
            raise feedback_store.FeedbackStoreError("Internal sqlite path /secret/path.db error")

        def list_student_feedback(self, _student_id: str):
            raise feedback_store.FeedbackStoreError("Internal sqlite path /secret/path.db error")

    monkeypatch.setattr("app.api.routes.feedback.get_feedback_store", lambda: BrokenStore())
    app = TestClient(create_app())

    res = app.post(
        "/api/feedback",
        json={"category": "Bug", "subject": "Test", "message": "DB down test"},
    )
    assert res.status_code == 503
    assert "/secret/path.db" not in res.text
