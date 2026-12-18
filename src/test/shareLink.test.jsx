import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { buildCircuitShareUrl, parseCircuitSearchParams } from '../utils/circuitUrlParams';

describe('Circuit Sharing & Copy Link', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('serializes and deserializes circuit configs without leaking private info', () => {
    const urlStr = buildCircuitShareUrl(
      'arithmetic-unit',
      { a: 9, b: 6, operation: 'sub', studentId: 'secret-id' },
      'https://lumen.example.com'
    );
    const parsedUrl = new URL(urlStr);
    expect(parsedUrl.pathname).toBe('/app/circuit/arithmetic-unit');
    expect(parsedUrl.searchParams.has('studentId')).toBe(false);

    const parsed = parseCircuitSearchParams('arithmetic-unit', parsedUrl.searchParams);
    expect(parsed.error).toBeNull();
    expect(parsed.inputs).toEqual({ a: 9, b: 6, operation: 'sub' });
  });

  it('rejects malformed URLs and unsupported parameter values safely', () => {
    expect(parseCircuitSearchParams('full-adder', new URLSearchParams('A=abc')).error).toMatch(/valid integer/i);
    expect(parseCircuitSearchParams('adder-4bit', new URLSearchParams('A=99')).error).toMatch(/between 0 and 15/i);
    expect(parseCircuitSearchParams('arithmetic-unit', new URLSearchParams('op=xor')).error).toMatch(/Invalid URL parameter/i);
    expect(parseCircuitSearchParams('unknown-circuit', new URLSearchParams('A=1')).error).toMatch(/Unknown circuit/i);
  });

  it('copies link to clipboard on success, falls back on failure, and opens intended circuit', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/app/circuit/full-adder?A=1&B=0&Cin=1']}>
        <AppRoutes />
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /copy share link/i }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    const copiedUrl = writeText.mock.calls[0][0];
    expect(copiedUrl).toContain('/app/circuit/full-adder?A=1&B=0&Cin=1');
    expect(screen.getByText(/share link copied to clipboard/i)).toBeInTheDocument();

    // Clipboard failure shows manual URL fallback
    writeText.mockRejectedValueOnce(new Error('Permission denied'));
    await user.click(screen.getByRole('button', { name: /copy share link/i }));
    await waitFor(() => {
      expect(screen.getByText(/clipboard unavailable — copy link manually/i)).toBeInTheDocument();
    });

    unmount();

    // Opening the copied URL path renders the intended circuit with preserved inputs
    const parsedUrl = new URL(copiedUrl);
    render(
      <MemoryRouter initialEntries={[`${parsedUrl.pathname}${parsedUrl.search}`]}>
        <AppRoutes />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: 'Full Adder', level: 1 })).toBeInTheDocument();
  });
});
