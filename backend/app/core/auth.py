import base64
import hashlib
import hmac
import json
import threading
import time
from dataclasses import dataclass
from typing import Any

import httpx
from fastapi import HTTPException, Request

from app.core.config import AuthSettings, get_auth_settings, get_cors_origins

# P-256 curve parameters (FIPS 186-4 / SEC1) for ES256 verification
_P256_P = 0xFFFFFFFF00000001000000000000000000000000FFFFFFFFFFFFFFFFFFFFFFFF
_P256_A = -3
_P256_B = 0x5AC635D8AA3A93E7B3EBBD55769886BC651D06B0CC53B0F63BCE3C3E27D2604B
_P256_N = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551
_P256_GX = 0x6B17D1F2E12C4247F8BCE6E563A440F277037D812DEB33A0F4A13945D898C296
_P256_GY = 0x4FE342E2FE1A7F9B8EE7EB4A7C0F9E162BCE33576B315ECECBB6406837BF51F5

# ASN.1 DER DigestInfo prefix for SHA-256 (RFC 8017)
_SHA256_DER_PREFIX = bytes.fromhex("3031300d060960864801650304020105000420")


@dataclass(frozen=True)
class AuthenticatedStudent:
    student_id: str
    token_hash: str
    expires_at: float | None = None


_REVOKED_LOCK = threading.Lock()
_REVOKED_TOKENS: dict[str, float] = {}

_JWKS_LOCK = threading.Lock()
_JWKS_CACHE: dict[str, tuple[float, list[dict[str, Any]]]] = {}
_JWKS_TTL_SECONDS = 300.0


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def _point_add(p1: tuple[int, int] | None, p2: tuple[int, int] | None) -> tuple[int, int] | None:
    if p1 is None:
        return p2
    if p2 is None:
        return p1
    x1, y1 = p1
    x2, y2 = p2
    if x1 == x2:
        if (y1 + y2) % _P256_P == 0:
            return None
        lam = ((3 * x1 * x1 + _P256_A) * pow(2 * y1, -1, _P256_P)) % _P256_P
    else:
        lam = ((y2 - y1) * pow(x2 - x1, -1, _P256_P)) % _P256_P
    x3 = (lam * lam - x1 - x2) % _P256_P
    y3 = (lam * (x1 - x3) - y1) % _P256_P
    return (x3, y3)


def _point_mul(k: int, point: tuple[int, int]) -> tuple[int, int] | None:
    result: tuple[int, int] | None = None
    addend: tuple[int, int] | None = point
    while k:
        if k & 1:
            result = _point_add(result, addend)
        addend = _point_add(addend, addend)
        k >>= 1
    return result


def _verify_es256(signing_input: bytes, sig_bytes: bytes, jwk: dict[str, Any]) -> bool:
    if jwk.get("kty") != "EC" or jwk.get("crv") != "P-256":
        return False
    if len(sig_bytes) != 64:
        return False
    r = int.from_bytes(sig_bytes[:32], "big")
    s = int.from_bytes(sig_bytes[32:], "big")
    if not (1 <= r < _P256_N and 1 <= s < _P256_N):
        return False

    x = int.from_bytes(_b64url_decode(jwk["x"]), "big")
    y = int.from_bytes(_b64url_decode(jwk["y"]), "big")
    if (y * y - (x * x * x + _P256_A * x + _P256_B)) % _P256_P != 0:
        return False

    z = int.from_bytes(hashlib.sha256(signing_input).digest(), "big")
    w = pow(s, -1, _P256_N)
    u1 = (z * w) % _P256_N
    u2 = (r * w) % _P256_N
    pt = _point_add(_point_mul(u1, (_P256_GX, _P256_GY)), _point_mul(u2, (x, y)))
    if pt is None:
        return False
    return (pt[0] % _P256_N) == r


