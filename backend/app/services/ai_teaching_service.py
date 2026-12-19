import json
import time
from collections import deque
from typing import Any, Protocol

import httpx

from app.core.config import AISettings, get_ai_settings, get_cache_settings
from app.services.explanation_cache import (
    build_explanation_cache_key,
    get_explanation_cache,
    is_personalized_payload,
)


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
                f"In simple terms, {gate} ({op_id}) takes {inputs_str or 'no inputs'} and produces {output_str or '0'}. "
                f"Rule check: {expr}."
            )
        elif level == "technical":
            seq_note = " (clocked/sequential transition)" if op.get("sequential") else ""
            explanation = (
                f"Technical trace at {stage}{seq_note}: {gate} '{op_id}' evaluates [{inputs_str or 'none'}] "
                f"producing [{output_str or 'none'}] under rule: {expr}."
            )
        else:
            explanation = (
                f"At {stage}, {gate} operation '{op_id}' evaluates {inputs_str or 'none'} to produce {output_str or 'none'} ({expr})."
            )

        adaptive = payload.get("adaptiveContext") or {}
        repeated = adaptive.get("repeatedMistakes") or []
        misc_note = (
            f" Watch out for recurring pattern: {', '.join(repeated)}."
            if repeated
            else ""
        )
        question = str(payload.get("question") or "").strip()
        question_note = f" Regarding your question ('{question}'): verify how {inputs_str} drives {output_str}." if question else ""
        student_answer = str(payload.get("studentAnswer") or "").strip()
        answer_note = (
            f" Compare your answer ('{student_answer}') directly against the verified output ({output_str}); "
            "do not assume correctness unless they match."
            if student_answer
            else ""
        )

        return {
            "explanation": explanation + misc_note + question_note + answer_note,
            "hint": f"Focus on how {gate} transforms {inputs_str} into {output_str}.",
            "followUpQuestion": f"If one input to {op_id} flipped, how would {output_str} change?",
        }


def _build_teaching_prompt(payload: dict[str, Any]) -> str:
    adaptive_line = (
        f"Adaptive Context (anonymized evidence): {json.dumps(payload['adaptiveContext'])}\n"
        if payload.get("adaptiveContext")
        else ""
    )
    question_line = (
        f"Student Question: {payload['question']}\n"
        if payload.get("question")
        else ""
    )
    answer_line = (
        f"Student Answer (evaluate honestly against Verified Outputs; never praise an incorrect answer): {payload['studentAnswer']}\n"
        if payload.get("studentAnswer")
        else ""
    )
    history = payload.get("history") or []
    history_line = (
        f"Recent Conversation History: {json.dumps(history[-6:])}\n"
        if history
        else ""
    )
    objective_line = (
        f"Learning Objective: {payload['learningObjective']}\n"
        if payload.get("learningObjective")
        else ""
    )
    sim_version_line = (
        f"Simulation Version: {payload['simulationVersion']}\n"
        if payload.get("simulationVersion")
        else ""
    )
    return (
        "You are an honest digital logic tutor. Start with the verified observed result, "
        "explain the digital logic step-by-step without recalculating or overriding any signal values, "
        "distinguish a single observed mistake from a recurring inferred misconception, and never praise incorrect answers. "
        "Keep explanations clear, concise, and suitable for both reading and spoken voice playback. "
        "Return JSON with keys: explanation, hint, followUpQuestion.\n"
        f"Circuit: {payload['circuitName']} ({payload['circuitId']})\n"
        f"Level: {payload.get('level', 'standard')}\n"
        f"{sim_version_line}"
        f"{objective_line}"
        f"Verified Inputs: {json.dumps(payload.get('inputs', {}))}\n"
        f"Verified Outputs: {json.dumps(payload.get('outputs', {}))}\n"
        f"Operation: {json.dumps(payload['operation'])}\n"
        f"{adaptive_line}"
        f"{history_line}"
        f"{question_line}"
        f"{answer_line}"
    )


class GeminiTeachingProvider:
    name = "gemini"

    def __init__(self, settings: AISettings) -> None:
        self.settings = settings

    def generate_explanation(self, payload: dict[str, Any]) -> dict[str, str]:
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self.settings.model}:generateContent"
        )
        prompt = _build_teaching_prompt(payload)
        with httpx.Client(timeout=self.settings.timeout_seconds) as client:
            resp = client.post(
                url,
                headers={"x-goog-api-key": self.settings.api_key},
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
        prompt = _build_teaching_prompt(payload)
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

    cache_cfg = get_cache_settings()
    can_use_shared_cache = cache_cfg.enabled and not is_personalized_payload(payload)
    cache_key: str | None = None
    cache = None
    if can_use_shared_cache:
        cache_key = build_explanation_cache_key(
            payload,
            provider=provider.name,
            model=cfg.model,
            prompt_version=cache_cfg.prompt_version,
        )
        try:
            cache = get_explanation_cache(cache_cfg)
            cached = cache.get(cache_key)
            if cached:
                return {
                    **cached,
                    "source": "ai",
                    "provider": provider.name,
                    "fallbackReason": None,
                }
        except Exception:
            cache = None

    try:
        content = provider.generate_explanation(payload)
        valid_content = (
            isinstance(content, dict)
            and bool(str(content.get("explanation", "")).strip())
            and bool(str(content.get("hint", "")).strip())
            and bool(str(content.get("followUpQuestion", "")).strip())
        )
        if not valid_content:
            raise ValueError("Incomplete AI response.")
        if can_use_shared_cache and cache is not None and cache_key is not None:
            try:
                cache.set(
                    cache_key,
                    content,
                    ttl_seconds=cache_cfg.ttl_seconds,
                    max_entries=cache_cfg.max_entries,
                )
            except Exception:
                pass
        return {
            **content,
            "source": "ai",
            "provider": provider.name,
            "fallbackReason": None,
        }
    except httpx.HTTPStatusError as exc:
        status = exc.response.status_code if exc.response is not None else 0
        if status in (401, 403):
            reason = "AI authentication failed; using deterministic fallback."
        elif status == 429:
            reason = "AI provider quota or rate limit reached; using deterministic fallback."
        elif status >= 500:
            reason = "AI provider is temporarily unavailable; using deterministic fallback."
        else:
            reason = "AI provider request failed or timed out; using deterministic fallback."
        content = _FALLBACK_PROVIDER.generate_explanation(payload)
        return {
            **content,
            "source": "deterministic-fallback",
            "provider": provider.name,
            "fallbackReason": reason,
        }
    except Exception:
        content = _FALLBACK_PROVIDER.generate_explanation(payload)
        return {
            **content,
            "source": "deterministic-fallback",
            "provider": provider.name,
            "fallbackReason": "AI provider request failed or timed out; using deterministic fallback.",
        }
