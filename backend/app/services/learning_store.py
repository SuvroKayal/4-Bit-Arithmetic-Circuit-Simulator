import json
import sqlite3
import threading
from datetime import datetime, timezone
from typing import Any, Protocol
from uuid import uuid4

from app.core.config import get_learning_settings

MIN_MASTERY_ATTEMPTS = 3


class LearningStoreError(Exception):
    """Raised when the learning persistence backend is unavailable."""


def compute_mastery_metrics(
    attempts_total: int,
    attempts_correct: int,
    hints_used_total: int,
) -> tuple[float | None, str]:
    """Deterministically compute mastery score only when sufficient evidence exists.

    Never invents a mastery score when attempts_total < MIN_MASTERY_ATTEMPTS.
    """
    if attempts_total < MIN_MASTERY_ATTEMPTS:
        return None, "insufficient_data"

    raw_accuracy = attempts_correct / attempts_total
    hint_penalty = min(0.20, (hints_used_total / attempts_total) * 0.10)
    score = round(max(0.0, min(1.0, raw_accuracy - hint_penalty)), 3)
    if score >= 0.80:
        status = "mastered"
    elif score >= 0.60:
        status = "developing"
    else:
        status = "emerging"
    return score, status


class LearningStore(Protocol):
    def create_session(self, student_id: str, active_circuit_id: str | None) -> dict[str, Any]:
        ...

    def record_event(
        self,
        *,
        student_id: str,
        session_id: str | None,
        circuit_id: str,
        concept_key: str,
        event_type: str,
        question_id: str | None,
        is_correct: bool | None,
        hint_used: bool,
        mistake_code: str | None,
        misconception_code: str | None,
        context: dict[str, Any],
    ) -> dict[str, Any]:
        ...

    def get_student_profile(self, student_id: str) -> dict[str, Any]:
        ...


_SQLITE_LEARNING_INIT_LOCK = threading.Lock()


