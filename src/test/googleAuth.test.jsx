import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';

function LocationSpy() {
  const loc = useLocation();
  return <div data-testid="location-spy">{`${loc.pathname}${loc.search}`}</div>;
}

describe('Phase 2 — Google Sign-In & Protected Routes', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('redirects unauthenticated /app/circuits to /login when Google Auth is configured', async () => {
    globalThis.fetch = vi.fn(async (url) => {
      const target = String(url);
      if (target.endsWith('/api/auth/status')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ configured: true, provider: 'google', googleClientId: 'mock-client-id' }),
        };
      }
      if (target.endsWith('/api/auth/me')) {
        return { ok: false, status: 401, json: async () => ({ detail: 'Authentication required.' }) };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });

    render(
      <MemoryRouter initialEntries={['/app/circuits']}>
        <AppRoutes />
        <LocationSpy />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('location-spy')).toHaveTextContent('/login');
      expect(screen.getByRole('heading', { name: /Sign in to LUMEN/i })).toBeInTheDocument();
    });
  });

  it('persists authenticated session on /app/circuits and logs out cleanly', async () => {
    globalThis.fetch = vi.fn(async (url) => {
      const target = String(url);
      if (target.endsWith('/api/auth/status')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ configured: true, provider: 'google', googleClientId: 'mock-client-id' }),
        };
      }
      if (target.endsWith('/api/auth/me')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ userId: 'usr_1', email: 'ada@example.edu', displayName: 'Ada' }),
        };
      }
      if (target.endsWith('/api/auth/logout')) {
        return { ok: true, status: 204, json: async () => null };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    });

    render(
      <MemoryRouter initialEntries={['/app/circuits']}>
        <AppRoutes />
        <LocationSpy />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Ada\./i)).toBeInTheDocument();
    });

    const signOutBtn = screen.getByRole('button', { name: /Sign out/i });
    signOutBtn.click();

    await waitFor(() => {
      expect(screen.getByTestId('location-spy')).toHaveTextContent('/login');
    });
  });
});
