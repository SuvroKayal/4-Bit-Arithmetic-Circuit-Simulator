from pydantic import BaseModel, ConfigDict, Field


class FeedbackRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category: str = Field(min_length=1, max_length=80)
    subject: str = Field(min_length=1, max_length=160)
    message: str = Field(min_length=1, max_length=4000)


class FeedbackResponse(BaseModel):
    id: str
    status: str
    persisted: bool
    notice: str
    category: str
    subject: str
