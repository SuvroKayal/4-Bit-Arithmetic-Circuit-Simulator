import base64
import hashlib
import json
import sys
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core import auth as core_auth  # noqa: E402
from app.core import database as core_db  # noqa: E402
from app.main import app  # noqa: E402

client = TestClient(app)


def _b64url_uint(val: int) -> str:
    raw = val.to_bytes((val.bit_length() + 7) // 8, "big")
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _make_rsa_keypair():
    from tests.test_auth_and_learning import _next_prime

    p = _next_prime((1 << 255) + 12345)
    q = _next_prime((1 << 255) + 67890)
    n = p * q
    e = 65537
    d = pow(e, -1, (p - 1) * (q - 1))
    k = (n.bit_length() + 7) // 8
    jwk = {"kty": "RSA", "kid": "google-key-1", "n": _b64url_uint(n), "e": _b64url_uint(e)}

    def sign_rs256(data: bytes) -> bytes:
        digest_info = bytes.fromhex("3031300d060960864801650304020105000420") + hashlib.sha256(data).digest()
        ps_len = k - len(digest_info) - 3
        em = b"\x00\x01" + (b"\xff" * ps_len) + b"\x00" + digest_info
        return pow(int.from_bytes(em, "big"), d, n).to_bytes(k, "big")

    return jwk, sign_rs256


class _FakeCursor:
    def __init__(self, docs):
        self._docs = list(docs)

    def sort(self, field, direction):
        reverse = direction < 0
        self._docs.sort(key=lambda d: str(d.get(field, "")), reverse=reverse)
        return self

    def skip(self, n):
        self._docs = self._docs[n:]
        return self

    def limit(self, n):
        self._docs = self._docs[:n]
        return self

    async def to_list(self, length=100):
        return self._docs[:length]


class _FakeCollection:
    def __init__(self):
        self.docs: list[dict] = []
        self.indexes: list = []

    async def create_index(self, keys, **kwargs):
        self.indexes.append((keys, kwargs))

    async def find_one(self, query):
        for doc in self.docs:
            if all(doc.get(k) == v for k, v in query.items()):
                return dict(doc)
        return None

    async def insert_one(self, doc):
        self.docs.append(dict(doc))

    async def update_one(self, query, update, upsert=False):
        target = None
        for doc in self.docs:
            if all(doc.get(k) == v for k, v in query.items()):
                target = doc
                break
        if target is None and upsert:
            target = dict(query)
            if "$setOnInsert" in update:
                target.update(update["$setOnInsert"])
            self.docs.append(target)
        if target is not None:
            if "$set" in update:
                target.update(update["$set"])
            if "$inc" in update:
                for k, v in update["$inc"].items():
                    target[k] = target.get(k, 0) + v

    def find(self, query):
        matched = [dict(d) for d in self.docs if all(d.get(k) == v for k, v in query.items())]
        return _FakeCursor(matched)

    async def delete_one(self, query):
        for i, doc in enumerate(self.docs):
            if all(doc.get(k) == v for k, v in query.items()):
                self.docs.pop(i)
                return type("DeleteRes", (), {"deleted_count": 1})()
        return type("DeleteRes", (), {"deleted_count": 0})()


class _FakeDB:
    def __init__(self):
        self.collections: dict[str, _FakeCollection] = {}

    def __getitem__(self, name):
        return self.collections.setdefault(name, _FakeCollection())


@pytest.mark.anyio
async def test_ensure_indexes_creates_all_expected_collection_indexes():
    fake_db = _FakeDB()
    await core_db.ensure_indexes(fake_db)
    for col_name in [
        "users",
        "learning_sessions",
        "attempts",
        "circuit_runs",
        "saved_circuits",
        "mistakes",
        "misconceptions",
        "concept_mastery",
        "lesson_progress",
        "recommendations",
    ]:
        assert col_name in fake_db.collections
        assert len(fake_db.collections[col_name].indexes) >= 1


def test_google_auth_session_profile_and_logout(monkeypatch):
    fake_db = _FakeDB()

    async def fake_get_db():
        return fake_db

    monkeypatch.setattr(core_db.db_manager, "get_db", fake_get_db)
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "test-google-client-id.apps.googleusercontent.com")
    monkeypatch.setenv("LUMEN_AUTH_SECRET", "test-lumen-session-secret-123456")
    monkeypatch.setenv("LUMEN_GOOGLE_JWKS_URL", "https://accounts.google.com/.well-known/jwks.json")

    jwk, sign_rs256 = _make_rsa_keypair()
    monkeypatch.setattr(core_auth, "_fetch_jwks", lambda _url: [jwk])

    def build_google_id_token(claims_override=None):
        now = int(time.time())
        header = {"alg": "RS256", "kid": jwk["kid"], "typ": "JWT"}
        claims = {
            "iss": "https://accounts.google.com",
            "aud": "test-google-client-id.apps.googleusercontent.com",
            "sub": "google-sub-101",
            "email": "student@example.edu",
            "email_verified": True,
            "name": "Ada Student",
            "picture": "https://example.invalid/avatar.png",
            "iat": now,
            "exp": now + 3600,
        }
        if claims_override:
            claims.update(claims_override)
        signing_input = (
            f"{_b64url(json.dumps(header).encode())}.{_b64url(json.dumps(claims).encode())}"
        ).encode("ascii")
        sig = sign_rs256(signing_input)
        return f"{signing_input.decode('ascii')}.{_b64url(sig)}"

    # Reject expired, wrong audience, unverified email
    assert client.post("/api/auth/google", json={"idToken": build_google_id_token({"exp": int(time.time()) - 10})}).status_code == 401
    assert client.post("/api/auth/google", json={"idToken": build_google_id_token({"aud": "wrong-aud"})}).status_code == 401
    assert client.post("/api/auth/google", json={"idToken": build_google_id_token({"email_verified": False})}).status_code == 401

    # Valid Google ID token sets HttpOnly cookie and creates user profile
    res = client.post("/api/auth/google", json={"idToken": build_google_id_token()})
    assert res.status_code == 200
    body = res.json()
    assert body["authenticated"] is True
    assert body["user"]["email"] == "student@example.edu"
    assert "lumen_session" in res.cookies

    me_res = client.get("/api/auth/me")
    assert me_res.status_code == 200
    assert me_res.json()["displayName"] == "Ada Student"

    patch_res = client.patch("/api/auth/me", json={"displayName": "Ada L."})
    assert patch_res.status_code == 200
    assert patch_res.json()["displayName"] == "Ada L."

    logout_res = client.post("/api/auth/logout")
    assert logout_res.status_code == 204
    assert client.get("/api/auth/me").status_code == 401


