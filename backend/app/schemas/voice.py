from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator


class SpeakRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=1, max_length=4000)
    language: Literal["en"] = "en"
    voice: Literal["configured_voice", "calm_mentor", "clear_narrator"] = "configured_voice"
    style: Literal["warm_teacher", "concise_tutor", "encouraging_guide"] = "warm_teacher"

    @field_validator("text")
    @classmethod
    def _validate_non_empty_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Text must not be empty or whitespace only.")
        return cleaned
