import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ErrorBoundary from '../components/common/ErrorBoundary';
import { ApiError } from '../services/api';
import { captureFrontendException, getMonitoringConfig, scrubEventData } from '../services/monitoring';

describe('Frontend Error Monitoring & ErrorBoundary', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('stays disabled when VITE_SENTRY_DSN is unset and skips 4xx validation errors', async () => {
    expect(getMonitoringConfig({}).enabled).toBe(false);
    expect(await captureFrontendException(new Error('Boom'), {}, {})).toBe(false);

    const env = { VITE_SENTRY_DSN: 'https://pub@sentry.example.invalid/99', VITE_APP_ENV: 'production' };
    expect(await captureFrontendException(new ApiError('Bad input', 422), {}, env)).toBe(false);
  });

  it('scrubs secrets/tokens and handles monitoring transport failures safely', async () => {
    const scrubbed = scrubEventData({
      authorization: 'Bearer abc.def.ghi',
      note: 'Token #access_token=secret123 and AIzaFakeKey1234567890',
    });
    expect(scrubbed.authorization).toBe('[REDACTED]');
    expect(scrubbed.note).not.toContain('secret123');
    expect(scrubbed.note).not.toContain('AIzaFakeKey1234567890');

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true });
    const env = { VITE_SENTRY_DSN: 'https://pub@sentry.example.invalid/99', VITE_APP_ENV: 'production' };
    const ok = await captureFrontendException(new Error('Unexpected crash Bearer tok-123'), { studentContext: { a: 1 } }, env);
    expect(ok).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const body = fetchSpy.mock.calls[0][1].body;
    expect(body).not.toContain('tok-123');
    expect(body).toContain('"environment":"production"');

    // Transport failure never throws
    fetchSpy.mockRejectedValueOnce(new Error('Network down'));
    expect(await captureFrontendException(new Error('Crash'), {}, env)).toBe(false);
  });

  it('renders ErrorBoundary fallback on unexpected render crash', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    function Bomb() {
      throw new Error('Render crash');
    }

    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/something went wrong/i);
  });
});