def test_mongo_learning_records_and_user_isolation(monkeypatch):
    fake_db = _FakeDB()

    async def fake_get_db():
        return fake_db

    monkeypatch.setattr(core_db.db_manager, "get_db", fake_get_db)
    monkeypatch.setenv("MONGODB_URI", "mongodb://localhost:27017")
    monkeypatch.setenv("LUMEN_AUTH_SECRET", "test-lumen-session-secret-123456")

    tok_a = core_auth.create_session_token(user_id="usr_alice", email="alice@example.edu", display_name="Alice")
    tok_b = core_auth.create_session_token(user_id="usr_bob", email="bob@example.edu", display_name="Bob")

    headers_a = {"Authorization": f"Bearer {tok_a}"}
    headers_b = {"Authorization": f"Bearer {tok_b}"}

    # Unauthenticated blocked
    assert client.get("/api/learning/history").status_code == 401

    # Alice saves a circuit, creates session, records attempt & run & mistake & progress
    ses = client.post("/api/learning/sessions", json={"activeCircuitId": "full-adder"}, headers=headers_a)
    assert ses.status_code == 201
    assert client.post(
        "/api/learning/attempts",
        json={"circuitId": "full-adder", "conceptKey": "fa-xor1", "isCorrect": False, "misconceptionCode": "xor-vs-or"},
        headers=headers_a,
    ).status_code == 201
    assert client.post(
        "/api/learning/runs",
        json={"circuitId": "full-adder", "inputs": {"a": 1, "b": 1, "cin": 0}, "outputs": {"sum": 0, "cout": 1}},
        headers=headers_a,
    ).status_code == 201
    assert client.post(
        "/api/learning/progress",
        json={"circuitId": "full-adder", "visited": True, "completedSteps": 2},
        headers=headers_a,
    ).status_code == 200
    saved = client.post(
        "/api/learning/saved-circuits",
        json={"name": "Alice Custom Adder", "nodes": [{"id": "n1", "type": "XOR"}], "wires": []},
        headers=headers_a,
    )
    assert saved.status_code == 201
    cid = saved.json()["saved_circuit_id"]

    # Bob cannot see or delete Alice's saved circuit or history
    assert client.get("/api/learning/saved-circuits", headers=headers_b).json()["count"] == 0
    assert client.delete(f"/api/learning/saved-circuits/{cid}", headers=headers_b).status_code == 404
    assert client.get("/api/learning/history", headers=headers_b).json()["attempts"] == []

    # Alice sees her records and can delete her saved circuit
    assert len(client.get("/api/learning/history", headers=headers_a).json()["attempts"]) == 1
    assert client.delete(f"/api/learning/saved-circuits/{cid}", headers=headers_a).status_code == 204


def test_mongo_database_failure_returns_503(monkeypatch):
    async def broken_get_db():
        raise core_db.DatabaseUnavailableError("MongoDB is down")

    monkeypatch.setattr(core_db.db_manager, "get_db", broken_get_db)
    monkeypatch.setenv("LUMEN_AUTH_SECRET", "test-lumen-session-secret-123456")
    tok = core_auth.create_session_token(user_id="usr_alice")
    res = client.get("/api/learning/history", headers={"Authorization": f"Bearer {tok}"})
    assert res.status_code == 503