def _verify_rs256(signing_input: bytes, sig_bytes: bytes, jwk: dict[str, Any]) -> bool:
    if jwk.get("kty") != "RSA":
        return False
    n_bytes = _b64url_decode(jwk["n"])
    e_bytes = _b64url_decode(jwk["e"])
    n = int.from_bytes(n_bytes, "big")
    e = int.from_bytes(e_bytes, "big")
    k = len(n_bytes)
    if len(sig_bytes) != k or k < 64:
        return False

    m = pow(int.from_bytes(sig_bytes, "big"), e, n)
    em = m.to_bytes(k, "big")
    digest_info = _SHA256_DER_PREFIX + hashlib.sha256(signing_input).digest()
    ps_len = k - len(digest_info) - 3
    if ps_len < 8:
        return False
    expected = b"\x00\x01" + (b"\xff" * ps_len) + b"\x00" + digest_info
    return hmac.compare_digest(em, expected)


def _fetch_jwks(jwks_url: str) -> list[dict[str, Any]]:
    now = time.time()
    with _JWKS_LOCK:
        cached = _JWKS_CACHE.get(jwks_url)
        if cached and now - cached[0] < _JWKS_TTL_SECONDS:
            return cached[1]

    with httpx.Client(timeout=5.0) as client:
        resp = client.get(jwks_url)
        resp.raise_for_status()
        keys = resp.json().get("keys", [])
        if not isinstance(keys, list):
            return []

    with _JWKS_LOCK:
        _JWKS_CACHE[jwks_url] = (now, keys)
    return keys


def revoke_token(token: str, expires_at: float | None = None) -> None:
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    exp = expires_at if expires_at is not None else time.time() + 3600.0
    now = time.time()
    with _REVOKED_LOCK:
        # Prune expired revocations
        expired = [k for k, v in _REVOKED_TOKENS.items() if v < now]
        for k in expired:
            del _REVOKED_TOKENS[k]
        _REVOKED_TOKENS[token_hash] = exp


