import json
import time
from collections import deque
from typing import Any, Protocol

import httpx

from app.core.config import AISettings, get_ai_settings


class AITeachingProvider(Protocol):
    name: str

    def generate_explanation(self, payload: dict[str, Any]) -> dict[str, str]:
        ...


class DeterministicFallbackProvider:
    name = "deterministic"

    def generate_explanation(self, payload: dict[str, Any]) -> dict[str, str]:
        op = payload["operation"]
        gate = op.get("gateType", "GATE")
        expr = op.get("expression", "")
        op_id = op.get("operationId", "op")
        stage = op.get("stage") or "core"
        level = payload.get("level", "standard")
        inputs_str = ", ".join(f"{k}={v}" for k, v in (op.get("inputs") or {}).items())
        output_str = ", ".join(f"{k}={v}" for k, v in (op.get("output") or {}).items())

        if level == "simplified":
            explanation = (
                f"In simple terms, {gate} ({op_id}) takes {inputs_str} and produces {output_str}. "
                f"Rule check: {expr}."
            )
        else:
            explanation = (
                f"At {stage}, {gate} operation '{op_id}' evaluates {inputs_str} to produce {output_str} ({expr})."
            )

        return {
            "explanation": explanation,
            "hint": f"Focus on how {gate} transforms {inputs_str} into {output_str}.",
            "followUpQuestion": f"If one input to {op_id} flipped, how would {output_str} change?",
        }


class GeminiTeachingProvider:
    name = "gemini"

    def __init__(self, settings: AISettings) -> None:
        self.settings = settings

    def generate_explanation(self, payload: dict[str, Any]) -> dict[str, str]:
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self.settings.model}:generateContent?key={self.settings.api_key}"
        )
        prompt = (
            "You are a digital logic tutor. Explain ONLY the given verified operation without "
            "changing any signal values. Return JSON with keys: explanation, hint, followUpQuestion.\n"
            f"Circuit: {payload['circuitName']} ({payload['circuitId']})\n"
            f"Level: {payload.get('level', 'standard')}\n"
            f"Operation: {json.dumps(payload['operation'])}\n"
        )
        with httpx.Client(timeout=self.settings.timeout_seconds) as client:
            resp = client.post(
                url,
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"responseMimeType": "application/json"},
                },
            )
            resp.raise_for_status()
            data = resp.json()
            text = data["candidates"][0]["content"]["parts"][0]["text"]
            parsed = json.loads(text)
            return {
                "explanation": str(parsed["explanation"]),
                "hint": str(parsed["hint"]),
                "followUpQuestion": str(parsed["followUpQuestion"]),
            }


class OpenAITeachingProvider:
    name = "openai"

    def __init__(self, settings: AISettings) -> None:
        self.settings = settings

    def generate_explanation(self, payload: dict[str, Any]) -> dict[str, str]:
        prompt = (
            "You are a digital logic tutor. Explain ONLY the given verified operation without "
            "changing any signal values. Return JSON with keys: explanation, hint, followUpQuestion.\n"
            f"Circuit: {payload['circuitName']} ({payload['circuitId']})\n"
            f"Level: {payload.get('level', 'standard')}\n"
            f"Operation: {json.dumps(payload['operation'])}\n"
        )
        with httpx.Client(timeout=self.settings.timeout_seconds) as client:
            resp = client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {self.settings.api_key}"},
                json={
                    "model": self.settings.model,
                    "response_format": {"type": "json_object"},
                    "messages": [{"role": "user", "content": prompt}],
                },
            )
            resp.raise_for_status()
            data = resp.json()
            text = data["choices"][0]["message"]["content"]
            parsed = json.loads(text)
            return {
                "explanation": str(parsed["explanation"]),
                "hint": str(parsed["hint"]),
                "followUpQuestion": str(parsed["followUpQuestion"]),
            }


_REQUEST_TIMESTAMPS: deque[float] = deque()
_FALLBACK_PROVIDER = DeterministicFallbackProvider()


def _check_rate_limit(max_rpm: int) -> bool:
    now = time.monotonic()
    while _REQUEST_TIMESTAMPS and now - _REQUEST_TIMESTAMPS[0] > 60.0:
        _REQUEST_TIMESTAMPS.popleft()
    if len(_REQUEST_TIMESTAMPS) >= max_rpm:
        return False
    _REQUEST_TIMESTAMPS.append(now)
    return True


def explain_operation_with_ai(
    payload: dict[str, Any],
    settings: AISettings | None = None,
) -> dict[str, Any]:
    cfg = settings or get_ai_settings()

    if cfg.provider in ("none", "", "deterministic"):
        content = _FALLBACK_PROVIDER.generate_explanation(payload)
        return {
            **content,
            "source": "deterministic-fallback",
            "provider": "deterministic",
            "fallbackReason": "AI provider is not enabled; using deterministic template.",
        }

    if not cfg.api_key:
        content = _FALLBACK_PROVIDER.generate_explanation(payload)
        return {
            **content,
            "source": "deterministic-fallback",
            "provider": cfg.provider,
            "fallbackReason": "AI API key is not configured; using deterministic fallback.",
        }

    if not _check_rate_limit(cfg.max_requests_per_minute):
        content = _FALLBACK_PROVIDER.generate_explanation(payload)
        return {
            **content,
            "source": "deterministic-fallback",
            "provider": cfg.provider,
            "fallbackReason": "AI request rate limit reached; using deterministic fallback.",
        }

    provider: AITeachingProvider | None = None
    if cfg.provider == "gemini":
        provider = GeminiTeachingProvider(cfg)
    elif cfg.provider == "openai":
        provider = OpenAITeachingProvider(cfg)

    if provider is None:
        content = _FALLBACK_PROVIDER.generate_explanation(payload)
        return {
            **content,
            "source": "deterministic-fallback",
            "provider": cfg.provider,
            "fallbackReason": f"Unsupported AI provider '{cfg.provider}'; using deterministic fallback.",
        }

    try:
        content = provider.generate_explanation(payload)
        return {
            **content,
            "source": "ai",
            "provider": provider.name,
            "fallbackReason": None,
        }
    except Exception:
        content = _FALLBACK_PROVIDER.generate_explanation(payload)
        return {
            **content,
            "source": "deterministic-fallback",
            "provider": provider.name,
            "fallbackReason": "AI provider request failed or timed out; using deterministic fallback.",
        }
