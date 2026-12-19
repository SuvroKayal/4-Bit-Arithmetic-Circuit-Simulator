from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from app.core.database import DatabaseUnavailableError, db_manager


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _clean_doc(doc: dict[str, Any] | None) -> dict[str, Any] | None:
    if not doc:
        return None
    out = dict(doc)
    if "_id" in out:
        out["id"] = str(out.pop("_id"))
    return out


class MongoLearningRepository:
    """Async MongoDB repository enforcing per-user ownership across all student collections."""

    async def _db(self) -> Any:
        try:
            return await db_manager.get_db()
        except DatabaseUnavailableError:
            raise
        except Exception as exc:
            raise DatabaseUnavailableError("MongoDB access failed.") from exc

    async def upsert_google_user(
        self,
        *,
        google_sub: str,
        email: str,
        display_name: str,
        picture: str | None = None,
    ) -> dict[str, Any]:
        db = await self._db()
        now = _now_iso()
        existing = await db["users"].find_one({"google_sub": google_sub})
        if existing:
            await db["users"].update_one(
                {"google_sub": google_sub},
                {
                    "$set": {
                        "email": email,
                        "display_name": display_name,
                        "picture": picture,
                        "last_login_at": now,
                    }
                },
            )
            updated = await db["users"].find_one({"google_sub": google_sub})
            return _clean_doc(updated) or {}

        user_id = f"usr_{uuid4().hex[:16]}"
        doc = {
            "_id": user_id,
            "user_id": user_id,
            "google_sub": google_sub,
            "email": email,
            "display_name": display_name,
            "picture": picture,
            "created_at": now,
            "last_login_at": now,
        }
        await db["users"].insert_one(doc)
        return _clean_doc(doc) or {}

    async def get_user_by_id(self, user_id: str) -> dict[str, Any] | None:
        db = await self._db()
        doc = await db["users"].find_one({"user_id": user_id})
        return _clean_doc(doc)

    async def update_user_profile(self, user_id: str, *, display_name: str) -> dict[str, Any] | None:
        db = await self._db()
        await db["users"].update_one(
            {"user_id": user_id},
            {"$set": {"display_name": display_name, "updated_at": _now_iso()}},
        )
        return await self.get_user_by_id(user_id)

    async def create_session(self, user_id: str, active_circuit_id: str | None) -> dict[str, Any]:
        db = await self._db()
        now = _now_iso()
        session_id = f"ses_{uuid4().hex[:12]}"
        doc = {
            "_id": session_id,
            "session_id": session_id,
            "user_id": user_id,
            "active_circuit_id": active_circuit_id,
            "started_at": now,
            "ended_at": None,
        }
        await db["learning_sessions"].insert_one(doc)
        return {
            "id": session_id,
            "sessionId": session_id,
            "studentId": user_id,
            "activeCircuitId": active_circuit_id,
            "startedAt": now,
            "endedAt": None,
        }

    async def list_sessions(self, user_id: str, *, limit: int = 20, skip: int = 0) -> list[dict[str, Any]]:
        db = await self._db()
        cursor = (
            db["learning_sessions"]
            .find({"user_id": user_id})
            .sort("started_at", -1)
            .skip(skip)
            .limit(limit)
        )
        items = await cursor.to_list(length=limit)
        return [
            {
                "sessionId": item.get("session_id"),
                "activeCircuitId": item.get("active_circuit_id"),
                "startedAt": item.get("started_at"),
                "endedAt": item.get("ended_at"),
            }
            for item in items
        ]

    async def record_attempt(
        self,
        *,
        user_id: str,
        session_id: str | None,
        circuit_id: str,
        concept_key: str,
        question_id: str | None,
        is_correct: bool,
        hint_used: bool = False,
        mistake_code: str | None = None,
        misconception_code: str | None = None,
    ) -> dict[str, Any]:
        db = await self._db()
        now = _now_iso()
        attempt_id = f"att_{uuid4().hex[:12]}"
        doc = {
            "_id": attempt_id,
            "attempt_id": attempt_id,
            "user_id": user_id,
            "session_id": session_id,
            "circuit_id": circuit_id,
            "concept_key": concept_key,
            "question_id": question_id,
            "is_correct": is_correct,
            "hint_used": hint_used,
            "mistake_code": mistake_code,
            "misconception_code": misconception_code,
            "created_at": now,
        }
        await db["attempts"].insert_one(doc)
        await self._recompute_concept_mastery(db, user_id, circuit_id, concept_key, now)

        if not is_correct and (mistake_code or misconception_code):
            await self.record_mistake(
                user_id=user_id,
                circuit_id=circuit_id,
                concept_key=concept_key,
                mistake_code=mistake_code or misconception_code or "incorrect-attempt",
                misconception_code=misconception_code,
            )
        return _clean_doc(doc) or {}

    async def _recompute_concept_mastery(
        self, db: Any, user_id: str, circuit_id: str, concept_key: str, now: str
    ) -> None:
        attempts = await (
            db["attempts"]
            .find({"user_id": user_id, "concept_key": concept_key})
            .sort("created_at", 1)
            .to_list(length=500)
        )
        total = len(attempts)
        correct = sum(1 for a in attempts if a.get("is_correct"))
        hints = sum(1 for a in attempts if a.get("hint_used"))
        accuracy = round((correct / total) * 100, 1) if total > 0 else 0.0
        if total < 3:
            level = "insufficient_data"
        elif accuracy >= 80.0 and hints <= total:
            level = "mastered"
        elif accuracy >= 50.0:
            level = "developing"
        else:
            level = "needs_revision"

        await db["concept_mastery"].update_one(
            {"user_id": user_id, "concept_key": concept_key},
            {
                "$set": {
                    "user_id": user_id,
                    "circuit_id": circuit_id,
                    "concept_key": concept_key,
                    "attempts_count": total,
                    "correct_count": correct,
                    "hints_used_count": hints,
                    "accuracy": accuracy,
                    "mastery_level": level,
                    "updated_at": now,
                }
            },
            upsert=True,
        )

    async def record_circuit_run(
        self,
        *,
        user_id: str,
        circuit_id: str,
        inputs: dict[str, Any],
        outputs: dict[str, Any],
        matched_prediction: bool | None = None,
    ) -> dict[str, Any]:
        db = await self._db()
        now = _now_iso()
        run_id = f"run_{uuid4().hex[:12]}"
        doc = {
            "_id": run_id,
            "run_id": run_id,
            "user_id": user_id,
            "circuit_id": circuit_id,
            "inputs": inputs,
            "outputs": outputs,
            "matched_prediction": matched_prediction,
            "created_at": now,
        }
        await db["circuit_runs"].insert_one(doc)
        return _clean_doc(doc) or {}

    async def record_mistake(
        self,
        *,
        user_id: str,
        circuit_id: str,
        concept_key: str,
        mistake_code: str,
        misconception_code: str | None = None,
        details: str | None = None,
    ) -> dict[str, Any]:
        db = await self._db()
        now = _now_iso()
        mistake_id = f"mst_{uuid4().hex[:12]}"
        doc = {
            "_id": mistake_id,
            "mistake_id": mistake_id,
            "user_id": user_id,
            "circuit_id": circuit_id,
            "concept_key": concept_key,
            "mistake_code": mistake_code,
            "misconception_code": misconception_code,
            "details": details,
            "created_at": now,
        }
        await db["mistakes"].insert_one(doc)
        if misconception_code:
            await db["misconceptions"].update_one(
                {"user_id": user_id, "misconception_code": misconception_code},
                {
                    "$set": {"circuit_id": circuit_id, "last_seen_at": now},
                    "$inc": {"occurrence_count": 1},
                    "$setOnInsert": {"first_seen_at": now},
                },
                upsert=True,
            )
        return _clean_doc(doc) or {}

    async def upsert_lesson_progress(
        self,
        *,
        user_id: str,
        circuit_id: str,
        visited: bool = True,
        completed_steps: int = 0,
    ) -> dict[str, Any]:
        db = await self._db()
        now = _now_iso()
        await db["lesson_progress"].update_one(
            {"user_id": user_id, "circuit_id": circuit_id},
            {
                "$set": {
                    "user_id": user_id,
                    "circuit_id": circuit_id,
                    "visited": visited,
                    "completed_steps": completed_steps,
                    "updated_at": now,
                },
                "$setOnInsert": {"first_visited_at": now},
            },
            upsert=True,
        )
        doc = await db["lesson_progress"].find_one({"user_id": user_id, "circuit_id": circuit_id})
        return _clean_doc(doc) or {}

    async def save_circuit(
        self,
        *,
        user_id: str,
        name: str,
        nodes: list[dict[str, Any]],
        wires: list[dict[str, Any]],
        description: str = "",
        circuit_id: str | None = None,
    ) -> dict[str, Any]:
        db = await self._db()
        now = _now_iso()
        cid = circuit_id or f"sc_{uuid4().hex[:12]}"
        if circuit_id:
            existing = await db["saved_circuits"].find_one({"_id": cid, "user_id": user_id})
            if not existing:
                return {}
            await db["saved_circuits"].update_one(
                {"_id": cid, "user_id": user_id},
                {
                    "$set": {
                        "name": name,
                        "description": description,
                        "nodes": nodes,
                        "wires": wires,
                        "updated_at": now,
                    }
                },
            )
        else:
            await db["saved_circuits"].insert_one(
                {
                    "_id": cid,
                    "saved_circuit_id": cid,
                    "user_id": user_id,
                    "name": name,
                    "description": description,
                    "nodes": nodes,
                    "wires": wires,
                    "created_at": now,
                    "updated_at": now,
                }
            )
        saved = await db["saved_circuits"].find_one({"_id": cid, "user_id": user_id})
        return _clean_doc(saved) or {}

    async def list_saved_circuits(self, user_id: str, *, limit: int = 20, skip: int = 0) -> list[dict[str, Any]]:
        db = await self._db()
        docs = await (
            db["saved_circuits"]
            .find({"user_id": user_id})
            .sort("updated_at", -1)
            .skip(skip)
            .limit(limit)
            .to_list(length=limit)
        )
        return [_clean_doc(d) for d in docs if d]

    async def delete_saved_circuit(self, user_id: str, circuit_id: str) -> bool:
        db = await self._db()
        res = await db["saved_circuits"].delete_one({"_id": circuit_id, "user_id": user_id})
        return bool(res.deleted_count)

    async def get_learning_history(self, user_id: str, *, limit: int = 25, skip: int = 0) -> dict[str, Any]:
        db = await self._db()
        attempts = await (
            db["attempts"].find({"user_id": user_id}).sort("created_at", -1).skip(skip).limit(limit).to_list(length=limit)
        )
        runs = await (
            db["circuit_runs"].find({"user_id": user_id}).sort("created_at", -1).skip(skip).limit(limit).to_list(length=limit)
        )
        mistakes = await (
            db["mistakes"].find({"user_id": user_id}).sort("created_at", -1).skip(skip).limit(limit).to_list(length=limit)
        )
        return {
            "attempts": [_clean_doc(a) for a in attempts],
            "circuitRuns": [_clean_doc(r) for r in runs],
            "mistakes": [_clean_doc(m) for m in mistakes],
        }

    async def get_student_profile(self, user_id: str) -> dict[str, Any]:
        db = await self._db()
        mastery_docs = await db["concept_mastery"].find({"user_id": user_id}).to_list(length=200)
        misconception_docs = await db["misconceptions"].find({"user_id": user_id}).to_list(length=100)
        progress_docs = await db["lesson_progress"].find({"user_id": user_id}).to_list(length=100)
        recent_attempts = await (
            db["attempts"].find({"user_id": user_id}).sort("created_at", -1).limit(10).to_list(length=10)
        )
        saved_circuits = await (
            db["saved_circuits"].find({"user_id": user_id}).sort("updated_at", -1).limit(10).to_list(length=10)
        )

        weak_concepts = [
            {"conceptKey": m["concept_key"], "circuitId": m["circuit_id"], "accuracy": m["accuracy"]}
            for m in mastery_docs
            if m.get("mastery_level") in ("needs_revision", "developing")
        ]
        mastered_concepts = [
            {"conceptKey": m["concept_key"], "circuitId": m["circuit_id"], "accuracy": m["accuracy"]}
            for m in mastery_docs
            if m.get("mastery_level") == "mastered"
        ]
        repeated_mistakes = [
            {"misconceptionCode": mc["misconception_code"], "circuitId": mc.get("circuit_id"), "count": mc.get("occurrence_count", 1)}
            for mc in misconception_docs
        ]

        recommendations: list[dict[str, Any]] = []
        for rm in repeated_mistakes:
            if rm["count"] >= 2:
                recommendations.append({
                    "type": "revise_misconception",
                    "circuitId": rm.get("circuitId") or "full-adder",
                    "conceptKey": rm["misconceptionCode"],
                    "reason": f"Repeated pattern ({rm['count']} occurrences) recorded in {rm['misconceptionCode']}.",
                    "priority": 3,
                })
        for wc in weak_concepts:
            recommendations.append({
                "type": "revise_concept",
                "circuitId": wc["circuitId"],
                "conceptKey": wc["conceptKey"],
                "reason": f"Current accuracy is {wc['accuracy']}% across recorded attempts.",
                "priority": 2,
            })
        for lp in progress_docs:
            if lp.get("visited") and lp.get("completed_steps", 0) == 0:
                recommendations.append({
                    "type": "resume_lesson",
                    "circuitId": lp["circuit_id"],
                    "conceptKey": lp["circuit_id"],
                    "reason": "Lesson started with no completed steps yet.",
                    "priority": 1,
                })
        if mastered_concepts and not weak_concepts:
            recommendations.append({
                "type": "advance_challenge",
                "circuitId": "arithmetic-unit",
                "conceptKey": "arithmetic-unit",
                "reason": f"Consistent success across {len(mastered_concepts)} mastered concept(s); ready for combined arithmetic.",
                "priority": 1,
            })

        return {
            "studentId": user_id,
            "masteredConcepts": mastered_concepts,
            "weakConcepts": weak_concepts,
            "insufficientDataConcepts": [
                {"conceptKey": m["concept_key"], "circuitId": m["circuit_id"]}
                for m in mastery_docs
                if m.get("mastery_level") == "insufficient_data"
            ],
            "repeatedMistakes": repeated_mistakes,
            "lessonProgress": [_clean_doc(p) for p in progress_docs],
            "savedCircuits": [_clean_doc(sc) for sc in saved_circuits],
            "recommendations": sorted(recommendations, key=lambda r: r["priority"], reverse=True)[:5],
            "recentEvents": [
                {
                    "conceptKey": a.get("concept_key"),
                    "circuitId": a.get("circuit_id"),
                    "eventType": "attempt",
                    "isCorrect": a.get("is_correct"),
                    "createdAt": a.get("created_at"),
                }
                for a in recent_attempts
            ],
        }


mongo_repo = MongoLearningRepository()
