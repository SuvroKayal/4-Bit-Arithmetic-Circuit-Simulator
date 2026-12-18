from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter

from app.schemas.feedback import FeedbackRequest, FeedbackResponse

router = APIRouter(prefix="/feedback", tags=["feedback"])

# Demo-only in-memory storage; cleared when the server restarts.
_DEMO_FEEDBACK_STORE: list[dict] = []


@router.post("", response_model=FeedbackResponse, status_code=201)
def submit_feedback(payload: FeedbackRequest):
    entry_id = str(uuid4())
    entry = {
        "id": entry_id,
        "category": payload.category.strip(),
        "subject": payload.subject.strip(),
        "message": payload.message.strip(),
        "createdAt": datetime.now(timezone.utc).isoformat(),
    }
    _DEMO_FEEDBACK_STORE.append(entry)
    return FeedbackResponse(
        id=entry_id,
        status="accepted",
        persisted=False,
        notice="Demo feedback accepted in memory only. Persistence is not guaranteed across server restarts.",
        category=entry["category"],
        subject=entry["subject"],
    )
