import os
from dataclasses import dataclass


@dataclass(frozen=True)
class AISettings:
    provider: str
    api_key: str
    model: str
    timeout_seconds: float
    max_requests_per_minute: int


def get_ai_settings() -> AISettings:
    provider = os.getenv("LUMEN_AI_PROVIDER", "none").strip().lower()
    api_key = os.getenv("LUMEN_AI_API_KEY", "").strip()
    model = os.getenv("LUMEN_AI_MODEL", "gemini-2.5-flash").strip()
    try:
        timeout = max(1.0, min(30.0, float(os.getenv("LUMEN_AI_TIMEOUT_SECONDS", "8.0"))))
    except ValueError:
        timeout = 8.0
    try:
        max_rpm = max(1, int(os.getenv("LUMEN_AI_MAX_REQUESTS_PER_MINUTE", "30")))
    except ValueError:
        max_rpm = 30

    return AISettings(
        provider=provider,
        api_key=api_key,
        model=model,
        timeout_seconds=timeout,
        max_requests_per_minute=max_rpm,
    )
