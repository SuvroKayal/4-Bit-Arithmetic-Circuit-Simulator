import hashlib
import sqlite3
import threading
from datetime import datetime, timezone
from typing import Any, Protocol
from uuid import uuid4

import httpx

from app.core.config import FeedbackSettings, get_feedback_settings


class DuplicateFeedbackError(Exception):
    """Raised when an identical feedback submission already exists."""


class FeedbackStoreError(Exception):
    """Raised when the feedback persistence backend is unavailable."""


def compute_submission_hash(
    student_id: str | None,
    category: str,
    subject: str,
    message: str,
    circuit_id: str | None,
) -> str:
    raw = "|".join(
        [
            student_id or "anonymous",
            category.strip().lower(),
            subject.strip().lower(),
            message.strip(),
            (circuit_id or "").strip().lower(),
        ]
    )
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


class FeedbackStore(Protocol):
    def create_feedback(
        self,
        *,
        student_id: str | None,
        category: str,
        subject: str,
        message: str,
        circuit_id: str | None,
        explanation_id: str | None,
        activity_type: str | None,
    ) -> dict[str, Any]:
        ...

    def list_student_feedback(self, student_id: str) -> list[dict[str, Any]]:
        ...


_SQLITE_FEEDBACK_INIT_LOCK = threading.Lock()


