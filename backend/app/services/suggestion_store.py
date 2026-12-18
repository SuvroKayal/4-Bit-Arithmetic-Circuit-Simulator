import hashlib
import json
import sqlite3
import threading
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from app.core.config import get_suggestion_settings


class DuplicateSuggestionError(Exception):
    """Raised when an identical circuit suggestion already exists."""


class SuggestionStoreError(Exception):
    """Raised when circuit suggestion persistence fails."""


_SQLITE_SUGGESTION_INIT_LOCK = threading.Lock()


def compute_suggestion_hash(student_id: str, title: str, category: str, description: str) -> str:
    raw = "|".join(
        [
            student_id,
            title.strip().lower(),
            category.strip().lower(),
            description.strip().lower(),
        ]
    )
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


class SQLiteSuggestionStore:
    """Persistent file-backed circuit suggestion repository (WAL mode)."""

    def __init__(self, db_path: str) -> None:
        self.db_path = db_path
        self._initialized = False

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=5.0, isolation_level=None)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA busy_timeout=5000;")
        if not self._initialized:
            with _SQLITE_SUGGESTION_INIT_LOCK:
                if not self._initialized:
                    conn.execute("PRAGMA journal_mode=WAL;")
                    conn.execute("PRAGMA synchronous=NORMAL;")
                    conn.execute(
                        """
                        CREATE TABLE IF NOT EXISTS circuit_suggestions (
                            id TEXT PRIMARY KEY,
                            student_id TEXT NOT NULL,
                            title TEXT NOT NULL,
                            category TEXT NOT NULL,
                            description TEXT NOT NULL,
                            learning_purpose TEXT NOT NULL,
                            configuration_json TEXT NULL,
                            status TEXT NOT NULL DEFAULT 'pending',
                            submission_hash TEXT NOT NULL UNIQUE,
                            created_at TEXT NOT NULL
                        )
                        """
                    )
                    conn.execute(
                        "CREATE INDEX IF NOT EXISTS ix_cs_student_created "
                        "ON circuit_suggestions (student_id, created_at DESC)"
                    )
                    self._initialized = True
        return conn

    def create_suggestion(
        self,
        *,
        student_id: str,
        title: str,
        category: str,
        description: str,
        learning_purpose: str,
        configuration: dict[str, Any] | None,
    ) -> dict[str, Any]:
        suggestion_id = str(uuid4())
        created_at = datetime.now(timezone.utc).isoformat()
        sub_hash = compute_suggestion_hash(student_id, title, category, description)
        config_json = json.dumps(configuration) if configuration is not None else None
        try:
            conn = self._connect()
        except sqlite3.Error as exc:
            raise SuggestionStoreError("Suggestion database connection failed.") from exc

        try:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute(
                """
                INSERT INTO circuit_suggestions (
                    id, student_id, title, category, description, learning_purpose,
                    configuration_json, status, submission_hash, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
                """,
                (
                    suggestion_id,
                    student_id,
                    title,
                    category,
                    description,
                    learning_purpose,
                    config_json,
                    sub_hash,
                    created_at,
                ),
            )
            conn.execute("COMMIT")
            return {
                "id": suggestion_id,
                "title": title,
                "category": category,
                "description": description,
                "learningPurpose": learning_purpose,
                "configuration": configuration,
                "status": "pending",
                "createdAt": created_at,
            }
        except sqlite3.IntegrityError as exc:
            try:
                conn.execute("ROLLBACK")
            except sqlite3.Error:
                pass
            raise DuplicateSuggestionError("Duplicate circuit suggestion.") from exc
        except sqlite3.Error as exc:
            try:
                conn.execute("ROLLBACK")
            except sqlite3.Error:
                pass
            raise SuggestionStoreError("Failed to save circuit suggestion.") from exc
        finally:
            conn.close()

    def list_student_suggestions(self, student_id: str) -> list[dict[str, Any]]:
        try:
            conn = self._connect()
        except sqlite3.Error as exc:
            raise SuggestionStoreError("Suggestion database connection failed.") from exc

        try:
            rows = conn.execute(
                """
                SELECT id, title, category, description, learning_purpose,
                       configuration_json, status, created_at
                FROM circuit_suggestions
                WHERE student_id = ?
                ORDER BY created_at DESC
                """,
                (student_id,),
            ).fetchall()
            return [
                {
                    "id": r["id"],
                    "title": r["title"],
                    "category": r["category"],
                    "description": r["description"],
                    "learningPurpose": r["learning_purpose"],
                    "configuration": json.loads(r["configuration_json"]) if r["configuration_json"] else None,
                    "status": r["status"],
                    "createdAt": r["created_at"],
                }
                for r in rows
            ]
        except sqlite3.Error as exc:
            raise SuggestionStoreError("Failed to query circuit suggestions.") from exc
        finally:
            conn.close()


def get_suggestion_store() -> SQLiteSuggestionStore:
    settings = get_suggestion_settings()
    return SQLiteSuggestionStore(settings.db_path)
