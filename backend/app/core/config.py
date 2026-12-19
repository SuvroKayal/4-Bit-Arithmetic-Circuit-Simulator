import os
import sys
from dataclasses import dataclass
from pathlib import Path

_ENV_LOADED = False


def load_backend_env(force: bool = False) -> None:
    """Load key=value pairs from backend/.env or repo .env without overwriting env vars."""
    global _ENV_LOADED
    if _ENV_LOADED and not force:
        return
    if not force and ("pytest" in sys.modules or os.getenv("PYTEST_CURRENT_TEST")):
        return
    _ENV_LOADED = True

    backend_dir = Path(__file__).resolve().parents[2]
    candidates = [backend_dir / ".env", backend_dir.parent / ".env"]
    for env_path in candidates:
        if not env_path.is_file():
            continue
        try:
            for raw_line in env_path.read_text(encoding="utf-8").splitlines():
                line = raw_line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, value = line.split("=", 1)
                key = key.strip()
                value = value.strip().strip('"').strip("'")
                if key and key not in os.environ:
                    os.environ[key] = value
        except OSError:
            continue


@dataclass(frozen=True)
class AISettings:
    provider: str
    api_key: str
    model: str
    timeout_seconds: float
    max_requests_per_minute: int


def get_ai_settings() -> AISettings:
    load_backend_env()
    provider = os.getenv("LUMEN_AI_PROVIDER", "none").strip().lower()
    api_key = os.getenv("LUMEN_AI_API_KEY", "").strip()
    if not api_key and provider == "gemini":
        api_key = os.getenv("GEMINI_API_KEY", "").strip()
    model = os.getenv("LUMEN_AI_MODEL", "gemini-3.5-flash-lite").strip()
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


DEFAULT_CORS_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]


def get_cors_origins() -> list[str]:
    raw = os.getenv("LUMEN_CORS_ORIGINS", "").strip()
    if not raw:
        return list(DEFAULT_CORS_ORIGINS)

    origins = [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]
    # Never allow unrestricted wildcard origins.
    filtered = [origin for origin in origins if origin != "*"]
    return filtered or list(DEFAULT_CORS_ORIGINS)


@dataclass(frozen=True)
class RateLimitSettings:
    enabled: bool
    max_requests: int
    window_seconds: int
    storage: str
    db_path: str
    trusted_proxies: tuple[str, ...]
    fail_closed: bool


def get_rate_limit_settings() -> RateLimitSettings:
    enabled_raw = os.getenv("LUMEN_RATE_LIMIT_ENABLED", "true").strip().lower()
    enabled = enabled_raw not in ("0", "false", "no", "off")

    try:
        max_requests = max(1, int(os.getenv("LUMEN_RATE_LIMIT_MAX_REQUESTS", "30")))
    except ValueError:
        max_requests = 30

    try:
        window_seconds = max(1, int(os.getenv("LUMEN_RATE_LIMIT_WINDOW_SECONDS", "60")))
    except ValueError:
        window_seconds = 60

    storage = os.getenv("LUMEN_RATE_LIMIT_STORAGE", "memory").strip().lower()
    if storage not in ("memory", "sqlite"):
        storage = "memory"

    db_path = os.getenv("LUMEN_RATE_LIMIT_DB_PATH", ".lumen_ratelimit.db").strip() or ".lumen_ratelimit.db"
    proxies_raw = os.getenv("LUMEN_TRUSTED_PROXIES", "").strip()
    trusted_proxies = tuple(p.strip() for p in proxies_raw.split(",") if p.strip())

    fail_closed_raw = os.getenv("LUMEN_RATE_LIMIT_FAIL_CLOSED", "true").strip().lower()
    fail_closed = fail_closed_raw not in ("0", "false", "no", "off")

    return RateLimitSettings(
        enabled=enabled,
        max_requests=max_requests,
        window_seconds=window_seconds,
        storage=storage,
        db_path=db_path,
        trusted_proxies=trusted_proxies,
        fail_closed=fail_closed,
    )


@dataclass(frozen=True)
class FeedbackSettings:
    storage: str
    db_path: str
    supabase_url: str
    supabase_service_role_key: str


def get_feedback_settings() -> FeedbackSettings:
    storage = os.getenv("LUMEN_FEEDBACK_STORAGE", "sqlite").strip().lower()
    if storage not in ("sqlite", "supabase"):
        storage = "sqlite"

    db_path = os.getenv("LUMEN_FEEDBACK_DB_PATH", ".lumen_feedback.db").strip() or ".lumen_feedback.db"
    supabase_url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    supabase_service_role_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()

    return FeedbackSettings(
        storage=storage,
        db_path=db_path,
        supabase_url=supabase_url,
        supabase_service_role_key=supabase_service_role_key,
    )


@dataclass(frozen=True)
class AuthSettings:
    google_client_id: str
    session_secret: str
    session_ttl_seconds: int
    cookie_name: str
    cookie_secure: bool
    google_jwks_url: str
    google_issuers: tuple[str, ...]
    supabase_url: str
    jwt_secret: str
    jwt_issuer: str
    jwt_audience: str
    permitted_algorithms: tuple[str, ...]
    jwks_url: str


