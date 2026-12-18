from typing import Any

from app.services.learning_store import LearningStore


def build_adaptive_teacher_context(student_id: str, store: LearningStore) -> dict[str, Any]:
    """Assemble evidence-only adaptive context for the AI teacher.

    Explicitly separates verified mastery (attempts >= 3) from insufficient-data concepts
    and verified repeated misconceptions (occurrences >= 2) from single-occurrence suspicions.
    """
    profile = store.get_student_profile(student_id)
    mastery_items = profile.get("conceptMastery", [])
    misconceptions = profile.get("misconceptions", [])
    recent_events = profile.get("recentEvents", [])

    strengths = [
        item
        for item in mastery_items
        if item["masteryScore"] is not None and item["masteryScore"] >= 0.80
    ]
    weak_concepts = [
        item
        for item in mastery_items
        if item["masteryScore"] is not None and item["masteryScore"] < 0.60
    ]
    insufficient_data = [
        item for item in mastery_items if item["evidenceStatus"] == "insufficient_data"
    ]

    repeated_mistakes = [m for m in misconceptions if m["status"] == "verified"]
    suspected_mistakes = [m for m in misconceptions if m["status"] == "suspected"]

    recommendations: list[dict[str, Any]] = []
    for item in weak_concepts[:3]:
        recommendations.append(
            {
                "circuitId": item["circuitId"],
                "conceptKey": item["conceptKey"],
                "reason": "observed_low_mastery",
                "priority": 1,
            }
        )
    for misc in repeated_mistakes[:3]:
        recommendations.append(
            {
                "circuitId": misc["circuitId"],
                "conceptKey": misc["conceptKey"],
                "reason": f"verified_misconception:{misc['misconceptionCode']}",
                "priority": 1,
            }
        )

    return {
        "studentId": student_id,
        "strengths": strengths,
        "weakConcepts": weak_concepts,
        "insufficientDataConcepts": insufficient_data,
        "repeatedMistakes": repeated_mistakes,
        "suspectedMistakes": suspected_mistakes,
        "recentAttempts": recent_events,
        "recommendations": recommendations,
        "evidencePolicy": (
            "Mastery scores are computed only when attemptsTotal >= 3; "
            "concepts with fewer than 3 attempts report masteryScore=null."
        ),
    }
