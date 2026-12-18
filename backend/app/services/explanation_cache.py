import hashlib
import json
import sqlite3
import threading
import time
from collections import OrderedDict
from typing import Any, Protocol

from app.core.config import CacheSettings, get_cache_settings


def is_personalized_payload(payload: dict[str, Any]) -> bool:
    """Return True when explanation depends on student-specific or conversational context."""
    return bool(
        payload.get("studentId")
        or payload.get("studentContext")
        or payload.get("adaptiveContext")
        or payload.get("personalized")
        or payload.get("history")
        or payload.get("studentAnswer")
    )


def build_explanation_cache_key(
    payload: dict[str, Any],
    *,
    provider: str,
    model: str,
    prompt_version: str,
) -> str:
    canonical = {
        "promptVersion": prompt_version,
        "provider": provider,
        "model": model,
        "circuitId": payload.get("circuitId"),
        "level": payload.get("level", "standard"),
        "operation": payload.get("operation"),
        "inputs": payload.get("inputs"),
        "outputs": payload.get("outputs"),
        "question": payload.get("question") or None,
    }
    raw = json.dumps(canonical, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


class ExplanationCache(Protocol):
    def get(self, key: str, now: float | None = None) -> dict[str, str] | None:
        ...

    def set(
        self,
        key: str,
        value: dict[str, str],
        *,
        ttl_seconds: int,
        max_entries: int,
        now: float | None = None,
    ) -> None:
        ...


class MemoryExplanationCache:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._entries: OrderedDict[str, tuple[float, dict[str, str]]] = OrderedDict()

    def clear(self) -> None:
        with self._lock:
            self._entries.clear()

    def get(self, key: str, now: float | None = None) -> dict[str, str] | None:
        ts = time.time() if now is None else now
        with self._lock:
            item = self._entries.get(key)
            if not item:
                return None
            expires_at, val = item
            if expires_at <= ts:
                del self._entries[key]
                return None
            self._entries.move_to_end(key)
            return dict(val)

    def set(
        self,
        key: str,
        value: dict[str, str],
        *,
        ttl_seconds: int,
        max_entries: int,
        now: float | None = None,
    ) -> None:
        ts = time.time() if now is None else now
        expires_at = ts + ttl_seconds
        with self._lock:
            # Purge expired entries first
            expired = [k for k, (exp, _) in self._entries.items() if exp <= ts]
            for k in expired:
                del self._entries[k]
            self._entries[key] = (expires_at, dict(value))
            self._entries.move_to_end(key)
            while len(self._entries) > max_entries:
                self._entries.popitem(last=False)


_SQLITE_CACHE_INIT_LOCK = threading.Lock()


class SQLiteExplanationCache:
    """Bounded, persistent SQLite explanation cache (WAL mode)."""

    def __init__(self, db_path: str) -> None:
        self.db_path = db_path
        self._initialized = False

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=5.0, isolation_level=None)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA busy_timeout=5000;")
        if not self._initialized:
            with _SQLITE_CACHE_INIT_LOCK:
                if not self._initialized:
                    conn.execute("PRAGMA journal_mode=WAL;")
                    conn.execute("PRAGMA synchronous=NORMAL;")
                    conn.execute(
                        """
                        CREATE TABLE IF NOT EXISTS ai_explanation_cache (
                            cache_key TEXT PRIMARY KEY,
                            explanation TEXT NOT NULL,
                            hint TEXT NOT NULL,
                            follow_up_question TEXT NOT NULL,
                            expires_at REAL NOT NULL,
                            last_accessed_at REAL NOT NULL
                        )
                        """
                    )
                    conn.execute(
                        "CREATE INDEX IF NOT EXISTS ix_cache_expires ON ai_explanation_cache (expires_at)"
                    )
                    conn.execute(
                        "CREATE INDEX IF NOT EXISTS ix_cache_lru ON ai_explanation_cache (last_accessed_at)"
                    )
                    self._initialized = True
        return conn

    def get(self, key: str, now: float | None = None) -> dict[str, str] | None:
        ts = time.time() if now is None else now
        conn = self._connect()
        try:
            row = conn.execute(
                """
                SELECT explanation, hint, follow_up_question, expires_at
                FROM ai_explanation_cache
                WHERE cache_key = ?
                """,
                (key,),
            ).fetchone()
            if not row:
                return None
            if float(row["expires_at"]) <= ts:
                conn.execute("BEGIN IMMEDIATE")
                conn.execute("DELETE FROM ai_explanation_cache WHERE cache_key = ?", (key,))
                conn.execute("COMMIT")
                return None
            conn.execute("BEGIN IMMEDIATE")
            conn.execute(
                "UPDATE ai_explanation_cache SET last_accessed_at = ? WHERE cache_key = ?",
                (ts, key),
            )
            conn.execute("COMMIT")
            return {
                "explanation": row["explanation"],
                "hint": row["hint"],
                "followUpQuestion": row["follow_up_question"],
            }
        except Exception:
            try:
                conn.execute("ROLLBACK")
            except Exception:
                pass
            raise
        finally:
            conn.close()

    def set(
        self,
        key: str,
        value: dict[str, str],
        *,
        ttl_seconds: int,
        max_entries: int,
        now: float | None = None,
    ) -> None:
        ts = time.time() if now is None else now
        expires_at = ts + ttl_seconds
        conn = self._connect()
        try:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute("DELETE FROM ai_explanation_cache WHERE expires_at <= ?", (ts,))
            conn.execute(
                """
                INSERT INTO ai_explanation_cache (
                    cache_key, explanation, hint, follow_up_question, expires_at, last_accessed_at
                ) VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(cache_key) DO UPDATE SET
                    explanation = excluded.explanation,
                    hint = excluded.hint,
                    follow_up_question = excluded.follow_up_question,
                    expires_at = excluded.expires_at,
                    last_accessed_at = excluded.last_accessed_at
                """,
                (
                    key,
                    value["explanation"],
                    value["hint"],
                    value["followUpQuestion"],
                    expires_at,
                    ts,
                ),
            )
            count = conn.execute("SELECT COUNT(*) FROM ai_explanation_cache").fetchone()[0]
            if count > max_entries:
                excess = count - max_entries
                conn.execute(
                    """
                    DELETE FROM ai_explanation_cache
                    WHERE cache_key IN (
                        SELECT cache_key FROM ai_explanation_cache
                        ORDER BY last_accessed_at ASC
                        LIMIT ?
                    )
                    """,
                    (excess,),
                )
            conn.execute("COMMIT")
        except Exception:
            try:
                conn.execute("ROLLBACK")
            except Exception:
                pass
            raise
        finally:
            conn.close()


_DEFAULT_MEMORY_CACHE = MemoryExplanationCache()


def get_explanation_cache(settings: CacheSettings | None = None) -> ExplanationCache:
    cfg = settings or get_cache_settings()
    if cfg.storage == "memory":
        return _DEFAULT_MEMORY_CACHE
    return SQLiteExplanationCache(cfg.db_path)


def reset_memory_explanation_cache() -> None:
    _DEFAULT_MEMORY_CACHE.clear()
