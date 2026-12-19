import hashlib
import tempfile
import threading
from collections import OrderedDict
from concurrent.futures import TimeoutError as FuturesTimeoutError
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

from gradio_client import Client

from app.core.config import TTSSettings, get_tts_settings

MAX_AUDIO_BYTES = 5 * 1024 * 1024  # 5 MB safety cap

_MIME_BY_EXT = {
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".flac": "audio/flac",
}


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

    def synthesize(self, text: str) -> TTSAudioResult:
        ...


_CACHE_LOCK = threading.Lock()
_AUDIO_CACHE: OrderedDict[str, TTSAudioResult] = OrderedDict()


def clear_tts_cache() -> None:
    with _CACHE_LOCK:
        _AUDIO_CACHE.clear()


def _build_tts_cache_key(text: str, settings: TTSSettings) -> str:
    raw = "|".join(
        [
            settings.provider,
            settings.space_id,
            settings.api_name,
            settings.language,
            settings.voice_description,
            text,
        ]
    )
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


class Qwen3TTSProvider:
    """Adapter for the hosted Hugging Face Qwen/Qwen3-TTS Gradio Space."""

    name = "qwen3"

    def __init__(self, settings: TTSSettings) -> None:
        self.settings = settings

    def synthesize(self, text: str) -> TTSAudioResult:
        if not self.settings.space_id or not self.settings.api_name:
            raise TTSNotConfiguredError("Qwen3-TTS Space configuration is incomplete.")

        with tempfile.TemporaryDirectory(prefix="lumen_tts_") as tmp_dir:
            returned_path: Path | None = None
            try:
                client = Client(
                    self.settings.space_id,
                    token=self.settings.hf_token or None,
                    download_files=tmp_dir,
                    verbose=False,
                    analytics_enabled=False,
                )
                job = client.submit(
                    text=text,
                    language=self.settings.language,
                    voice_description=self.settings.voice_description,
                    api_name=self.settings.api_name,
                )
                result = job.result(timeout=self.settings.timeout_seconds)
            except (FuturesTimeoutError, TimeoutError) as exc:
                raise TTSTimeoutError("Expressive TTS generation timed out.") from exc
            except Exception as exc:
                msg = str(exc).lower()
                if "quota" in msg or "zerogpu" in msg:
                    raise TTSUnavailableError("Expressive TTS ZeroGPU quota or queue is currently busy.") from exc
                raise TTSUnavailableError("Expressive TTS provider is temporarily unavailable.") from exc

            if not isinstance(result, (tuple, list)) or len(result) < 1 or not result[0]:
                raise TTSUnavailableError("Expressive TTS provider did not return an audio file.")

            try:
                returned_path = Path(str(result[0])).resolve()
                if not returned_path.is_file():
                    raise TTSUnavailableError("Generated audio file could not be read.")
                audio_bytes = returned_path.read_bytes()
            except TTSServiceError:
                raise
            except OSError as exc:
                raise TTSUnavailableError("Failed to read generated audio file.") from exc
            finally:
                if returned_path is not None:
                    try:
                        returned_path.unlink(missing_ok=True)
                    except OSError:
                        pass

            if not audio_bytes:
                raise TTSUnavailableError("Expressive TTS provider returned empty audio.")
            if len(audio_bytes) > MAX_AUDIO_BYTES:
                raise TTSUnavailableError("Expressive TTS audio exceeded maximum allowed size.")

            ext = returned_path.suffix.lower()
            content_type = _MIME_BY_EXT.get(ext, "audio/wav")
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
    settings: TTSSettings | None = None,
) -> TTSAudioResult:
    cfg = settings or get_tts_settings()
    if not cfg.enabled:
        raise TTSNotConfiguredError("Expressive TTS is currently disabled.")
    if not cfg.space_id:
        raise TTSNotConfiguredError("Expressive TTS Space ID is not configured.")

    cleaned = text.strip()
    if not cleaned:
        raise ValueError("Text for speech synthesis must not be empty.")
    if len(cleaned) > cfg.max_text_length:
        raise ValueError(f"Text exceeds maximum length of {cfg.max_text_length} characters.")

    cache_key = _build_tts_cache_key(cleaned, cfg)
    if cfg.cache_max_entries > 0:
        with _CACHE_LOCK:
            cached = _AUDIO_CACHE.get(cache_key)
            if cached is not None:
                _AUDIO_CACHE.move_to_end(cache_key)
                return cached

    provider = get_tts_provider(cfg)
    result = provider.synthesize(cleaned)

    if cfg.cache_max_entries > 0:
        with _CACHE_LOCK:
            _AUDIO_CACHE[cache_key] = result
            _AUDIO_CACHE.move_to_end(cache_key)
            while len(_AUDIO_CACHE) > cfg.cache_max_entries:
                _AUDIO_CACHE.popitem(last=False)

    return result