class SQLiteFeedbackStore:
    """Persistent file-backed feedback repository using stdlib sqlite3 (WAL mode)."""

    def __init__(self, db_path: str) -> None:
        self.db_path = db_path
        self._initialized = False

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=5.0, isolation_level=None)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA busy_timeout=5000;")
        if not self._initialized:
            with _SQLITE_FEEDBACK_INIT_LOCK:
                if not self._initialized:
                    conn.execute("PRAGMA journal_mode=WAL;")
                    conn.execute("PRAGMA synchronous=NORMAL;")
                    conn.execute(
                        """
                        CREATE TABLE IF NOT EXISTS feedback_submissions (
                            id TEXT PRIMARY KEY,
                            student_id TEXT NULL,
                            category TEXT NOT NULL,
                            subject TEXT NOT NULL,
                            message TEXT NOT NULL,
                            circuit_id TEXT NULL,
                            explanation_id TEXT NULL,
                            activity_type TEXT NULL,
                            submission_hash TEXT NOT NULL UNIQUE,
                            created_at TEXT NOT NULL
                        )
                        """
                    )
                    conn.execute(
                        "CREATE INDEX IF NOT EXISTS ix_feedback_student_created "
                        "ON feedback_submissions (student_id, created_at DESC)"
                    )
                    self._initialized = True
        return conn

    def create_feedback(
        self,
        *,
        student_id: str | None,
        category: str,
        subject: str,
        message: str,
        circuit_id: str | None,
        explanation_id: str | None,
        activity_type: str | None,
    ) -> dict[str, Any]:
        entry_id = str(uuid4())
        created_at = datetime.now(timezone.utc).isoformat()
        sub_hash = compute_submission_hash(student_id, category, subject, message, circuit_id)
        try:
            conn = self._connect()
        except sqlite3.Error as exc:
            raise FeedbackStoreError("Feedback database connection failed.") from exc

        try:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute(
                """
                INSERT INTO feedback_submissions (
                    id, student_id, category, subject, message,
                    circuit_id, explanation_id, activity_type,
                    submission_hash, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    entry_id,
                    student_id,
                    category,
                    subject,
                    message,
                    circuit_id,
                    explanation_id,
                    activity_type,
                    sub_hash,
                    created_at,
                ),
            )
            conn.execute("COMMIT")
            return {
                "id": entry_id,
                "category": category,
                "subject": subject,
                "message": message,
                "circuitId": circuit_id,
                "explanationId": explanation_id,
                "activityType": activity_type,
                "createdAt": created_at,
            }
        except sqlite3.IntegrityError as exc:
            try:
                conn.execute("ROLLBACK")
            except sqlite3.Error:
                pass
            raise DuplicateFeedbackError("Duplicate feedback submission.") from exc
        except sqlite3.Error as exc:
            try:
                conn.execute("ROLLBACK")
            except sqlite3.Error:
                pass
            raise FeedbackStoreError("Feedback persistence failed.") from exc
        finally:
            conn.close()

    def list_student_feedback(self, student_id: str) -> list[dict[str, Any]]:
        try:
            conn = self._connect()
        except sqlite3.Error as exc:
            raise FeedbackStoreError("Feedback database connection failed.") from exc

        try:
            rows = conn.execute(
                """
                SELECT id, category, subject, message, circuit_id, explanation_id, activity_type, created_at
                FROM feedback_submissions
                WHERE student_id = ?
                ORDER BY created_at DESC
                """,
                (student_id,),
            ).fetchall()
            return [
                {
                    "id": row["id"],
                    "category": row["category"],
                    "subject": row["subject"],
                    "message": row["message"],
                    "circuitId": row["circuit_id"],
                    "explanationId": row["explanation_id"],
                    "activityType": row["activity_type"],
                    "createdAt": row["created_at"],
                }
                for row in rows
            ]
        except sqlite3.Error as exc:
            raise FeedbackStoreError("Feedback query failed.") from exc
        finally:
            conn.close()


class SupabaseFeedbackStore:
    """Supabase PostgREST feedback repository using backend-only service-role credentials."""

    def __init__(self, settings: FeedbackSettings) -> None:
        if not settings.supabase_url or not settings.supabase_service_role_key:
            raise FeedbackStoreError("Supabase feedback storage is not configured.")
        self.base_url = f"{settings.supabase_url}/rest/v1/feedback_submissions"
        self.service_key = settings.supabase_service_role_key

    def _headers(self) -> dict[str, str]:
        return {
            "apikey": self.service_key,
            "Authorization": f"Bearer {self.service_key}",
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        }

    def create_feedback(
        self,
        *,
        student_id: str | None,
        category: str,
        subject: str,
        message: str,
        circuit_id: str | None,
        explanation_id: str | None,
        activity_type: str | None,
    ) -> dict[str, Any]:
        sub_hash = compute_submission_hash(student_id, category, subject, message, circuit_id)
        payload = {
            "student_id": student_id,
            "category": category,
            "subject": subject,
            "message": message,
            "circuit_id": circuit_id,
            "explanation_id": explanation_id,
            "activity_type": activity_type,
            "submission_hash": sub_hash,
        }
        try:
            with httpx.Client(timeout=8.0) as client:
                resp = client.post(self.base_url, headers=self._headers(), json=payload)
                if resp.status_code == 409:
                    raise DuplicateFeedbackError("Duplicate feedback submission.")
                resp.raise_for_status()
                rows = resp.json()
                row = rows[0] if isinstance(rows, list) and rows else payload
                return {
                    "id": str(row.get("id", "")),
                    "category": category,
                    "subject": subject,
                    "message": message,
                    "circuitId": circuit_id,
                    "explanationId": explanation_id,
                    "activityType": activity_type,
                    "createdAt": str(row.get("created_at") or datetime.now(timezone.utc).isoformat()),
                }
        except DuplicateFeedbackError:
            raise
        except Exception as exc:
            raise FeedbackStoreError("Supabase feedback persistence failed.") from exc

    def list_student_feedback(self, student_id: str) -> list[dict[str, Any]]:
        try:
            with httpx.Client(timeout=8.0) as client:
                resp = client.get(
                    self.base_url,
                    headers=self._headers(),
                    params={
                        "select": "id,category,subject,message,circuit_id,explanation_id,activity_type,created_at",
                        "student_id": f"eq.{student_id}",
                        "order": "created_at.desc",
                    },
                )
                resp.raise_for_status()
                rows = resp.json()
                return [
                    {
                        "id": str(row["id"]),
                        "category": row["category"],
                        "subject": row["subject"],
                        "message": row["message"],
                        "circuitId": row.get("circuit_id"),
                        "explanationId": row.get("explanation_id"),
                        "activityType": row.get("activity_type"),
                        "createdAt": row["created_at"],
                    }
                    for row in rows
                ]
        except Exception as exc:
            raise FeedbackStoreError("Supabase feedback query failed.") from exc


def get_feedback_store() -> FeedbackStore:
    settings = get_feedback_settings()
    if settings.storage == "supabase":
        return SupabaseFeedbackStore(settings)
    return SQLiteFeedbackStore(settings.db_path)