def is_token_revoked(token: str) -> bool:
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    with _REVOKED_LOCK:
        exp = _REVOKED_TOKENS.get(token_hash)
        if exp is None:
            return False
        if exp < time.time():
            del _REVOKED_TOKENS[token_hash]
            return False
        return True


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def create_session_token(
    *,
    user_id: str,
    email: str = "",
    display_name: str = "",
    settings: AuthSettings | None = None,
) -> str:
    cfg = settings or get_auth_settings()
    if not cfg.session_secret:
        raise ValueError("LUMEN_AUTH_SECRET is required to sign session tokens.")
    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": user_id,
        "email": email,
        "name": display_name,
        "iss": "lumen-api",
        "aud": "lumen-student",
        "iat": now,
        "exp": now + cfg.session_ttl_seconds,
    }
    signing_input = (
        f"{_b64url_encode(json.dumps(header, separators=(',', ':')).encode('utf-8'))}."
        f"{_b64url_encode(json.dumps(payload, separators=(',', ':')).encode('utf-8'))}"
    ).encode("ascii")
    sig = hmac.new(cfg.session_secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{signing_input.decode('ascii')}.{_b64url_encode(sig)}"


def verify_google_id_token(id_token: str, settings: AuthSettings | None = None) -> dict[str, Any] | None:
    cfg = settings or get_auth_settings()
    if not cfg.google_client_id or not id_token:
        return None
    parts = id_token.split(".")
    if len(parts) != 3:
        return None
    header_b64, payload_b64, sig_b64 = parts
    try:
        header = json.loads(_b64url_decode(header_b64))
        if not isinstance(header, dict) or str(header.get("alg", "")).upper() != "RS256":
            return None
        signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
        sig_bytes = _b64url_decode(sig_b64)
        keys = _fetch_jwks(cfg.google_jwks_url)
        kid = header.get("kid")
        candidates = [k for k in keys if not kid or k.get("kid") == kid]
        if not any(_verify_rs256(signing_input, sig_bytes, jwk) for jwk in candidates):
            return None

        claims = json.loads(_b64url_decode(payload_b64))
        if not isinstance(claims, dict):
            return None
        now = time.time()
        exp = claims.get("exp")
        if exp is None or float(exp) < now:
            return None
        if claims.get("iss") not in cfg.google_issuers:
            return None
        if claims.get("aud") != cfg.google_client_id:
            return None
        if claims.get("email_verified") is not True:
            return None
        sub = str(claims.get("sub") or "").strip()
        email = str(claims.get("email") or "").strip()
        if not sub or not email:
            return None
        return {
            "google_sub": sub,
            "email": email,
            "display_name": str(claims.get("name") or email.split("@")[0]).strip(),
            "picture": str(claims.get("picture") or "").strip() or None,
        }
    except Exception:
        return None


def verify_jwt_token(token: str, settings: AuthSettings | None = None) -> AuthenticatedStudent | None:
    cfg = settings or get_auth_settings()
    if is_token_revoked(token):
        return None

    parts = token.split(".")
    if len(parts) != 3:
        return None

    header_b64, payload_b64, sig_b64 = parts
    try:
        header = json.loads(_b64url_decode(header_b64))
        if not isinstance(header, dict):
            return None
        alg = str(header.get("alg", "")).upper()
        if alg == "NONE" or alg not in cfg.permitted_algorithms:
            return None

        signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
        sig_bytes = _b64url_decode(sig_b64)
        claims = json.loads(_b64url_decode(payload_b64))
        if not isinstance(claims, dict):
            return None

        is_lumen_session = claims.get("iss") == "lumen-api" and claims.get("aud") == "lumen-student"
        verified = False
        if alg == "HS256":
            secret = cfg.session_secret if is_lumen_session else cfg.jwt_secret
            if not secret:
                return None
            expected_sig = hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
            verified = hmac.compare_digest(expected_sig, sig_bytes)
        elif alg in ("ES256", "RS256"):
            if not cfg.jwks_url:
                return None
            keys = _fetch_jwks(cfg.jwks_url)
            kid = header.get("kid")
            candidates = [k for k in keys if not kid or k.get("kid") == kid]
            for jwk in candidates:
                if alg == "ES256" and _verify_es256(signing_input, sig_bytes, jwk):
                    verified = True
                    break
                if alg == "RS256" and _verify_rs256(signing_input, sig_bytes, jwk):
                    verified = True
                    break

        if not verified:
            return None

        now = time.time()
        exp = claims.get("exp")
        if exp is None or float(exp) < now:
            return None
        nbf = claims.get("nbf")
        if nbf is not None and float(nbf) > now:
            return None

        if not is_lumen_session:
            if cfg.jwt_issuer and claims.get("iss") != cfg.jwt_issuer:
                return None

            if cfg.jwt_audience and "aud" in claims:
                aud = claims["aud"]
                if isinstance(aud, list):
                    if cfg.jwt_audience not in aud:
                        return None
                elif aud != cfg.jwt_audience:
                    return None

        sub = claims.get("sub")
        if not isinstance(sub, str) or not sub.strip():
            return None

        return AuthenticatedStudent(
            student_id=sub.strip(),
            token_hash=hashlib.sha256(token.encode("utf-8")).hexdigest()[:16],
            expires_at=float(exp),
        )
    except Exception:
        return None


def extract_bearer_token(request: Request) -> str | None:
    auth_header = request.headers.get("authorization", "")
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
        if token:
            return token
    cfg = get_auth_settings()
    cookie_token = request.cookies.get(cfg.cookie_name, "").strip()
    return cookie_token or None


def _check_cookie_csrf(request: Request) -> None:
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return
    auth_header = request.headers.get("authorization", "").strip()
    if auth_header:
        return
    origin = request.headers.get("origin", "").strip().rstrip("/")
    if origin and origin not in get_cors_origins():
        raise HTTPException(status_code=403, detail="CSRF origin check failed.")


def extract_verified_student_id(request: Request) -> str | None:
    token = extract_bearer_token(request)
    if not token:
        return None
    student = verify_jwt_token(token)
    return student.student_id if student else None


def require_current_student(request: Request) -> AuthenticatedStudent:
    _check_cookie_csrf(request)
    token = extract_bearer_token(request)
    if not token:
        raise HTTPException(status_code=401, detail="Authentication required.")
    student = verify_jwt_token(token)
    if not student:
        raise HTTPException(status_code=401, detail="Invalid or expired session token.")
    return student