def get_auth_settings() -> AuthSettings:
    load_backend_env()
    google_client_id = (os.getenv("GOOGLE_CLIENT_ID") or os.getenv("VITE_GOOGLE_CLIENT_ID") or "").strip()
    session_secret = (os.getenv("LUMEN_AUTH_SECRET") or os.getenv("SUPABASE_JWT_SECRET") or "").strip()
    try:
        session_ttl = max(300, min(604800, int(os.getenv("LUMEN_SESSION_TTL_SECONDS", "86400"))))
    except ValueError:
        session_ttl = 86400
    cookie_name = os.getenv("LUMEN_SESSION_COOKIE_NAME", "lumen_session").strip() or "lumen_session"
    cookie_secure = os.getenv("LUMEN_COOKIE_SECURE", "false").strip().lower() in ("1", "true", "yes", "on")
    google_jwks_url = (
        os.getenv("LUMEN_GOOGLE_JWKS_URL") or "https://www.googleapis.com/oauth2/v3/certs"
    ).strip()

    supabase_url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    jwt_secret = os.getenv("SUPABASE_JWT_SECRET", "").strip()
    jwt_issuer = os.getenv("LUMEN_JWT_ISSUER", "").strip()
    if not jwt_issuer and supabase_url:
        jwt_issuer = f"{supabase_url}/auth/v1"
    jwt_audience = os.getenv("LUMEN_JWT_AUDIENCE", "authenticated").strip()
    raw_algs = os.getenv("LUMEN_JWT_ALGORITHMS", "ES256,RS256,HS256").strip()
    permitted = tuple(
        alg.strip().upper()
        for alg in raw_algs.split(",")
        if alg.strip() and alg.strip().upper() != "NONE"
    ) or ("ES256", "RS256", "HS256")
    jwks_url = os.getenv("LUMEN_JWKS_URL", "").strip()
    if not jwks_url and supabase_url:
        jwks_url = f"{supabase_url}/auth/v1/.well-known/jwks.json"

    return AuthSettings(
        google_client_id=google_client_id,
        session_secret=session_secret,
        session_ttl_seconds=session_ttl,
        cookie_name=cookie_name,
        cookie_secure=cookie_secure,
        google_jwks_url=google_jwks_url,
        google_issuers=("https://accounts.google.com", "accounts.google.com"),
        supabase_url=supabase_url,
        jwt_secret=jwt_secret,
        jwt_issuer=jwt_issuer,
        jwt_audience=jwt_audience,
        permitted_algorithms=permitted,
        jwks_url=jwks_url,
    )


@dataclass(frozen=True)
class MongoSettings:
    uri: str
    db_name: str
    timeout_ms: int


def get_mongo_settings() -> MongoSettings:
    load_backend_env()
    uri = (os.getenv("MONGODB_URI") or os.getenv("LUMEN_MONGODB_URI") or "").strip()
    db_name = (os.getenv("MONGODB_DB_NAME") or "lumen").strip() or "lumen"
    try:
        timeout_ms = max(1000, min(30000, int(os.getenv("MONGODB_TIMEOUT_MS", "5000"))))
    except ValueError:
        timeout_ms = 5000
    return MongoSettings(uri=uri, db_name=db_name, timeout_ms=timeout_ms)


@dataclass(frozen=True)
class LearningSettings:
    storage: str
    db_path: str
    supabase_url: str
    supabase_service_role_key: str


def get_learning_settings() -> LearningSettings:
    storage = os.getenv("LUMEN_LEARNING_STORAGE", "sqlite").strip().lower()
    if storage not in ("sqlite", "supabase"):
        storage = "sqlite"
    db_path = os.getenv("LUMEN_LEARNING_DB_PATH", ".lumen_learning.db").strip() or ".lumen_learning.db"
    supabase_url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    supabase_service_role_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
    return LearningSettings(
        storage=storage,
        db_path=db_path,
        supabase_url=supabase_url,
        supabase_service_role_key=supabase_service_role_key,
    )


@dataclass(frozen=True)
class CacheSettings:
    enabled: bool
    storage: str
    db_path: str
    ttl_seconds: int
    max_entries: int
    prompt_version: str


def get_cache_settings() -> CacheSettings:
    enabled_raw = os.getenv("LUMEN_AI_CACHE_ENABLED", "true").strip().lower()
    enabled = enabled_raw not in ("0", "false", "no", "off")

    storage = os.getenv("LUMEN_AI_CACHE_STORAGE", "sqlite").strip().lower()
    if storage not in ("sqlite", "memory"):
        storage = "sqlite"

    db_path = os.getenv("LUMEN_AI_CACHE_DB_PATH", ".lumen_ai_cache.db").strip() or ".lumen_ai_cache.db"

    try:
        ttl_seconds = max(1, int(os.getenv("LUMEN_AI_CACHE_TTL_SECONDS", "3600")))
    except ValueError:
        ttl_seconds = 3600

    try:
        max_entries = max(10, int(os.getenv("LUMEN_AI_CACHE_MAX_ENTRIES", "500")))
    except ValueError:
        max_entries = 500

    prompt_version = os.getenv("LUMEN_AI_PROMPT_VERSION", "v1").strip() or "v1"

    return CacheSettings(
        enabled=enabled,
        storage=storage,
        db_path=db_path,
        ttl_seconds=ttl_seconds,
        max_entries=max_entries,
        prompt_version=prompt_version,
    )


