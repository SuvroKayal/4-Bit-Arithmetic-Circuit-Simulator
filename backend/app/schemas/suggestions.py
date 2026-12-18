import json
from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator


class CircuitSuggestionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=3, max_length=100)
    category: str = Field(min_length=2, max_length=64)
    description: str = Field(min_length=10, max_length=2000)
    learningPurpose: str = Field(min_length=10, max_length=1000)
    configuration: dict[str, Any] | None = None

    @field_validator("title", "category", "description", "learningPurpose")
    @classmethod
    def require_non_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field must not be blank.")
        return cleaned

    @field_validator("configuration")
    @classmethod
    def validate_safe_configuration(cls, value: dict[str, Any] | None) -> dict[str, Any] | None:
        if value is None:
            return None
        serialized = json.dumps(value)
        if len(serialized) > 4096:
            raise ValueError("Configuration payload exceeds 4096 bytes.")
        return value


class CircuitSuggestionResponse(BaseModel):
    id: str
    title: str
    category: str
    description: str
    learningPurpose: str
    configuration: dict[str, Any] | None = None
    status: Literal["pending", "accepted", "rejected"]
    createdAt: str
