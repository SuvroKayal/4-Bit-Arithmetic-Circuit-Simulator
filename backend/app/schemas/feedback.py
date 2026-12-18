from pydantic import BaseModel, ConfigDict, Field, field_validator


class FeedbackRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category: str = Field(min_length=1, max_length=80)
    subject: str = Field(min_length=1, max_length=160)
    message: str = Field(min_length=1, max_length=4000)
    circuitId: str | None = Field(default=None, max_length=64)
    explanationId: str | None = Field(default=None, max_length=64)
    activityType: str | None = Field(default=None, max_length=64)

    @field_validator("category", "subject", "message")
    @classmethod
    def require_non_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field must not be blank.")
        return cleaned


class FeedbackResponse(BaseModel):
    id: str
    status: str
    persisted: bool
    notice: str
    category: str
    subject: str
    circuitId: str | None = None
    createdAt: str | None = None


class FeedbackItem(BaseModel):
    id: str
    category: str
    subject: str
    message: str
    circuitId: str | None = None
    explanationId: str | None = None
    activityType: str | None = None
    createdAt: str