class SQLiteLearningStore:
    """Persistent file-backed learning records store using stdlib sqlite3 (WAL mode)."""

    def __init__(self, db_path: str) -> None:
        self.db_path = db_path
        self._initialized = False

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=5.0, isolation_level=None)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA busy_timeout=5000;")
        if not self._initialized:
            with _SQLITE_LEARNING_INIT_LOCK:
                if not self._initialized:
                    conn.execute("PRAGMA journal_mode=WAL;")
                    conn.execute("PRAGMA synchronous=NORMAL;")
                    conn.execute(
                        """
                        CREATE TABLE IF NOT EXISTS learning_sessions (
                            id TEXT PRIMARY KEY,
                            student_id TEXT NOT NULL,
                            active_circuit_id TEXT NULL,
                            started_at TEXT NOT NULL,
                            ended_at TEXT NULL
                        )
                        """
                    )
                    conn.execute(
                        """
                        CREATE TABLE IF NOT EXISTS learning_events (
                            id TEXT PRIMARY KEY,
                            student_id TEXT NOT NULL,
                            session_id TEXT NULL,
                            circuit_id TEXT NOT NULL,
                            concept_key TEXT NOT NULL,
                            event_type TEXT NOT NULL,
                            question_id TEXT NULL,
                            is_correct INTEGER NULL,
                            hint_used INTEGER NOT NULL DEFAULT 0,
                            mistake_code TEXT NULL,
                            misconception_code TEXT NULL,
                            context_json TEXT NOT NULL,
                            created_at TEXT NOT NULL
                        )
                        """
                    )
                    conn.execute(
                        """
                        CREATE TABLE IF NOT EXISTS concept_mastery (
                            id TEXT PRIMARY KEY,
                            student_id TEXT NOT NULL,
                            concept_key TEXT NOT NULL,
                            circuit_id TEXT NULL,
                            attempts_total INTEGER NOT NULL DEFAULT 0,
                            attempts_correct INTEGER NOT NULL DEFAULT 0,
                            hints_used_total INTEGER NOT NULL DEFAULT 0,
                            mastery_score REAL NULL,
                            evidence_status TEXT NOT NULL,
                            updated_at TEXT NOT NULL,
                            UNIQUE(student_id, concept_key)
                        )
                        """
                    )
                    conn.execute(
                        """
                        CREATE TABLE IF NOT EXISTS misconception_records (
                            id TEXT PRIMARY KEY,
                            student_id TEXT NOT NULL,
                            misconception_code TEXT NOT NULL,
                            concept_key TEXT NOT NULL,
                            circuit_id TEXT NOT NULL,
                            occurrence_count INTEGER NOT NULL DEFAULT 1,
                            status TEXT NOT NULL,
                            evidence_json TEXT NOT NULL,
                            first_seen_at TEXT NOT NULL,
                            last_seen_at TEXT NOT NULL,
                            UNIQUE(student_id, misconception_code, circuit_id)
                        )
                        """
                    )
                    conn.execute(
                        "CREATE INDEX IF NOT EXISTS ix_le_student_created ON learning_events (student_id, created_at DESC)"
                    )
                    self._initialized = True
        return conn

    def create_session(self, student_id: str, active_circuit_id: str | None) -> dict[str, Any]:
        session_id = str(uuid4())
        started_at = datetime.now(timezone.utc).isoformat()
        try:
            conn = self._connect()
        except sqlite3.Error as exc:
            raise LearningStoreError("Learning database connection failed.") from exc

        try:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute(
                "INSERT INTO learning_sessions (id, student_id, active_circuit_id, started_at) VALUES (?, ?, ?, ?)",
                (session_id, student_id, active_circuit_id, started_at),
            )
            conn.execute("COMMIT")
            return {"id": session_id, "activeCircuitId": active_circuit_id, "startedAt": started_at}
        except sqlite3.Error as exc:
            try:
                conn.execute("ROLLBACK")
            except sqlite3.Error:
                pass
            raise LearningStoreError("Failed to create learning session.") from exc
        finally:
            conn.close()

    def record_event(
        self,
        *,
        student_id: str,
        session_id: str | None,
        circuit_id: str,
        concept_key: str,
        event_type: str,
        question_id: str | None,
        is_correct: bool | None,
        hint_used: bool,
        mistake_code: str | None,
        misconception_code: str | None,
        context: dict[str, Any],
    ) -> dict[str, Any]:
        event_id = str(uuid4())
        now_iso = datetime.now(timezone.utc).isoformat()
        try:
            conn = self._connect()
        except sqlite3.Error as exc:
            raise LearningStoreError("Learning database connection failed.") from exc

        try:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute(
                """
                INSERT INTO learning_events (
                    id, student_id, session_id, circuit_id, concept_key, event_type,
                    question_id, is_correct, hint_used, mistake_code, misconception_code,
                    context_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    event_id,
                    student_id,
                    session_id,
                    circuit_id,
                    concept_key,
                    event_type,
                    question_id,
                    None if is_correct is None else (1 if is_correct else 0),
                    1 if hint_used else 0,
                    mistake_code,
                    misconception_code,
                    json.dumps(context or {}),
                    now_iso,
                ),
            )

            # Update concept mastery evidence when event represents an assessed attempt or hint
            if event_type in ("question_attempt", "challenge_attempt", "hint_used"):
                existing = conn.execute(
                    """
                    SELECT id, attempts_total, attempts_correct, hints_used_total
                    FROM concept_mastery
                    WHERE student_id = ? AND concept_key = ?
                    """,
                    (student_id, concept_key),
                ).fetchone()
                is_attempt = event_type in ("question_attempt", "challenge_attempt") and is_correct is not None
                attempts_total = (existing["attempts_total"] if existing else 0) + (1 if is_attempt else 0)
                attempts_correct = (existing["attempts_correct"] if existing else 0) + (
                    1 if (is_attempt and is_correct) else 0
                )
                hints_total = (existing["hints_used_total"] if existing else 0) + (
                    1 if (hint_used or event_type == "hint_used") else 0
                )
                score, status = compute_mastery_metrics(attempts_total, attempts_correct, hints_total)
                if existing:
                    conn.execute(
                        """
                        UPDATE concept_mastery
                        SET circuit_id = ?, attempts_total = ?, attempts_correct = ?,
                            hints_used_total = ?, mastery_score = ?, evidence_status = ?, updated_at = ?
                        WHERE id = ?
                        """,
                        (
                            circuit_id,
                            attempts_total,
                            attempts_correct,
                            hints_total,
                            score,
                            status,
                            now_iso,
                            existing["id"],
                        ),
                    )
                else:
                    conn.execute(
                        """
                        INSERT INTO concept_mastery (
                            id, student_id, concept_key, circuit_id, attempts_total,
                            attempts_correct, hints_used_total, mastery_score, evidence_status, updated_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            str(uuid4()),
                            student_id,
                            concept_key,
                            circuit_id,
                            attempts_total,
                            attempts_correct,
                            hints_total,
                            score,
                            status,
                            now_iso,
                        ),
                    )

            # Update misconception evidence when an incorrect attempt carries a misconception code
            if is_correct is False and misconception_code:
                misc = conn.execute(
                    """
                    SELECT id, occurrence_count
                    FROM misconception_records
                    WHERE student_id = ? AND misconception_code = ? AND circuit_id = ?
                    """,
                    (student_id, misconception_code, circuit_id),
                ).fetchone()
                if misc:
                    new_count = int(misc["occurrence_count"]) + 1
                    new_status = "verified" if new_count >= 2 else "suspected"
                    conn.execute(
                        """
                        UPDATE misconception_records
                        SET occurrence_count = ?, status = ?, last_seen_at = ?
                        WHERE id = ?
                        """,
                        (new_count, new_status, now_iso, misc["id"]),
                    )
                else:
                    conn.execute(
                        """
                        INSERT INTO misconception_records (
                            id, student_id, misconception_code, concept_key, circuit_id,
                            occurrence_count, status, evidence_json, first_seen_at, last_seen_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            str(uuid4()),
                            student_id,
                            misconception_code,
                            concept_key,
                            circuit_id,
                            1,
                            "suspected",
                            json.dumps({"questionId": question_id, "mistakeCode": mistake_code}),
                            now_iso,
                            now_iso,
                        ),
                    )

            conn.execute("COMMIT")
            return {
                "id": event_id,
                "circuitId": circuit_id,
                "conceptKey": concept_key,
                "eventType": event_type,
                "createdAt": now_iso,
            }
        except sqlite3.Error as exc:
            try:
                conn.execute("ROLLBACK")
            except sqlite3.Error:
                pass
            raise LearningStoreError("Failed to record learning event.") from exc
        finally:
            conn.close()

    def get_student_profile(self, student_id: str) -> dict[str, Any]:
        try:
            conn = self._connect()
        except sqlite3.Error as exc:
            raise LearningStoreError("Learning database connection failed.") from exc

        try:
            mastery_rows = conn.execute(
                """
                SELECT concept_key, circuit_id, attempts_total, attempts_correct,
                       hints_used_total, mastery_score, evidence_status, updated_at
                FROM concept_mastery
                WHERE student_id = ?
                ORDER BY updated_at DESC
                """,
                (student_id,),
            ).fetchall()

            misc_rows = conn.execute(
                """
                SELECT misconception_code, concept_key, circuit_id, occurrence_count,
                       status, first_seen_at, last_seen_at
                FROM misconception_records
                WHERE student_id = ?
                ORDER BY occurrence_count DESC, last_seen_at DESC
                """,
                (student_id,),
            ).fetchall()

            event_rows = conn.execute(
                """
                SELECT id, circuit_id, concept_key, event_type, question_id,
                       is_correct, hint_used, mistake_code, misconception_code, created_at
                FROM learning_events
                WHERE student_id = ?
                ORDER BY created_at DESC
                LIMIT 25
                """,
                (student_id,),
            ).fetchall()

            sessions_count = conn.execute(
                "SELECT COUNT(*) FROM learning_sessions WHERE student_id = ?",
                (student_id,),
            ).fetchone()[0]

            return {
                "sessionsCount": int(sessions_count),
                "conceptMastery": [
                    {
                        "conceptKey": r["concept_key"],
                        "circuitId": r["circuit_id"],
                        "attemptsTotal": r["attempts_total"],
                        "attemptsCorrect": r["attempts_correct"],
                        "hintsUsedTotal": r["hints_used_total"],
                        "masteryScore": r["mastery_score"],
                        "evidenceStatus": r["evidence_status"],
                        "updatedAt": r["updated_at"],
                    }
                    for r in mastery_rows
                ],
                "misconceptions": [
                    {
                        "misconceptionCode": r["misconception_code"],
                        "conceptKey": r["concept_key"],
                        "circuitId": r["circuit_id"],
                        "occurrenceCount": r["occurrence_count"],
                        "status": r["status"],
                        "firstSeenAt": r["first_seen_at"],
                        "lastSeenAt": r["last_seen_at"],
                    }
                    for r in misc_rows
                ],
                "recentEvents": [
                    {
                        "id": r["id"],
                        "circuitId": r["circuit_id"],
                        "conceptKey": r["concept_key"],
                        "eventType": r["event_type"],
                        "questionId": r["question_id"],
                        "isCorrect": None if r["is_correct"] is None else bool(r["is_correct"]),
                        "hintUsed": bool(r["hint_used"]),
                        "mistakeCode": r["mistake_code"],
                        "misconceptionCode": r["misconception_code"],
                        "createdAt": r["created_at"],
                    }
                    for r in event_rows
                ],
            }
        except sqlite3.Error as exc:
            raise LearningStoreError("Failed to query learning profile.") from exc
        finally:
            conn.close()


def get_learning_store() -> LearningStore:
    settings = get_learning_settings()
    return SQLiteLearningStore(settings.db_path)