@dataclass(frozen=True)
class SuggestionSettings:
    storage: str
    db_path: str


def get_suggestion_settings() -> SuggestionSettings:
    storage = os.getenv("LUMEN_SUGGESTION_STORAGE", "sqlite").strip().lower()
    if storage not in ("sqlite",):
        storage = "sqlite"
    db_path = os.getenv("LUMEN_SUGGESTION_DB_PATH", ".lumen_suggestions.db").strip() or ".lumen_suggestions.db"
    return SuggestionSettings(storage=storage, db_path=db_path)


@dataclass(frozen=True)
class MonitoringSettings:
    dsn: str
    environment: str
    enabled: bool
    traces_sample_rate: float


def get_monitoring_settings() -> MonitoringSettings:
    dsn = os.getenv("LUMEN_SENTRY_DSN", "").strip()
    environment = os.getenv("LUMEN_ENV", "development").strip().lower() or "development"
    enabled_raw = os.getenv("LUMEN_SENTRY_ENABLED", "true").strip().lower()
    enabled = bool(dsn) and enabled_raw not in ("0", "false", "no", "off")
    try:
        rate = max(0.0, min(1.0, float(os.getenv("LUMEN_SENTRY_TRACES_SAMPLE_RATE", "0.0"))))
    except ValueError:
        rate = 0.0
    return MonitoringSettings(
        dsn=dsn,
        environment=environment,
        enabled=enabled,
        traces_sample_rate=rate,
    )


DEFAULT_TTS_VOICE_DESCRIPTION = (
    "A professional and expressive English-speaking teacher. Clear pronunciation, "
    "warm natural voice, calm confidence, and conversational delivery. Use natural "
    "pauses when explaining technical concepts. Emphasize important technical terms "
    "without sounding robotic."
)


@dataclass(frozen=True)
class TTSSettings:
    enabled: bool
    provider: str
    space_id: str
    api_name: str
    language: str
    voice_description: str
    max_text_length: int
    timeout_seconds: float
    hf_token: str
    require_auth: bool
    cache_max_entries: int


def get_tts_settings() -> TTSSettings:
    load_backend_env()
    enabled_raw = (os.getenv("TTS_ENABLED") or os.getenv("LUMEN_TTS_ENABLED") or "false").strip().lower()
    enabled = enabled_raw in ("1", "true", "yes", "on")
    provider = (os.getenv("TTS_PROVIDER") or os.getenv("LUMEN_TTS_PROVIDER") or "qwen3").strip().lower()
    space_id = (os.getenv("TTS_SPACE_ID") or os.getenv("LUMEN_TTS_SPACE_ID") or "Qwen/Qwen3-TTS").strip()
    api_name = (os.getenv("TTS_API_NAME") or os.getenv("LUMEN_TTS_API_NAME") or "/generate_voice_design").strip()
    language = (os.getenv("TTS_LANGUAGE") or os.getenv("LUMEN_TTS_LANGUAGE") or "English").strip() or "English"
    voice_description = (
        os.getenv("TTS_VOICE_DESCRIPTION")
        or os.getenv("LUMEN_TTS_VOICE_DESCRIPTION")
        or DEFAULT_TTS_VOICE_DESCRIPTION
    ).strip() or DEFAULT_TTS_VOICE_DESCRIPTION
    hf_token = (
        os.getenv("TTS_HF_TOKEN")
        or os.getenv("LUMEN_TTS_SERVICE_TOKEN")
        or os.getenv("TTS_SERVICE_TOKEN")
        or ""
    ).strip()
    try:
        timeout = max(5.0, min(120.0, float(os.getenv("TTS_TIMEOUT") or os.getenv("LUMEN_TTS_TIMEOUT_SECONDS") or "90.0")))
    except ValueError:
        timeout = 90.0
    try:
        max_len = max(100, min(4000, int(os.getenv("TTS_MAX_TEXT_LENGTH") or os.getenv("LUMEN_TTS_MAX_TEXT_LENGTH") or "1200")))
    except ValueError:
        max_len = 1200
    try:
        cache_max = max(0, min(100, int(os.getenv("TTS_CACHE_MAX_ENTRIES") or "32")))
    except ValueError:
        cache_max = 32
    require_auth_raw = os.getenv("LUMEN_TTS_REQUIRE_AUTH", "false").strip().lower()
    require_auth = require_auth_raw in ("1", "true", "yes", "on")

    return TTSSettings(
        enabled=enabled,
        provider=provider,
        space_id=space_id,
        api_name=api_name,
        language=language,
        voice_description=voice_description,
        max_text_length=max_len,
        timeout_seconds=timeout,
        hf_token=hf_token,
        require_auth=require_auth,
        cache_max_entries=cache_max,
    )
