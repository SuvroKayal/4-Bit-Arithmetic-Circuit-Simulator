const SENSITIVE_KEYS = ['authorization', 'token', 'password', 'apikey', 'api_key', 'secret', 'studentcontext'];

export function getMonitoringConfig(env = import.meta.env) {
  const dsn = (env?.VITE_SENTRY_DSN || '').trim();
  const environment = (env?.VITE_APP_ENV || env?.MODE || 'development').trim().toLowerCase();
  const enabledFlag = (env?.VITE_SENTRY_ENABLED ?? 'true').toString().trim().toLowerCase();
  const enabled = Boolean(dsn) && !['0', 'false', 'no', 'off'].includes(enabledFlag);
  return { dsn, environment, enabled };
}

export function scrubSensitiveString(text) {
  if (typeof text !== 'string') return '';
  return text
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/#access_token=[^&\s]+/gi, '#access_token=[REDACTED]')
    .replace(/access_token=[^&\s]+/gi, 'access_token=[REDACTED]')
    .replace(/AIza[0-9A-Za-z\-_]{10,}/g, '[REDACTED]');
}

export function scrubEventData(value) {
  if (Array.isArray(value)) return value.map(scrubEventData);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      const lower = k.toLowerCase();
      out[k] = SENSITIVE_KEYS.some((part) => lower.includes(part)) ? '[REDACTED]' : scrubEventData(v);
    }
    return out;
  }
  if (typeof value === 'string') return scrubSensitiveString(value);
  return value;
}

function parseDsn(dsn) {
  try {
    const parsed = new URL(dsn);
    const projectId = parsed.pathname.replace(/^\/+|\/+$/g, '').split('/').pop();
    if (!parsed.username || !projectId) return null;
    return {
      endpoint: `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/`,
      publicKey: parsed.username,
    };
  } catch {
    return null;
  }
}

export async function captureFrontendException(error, extra = {}, env = import.meta.env) {
  const cfg = getMonitoringConfig(env);
  if (!cfg.enabled) return false;

  // Never flood monitoring with expected 4xx validation or auth user errors.
  if (error?.status >= 400 && error?.status < 500) return false;
  if (error?.name === 'AbortError') return false;

  const parsed = parseDsn(cfg.dsn);
  if (!parsed) return false;

  const eventId =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(16)}0000000000000000`;

  const event = {
    event_id: eventId,
    timestamp: new Date().toISOString(),
    level: 'error',
    platform: 'javascript',
    environment: cfg.environment,
    exception: {
      values: [
        {
          type: error?.name || 'Error',
          value: scrubSensitiveString(error?.message || String(error)),
        },
      ],
    },
    request: {
      url: typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '',
    },
    extra: scrubEventData(extra),
  };

  const envelope = [
    JSON.stringify({ event_id: eventId, dsn: cfg.dsn }),
    JSON.stringify({ type: 'event' }),
    JSON.stringify(event),
  ].join('\n');

  try {
    const resp = await fetch(parsed.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${parsed.publicKey}`,
      },
      body: envelope,
    });
    return resp.ok;
  } catch {
    return false;
  }
}

let initialized = false;
export function initFrontendMonitoring(env = import.meta.env) {
  if (initialized || typeof window === 'undefined') return;
  const cfg = getMonitoringConfig(env);
  if (!cfg.enabled) return;
  initialized = true;
  window.addEventListener('error', (event) => {
    captureFrontendException(event.error || new Error(event.message || 'Window error'), {}, env);
  });
  window.addEventListener('unhandledrejection', (event) => {
    const err = event.reason instanceof Error ? event.reason : new Error(String(event.reason || 'Unhandled rejection'));
    captureFrontendException(err, {}, env);
  });
}
