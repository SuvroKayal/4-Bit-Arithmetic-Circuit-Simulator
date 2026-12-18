import hashlib
import ipaddress
import math
import sqlite3
import threading
import time
from collections import deque
from dataclasses import dataclass
from typing import Protocol

from fastapi import HTTPException, Request

from app.core.auth import extract_verified_student_id
from app.core.config import RateLimitSettings, get_rate_limit_settings


@dataclass(frozen=True)
class RateLimitResult:
    allowed: bool
    remaining: int
    retry_after: int


class RateLimitBackend(Protocol):
    def check_and_record(self, key: str, max_requests: int, window_seconds: int, now: float) -> RateLimitResult:
        ...


class MemoryRateLimitBackend:
    """Thread-safe in-memory sliding-window rate limiter for local development."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[str, deque[float]] = {}

    def clear(self) -> None:
        with self._lock:
            self._buckets.clear()

    def check_and_record(
        self,
        key: str,
        max_requests: int,
        window_seconds: int,
        now: float | None = None,
    ) -> RateLimitResult:
        ts = time.time() if now is None else now
        cutoff = ts - window_seconds
        with self._lock:
            bucket = self._buckets.setdefault(key, deque())
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= max_requests:
                retry_after = max(1, math.ceil(bucket[0] + window_seconds - ts))
                return RateLimitResult(allowed=False, remaining=0, retry_after=retry_after)
            bucket.append(ts)
            return RateLimitResult(
                allowed=True,
                remaining=max(0, max_requests - len(bucket)),
                retry_after=0,
            )


_SQLITE_INIT_LOCK = threading.Lock()


class SQLiteRateLimitBackend:
    """Persistent file-backed sliding-window rate limiter using stdlib sqlite3 (WAL mode)."""

    def __init__(self, db_path: str) -> None:
        self.db_path = db_path
        self._initialized = False

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=5.0, isolation_level=None)
        conn.execute("PRAGMA busy_timeout=5000;")
        if not self._initialized:
            with _SQLITE_INIT_LOCK:
                if not self._initialized:
                    conn.execute("PRAGMA journal_mode=WAL;")
                    conn.execute("PRAGMA synchronous=NORMAL;")
                    conn.execute(
                        """
                        CREATE TABLE IF NOT EXISTS rate_limit_events (
                            key TEXT NOT NULL,
                            ts REAL NOT NULL
                        )
                        """
                    )
                    conn.execute(
                        "CREATE INDEX IF NOT EXISTS ix_rate_limit_key_ts ON rate_limit_events (key, ts)"
                    )
                    self._initialized = True
        return conn

    def check_and_record(
        self,
        key: str,
        max_requests: int,
        window_seconds: int,
        now: float | None = None,
    ) -> RateLimitResult:
        ts = time.time() if now is None else now
        cutoff = ts - window_seconds
        conn = self._connect()
        try:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute("DELETE FROM rate_limit_events WHERE key = ? AND ts <= ?", (key, cutoff))
            rows = conn.execute(
                "SELECT ts FROM rate_limit_events WHERE key = ? ORDER BY ts ASC",
                (key,),
            ).fetchall()
            if len(rows) >= max_requests:
                oldest = float(rows[0][0])
                retry_after = max(1, math.ceil(oldest + window_seconds - ts))
                conn.execute("COMMIT")
                return RateLimitResult(allowed=False, remaining=0, retry_after=retry_after)
            conn.execute("INSERT INTO rate_limit_events (key, ts) VALUES (?, ?)", (key, ts))
            conn.execute("COMMIT")
            return RateLimitResult(
                allowed=True,
                remaining=max(0, max_requests - (len(rows) + 1)),
                retry_after=0,
            )
        except Exception:
            try:
                conn.execute("ROLLBACK")
            except Exception:
                pass
            raise
        finally:
            conn.close()


def _is_trusted_proxy(ip_str: str, trusted_proxies: tuple[str, ...]) -> bool:
    if not ip_str or not trusted_proxies:
        return False
    try:
        addr = ipaddress.ip_address(ip_str)
    except ValueError:
        return False
    for entry in trusted_proxies:
        try:
            if "/" in entry:
                if addr in ipaddress.ip_network(entry, strict=False):
                    return True
            elif addr == ipaddress.ip_address(entry):
                return True
        except ValueError:
            continue
    return False


def resolve_client_ip(request: Request, trusted_proxies: tuple[str, ...]) -> str:
    direct_ip = request.client.host if request.client and request.client.host else "unknown"
    if not _is_trusted_proxy(direct_ip, trusted_proxies):
        return direct_ip

    xff = request.headers.get("x-forwarded-for", "")
    if xff:
        candidates = [part.strip() for part in xff.split(",") if part.strip()]
        for candidate in reversed(candidates):
            try:
                ipaddress.ip_address(candidate)
            except ValueError:
                return direct_ip
            if not _is_trusted_proxy(candidate, trusted_proxies):
                return candidate

    x_real_ip = request.headers.get("x-real-ip", "").strip()
    if x_real_ip:
        try:
            ipaddress.ip_address(x_real_ip)
            return x_real_ip
        except ValueError:
            return direct_ip

    return direct_ip


def resolve_rate_limit_key(request: Request, settings: RateLimitSettings) -> str:
    student_id = extract_verified_student_id(request)
    if student_id:
        digest = hashlib.sha256(student_id.encode("utf-8")).hexdigest()[:16]
        return f"user:{digest}"
    client_ip = resolve_client_ip(request, settings.trusted_proxies)
    return f"ip:{client_ip}"


_DEFAULT_MEMORY_BACKEND = MemoryRateLimitBackend()


def get_rate_limit_backend(settings: RateLimitSettings) -> RateLimitBackend:
    if settings.storage == "sqlite":
        return SQLiteRateLimitBackend(settings.db_path)
    return _DEFAULT_MEMORY_BACKEND


def reset_memory_rate_limiter() -> None:
    _DEFAULT_MEMORY_BACKEND.clear()


def enforce_instructor_rate_limit(request: Request) -> None:
    settings = get_rate_limit_settings()
    if not settings.enabled:
        return

    key = resolve_rate_limit_key(request, settings)
    backend = get_rate_limit_backend(settings)
    try:
        result = backend.check_and_record(
            key=key,
            max_requests=settings.max_requests,
            window_seconds=settings.window_seconds,
        )
    except Exception as exc:
        if settings.fail_closed:
            raise HTTPException(
                status_code=503,
                detail="Rate limiter storage unavailable. Please retry shortly.",
                headers={"Retry-After": str(settings.window_seconds)},
            ) from exc
        return

    if not result.allowed:
        raise HTTPException(
            status_code=429,
            detail="Rate limit exceeded. Please wait before requesting another explanation.",
            headers={"Retry-After": str(result.retry_after)},
        )
