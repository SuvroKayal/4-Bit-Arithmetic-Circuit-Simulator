import json
import re
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse
from uuid import uuid4

import httpx
from fastapi import Request

from app.core.config import MonitoringSettings, get_monitoring_settings

_SENSITIVE_KEY_PARTS = (
    "authorization",
    "cookie",
    "x-goog-api-key",
    "apikey",
    "api_key",
    "password",
    "secret",
    "token",
    "service_role",
    "studentcontext",
    "adaptivecontext",
    "learningrecords",
)

_SECRET_TEXT_PATTERNS = (
    re.compile(r"Bearer\s+[A-Za-z0-9\-._~+/]+=*", re.IGNORECASE),
    re.compile(r"AIza[0-9A-Za-z\-_]{10,}"),
    re.compile(r"sk-[0-9A-Za-z\-_]{10,}"),
)


def scrub_text(value: str) -> str:
    cleaned = value
    for pattern in _SECRET_TEXT_PATTERNS:
        cleaned = pattern.sub("[REDACTED]", cleaned)
    return cleaned


def scrub_sensitive_data(data: Any) -> Any:
    if isinstance(data, dict):
        out = {}
        for k, v in data.items():
            key_lower = str(k).lower()
            if any(part in key_lower for part in _SENSITIVE_KEY_PARTS):
                out[k] = "[REDACTED]"
            else:
                out[k] = scrub_sensitive_data(v)
        return out
    if isinstance(data, list):
        return [scrub_sensitive_data(item) for item in data]
    if isinstance(data, str):
        return scrub_text(data)
    return data


def _parse_sentry_dsn(dsn: str) -> tuple[str, str] | None:
    try:
        parsed = urlparse(dsn)
        if not parsed.scheme or not parsed.netloc or not parsed.username:
            return None
        project_id = parsed.path.strip("/").split("/")[-1]
        if not project_id:
            return None
        host = parsed.hostname
        port = f":{parsed.port}" if parsed.port else ""
        endpoint = f"{parsed.scheme}://{host}{port}/api/{project_id}/envelope/"
        return endpoint, parsed.username
    except Exception:
        return None


def build_sentry_event(
    exc: Exception,
    *,
    environment: str,
    request: Request | None = None,
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    event_id = uuid4().hex
    req_info: dict[str, Any] = {}
    if request is not None:
        req_info = {
            "method": request.method,
            "url": f"{request.url.scheme}://{request.url.netloc}{request.url.path}",
            "headers": scrub_sensitive_data(dict(request.headers)),
        }

    return {
        "event_id": event_id,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "level": "error",
        "platform": "python",
        "environment": environment,
        "exception": {
            "values": [
                {
                    "type": type(exc).__name__,
                    "value": scrub_text(str(exc)),
                }
            ]
        },
        "request": req_info,
        "extra": scrub_sensitive_data(extra or {}),
    }


def send_sentry_event(event: dict[str, Any], settings: MonitoringSettings) -> bool:
    if not settings.enabled:
        return False
    parsed = _parse_sentry_dsn(settings.dsn)
    if not parsed:
        return False
    endpoint, public_key = parsed
    envelope = "\n".join(
        [
            json.dumps({"event_id": event["event_id"], "dsn": settings.dsn}),
            json.dumps({"type": "event"}),
            json.dumps(event),
        ]
    )
    try:
        with httpx.Client(timeout=2.0) as client:
            resp = client.post(
                endpoint,
                content=envelope,
                headers={
                    "Content-Type": "application/x-sentry-envelope",
                    "X-Sentry-Auth": f"Sentry sentry_version=7, sentry_key={public_key}",
                },
            )
            return 200 <= resp.status_code < 300
    except Exception:
        return False


def capture_backend_exception(
    exc: Exception,
    *,
    request: Request | None = None,
    extra: dict[str, Any] | None = None,
    settings: MonitoringSettings | None = None,
) -> bool:
    cfg = settings or get_monitoring_settings()
    if not cfg.enabled:
        return False
    try:
        event = build_sentry_event(exc, environment=cfg.environment, request=request, extra=extra)
        return send_sentry_event(event, cfg)
    except Exception:
        return False
