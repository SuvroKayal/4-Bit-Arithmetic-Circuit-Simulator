from dataclasses import dataclass
from typing import Protocol

import httpx

from app.core.config import TTSSettings, get_tts_settings

MAX_AUDIO_BYTES = 5 * 1024 * 1024  # 5 MB safety cap to prevent unbounded memory/audio payloads


class TTSServiceError(Exception):
    """Base error for external TTS synthesis failures."""


class TTSNotConfiguredError(TTSServiceError):
    """Raised when external TTS is disabled or missing service configuration."""


class TTSUnavailableError(TTSServiceError):
    """Raised when the external TTS provider fails or returns an invalid audio payload."""


class TTSTimeoutError(TTSServiceError):
    """Raised when the external TTS provider times out."""


@dataclass(frozen=True)
class TTSAudioResult:
    audio_bytes: bytes
    content_type: str
    provider: str


class TTSProvider(Protocol):
    name: str

    def synthesize(
        self,
        text: str,
        *,
        language: str,
        voice: str,
        style: str,
    ) -> TTSAudioResult:
        ...


class Qwen3TTSProvider:
    """Adapter for an external Qwen3-TTS HTTP speech-synthesis service."""

    name = "qwen3"

    def __init__(self, settings: TTSSettings) -> None:
        self.settings = settings

    def synthesize(
        self,
        text: str,
        *,
        language: str,
        voice: str,
        style: str,
    ) -> TTSAudioResult:
        if not self.settings.service_url:
            raise TTSNotConfiguredError("External TTS service URL is not configured.")

        headers: dict[str, str] = {"Content-Type": "application/json"}
        if self.settings.service_token:
            headers["Authorization"] = f"Bearer {self.settings.service_token}"

        payload = {
            "text": text,
            "language": language,
            "voice": voice,
            "style": style,
        }

        try:
            with httpx.Client(timeout=self.settings.timeout_seconds) as client:
                resp = client.post(
                    self.settings.service_url,
                    headers=headers,
                    json=payload,
                )
                resp.raise_for_status()
        except (httpx.TimeoutException, TimeoutError) as exc:
            raise TTSTimeoutError("External TTS service timed out.") from exc
        except httpx.HTTPStatusError as exc:
            status = exc.response.status_code if exc.response is not None else 0
            if status in (401, 403):
                raise TTSUnavailableError("External TTS authentication failed.") from exc
            raise TTSUnavailableError("External TTS service returned an error.") from exc
        except httpx.HTTPError as exc:
            raise TTSUnavailableError("External TTS service is unreachable.") from exc

        audio_bytes = resp.content or b""
        if not audio_bytes:
            raise TTSUnavailableError("External TTS service returned empty audio.")
        if len(audio_bytes) > MAX_AUDIO_BYTES:
            raise TTSUnavailableError("External TTS audio response exceeded maximum allowed size.")

        content_type = (resp.headers.get("content-type") or "audio/wav").split(";")[0].strip().lower()
        if not content_type.startswith("audio/"):
            raise TTSUnavailableError("External TTS service did not return an audio content type.")

        return TTSAudioResult(
            audio_bytes=audio_bytes,
            content_type=content_type,
            provider=self.name,
        )


def get_tts_provider(settings: TTSSettings) -> TTSProvider:
    if settings.provider == "qwen3":
        return Qwen3TTSProvider(settings)
    raise TTSNotConfiguredError(f"Unsupported TTS provider '{settings.provider}'.")


def synthesize_speech(
    text: str,
    *,
    language: str = "en",
    voice: str = "configured_voice",
    style: str = "warm_teacher",
    settings: TTSSettings | None = None,
) -> TTSAudioResult:
    cfg = settings or get_tts_settings()
    if not cfg.enabled:
        raise TTSNotConfiguredError("Expressive TTS is currently disabled.")
    if not cfg.service_url:
        raise TTSNotConfiguredError("Expressive TTS service URL is not configured.")

    cleaned = text.strip()
    if not cleaned:
        raise ValueError("Text for speech synthesis must not be empty.")
    if len(cleaned) > cfg.max_text_length:
        raise ValueError(f"Text exceeds maximum length of {cfg.max_text_length} characters.")

    provider = get_tts_provider(cfg)
    return provider.synthesize(
        cleaned,
        language=language,
        voice=voice,
        style=style,
    )
