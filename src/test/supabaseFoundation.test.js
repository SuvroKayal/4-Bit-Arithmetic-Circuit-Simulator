import { describe, expect, it, beforeEach } from 'vitest';
import {
  buildGoogleOAuthUrl,
  clearAuthSession,
  getActiveSession,
  getSupabaseConfigStatus,
  migrateLocalProgressPayload,
  parseOAuthCallbackHash,
} from '../services/supabaseAuth';

describe('Supabase Auth & Progress Migration Foundation', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('reports unconfigured when Supabase env vars are missing and never fakes login', () => {
    const status = getSupabaseConfigStatus({});
    expect(status.configured).toBe(false);
    expect(status.reason).toMatch(/not configured/i);
    expect(() => buildGoogleOAuthUrl('http://localhost:3000/app/circuits', {})).toThrow(/not configured/i);
  });

  it('parses OAuth callback hash, expires stale sessions, and clears on logout', () => {
    const session = parseOAuthCallbackHash('#access_token=jwt-token-123&expires_in=3600&token_type=bearer');
    expect(session.accessToken).toBe('jwt-token-123');
    expect(getActiveSession()?.accessToken).toBe('jwt-token-123');

    clearAuthSession();
    expect(getActiveSession()).toBeNull();

    // Expired session is automatically cleared
    sessionStorage.setItem(
      'lumen-supabase-session',
      JSON.stringify({ accessToken: 'old-token', expiresAt: Date.now() - 1000 })
    );
    expect(getActiveSession()).toBeNull();
  });

  it('builds Google OAuth authorize URL when Supabase env vars are provided', () => {
    const env = {
      VITE_SUPABASE_URL: 'https://demo.supabase.co/',
      VITE_SUPABASE_ANON_KEY: 'anon-key-placeholder',
    };
    const url = buildGoogleOAuthUrl('http://localhost:3000/app/circuits', env);
    expect(url).toContain('https://demo.supabase.co/auth/v1/authorize');
    expect(url).toContain('provider=google');
  });

  it('sanitizes localStorage progress payload for one-time migration', () => {
    const migrated = migrateLocalProgressPayload({
      circuitsVisited: ['full-adder', 'invalid-circuit', 'full-adder'],
      challengesAttempted: ['fa-1', 'bad-id'],
      challengesSolved: ['fa-1'],
    });
    expect(migrated).toEqual({
      circuitsVisited: ['full-adder'],
      challengesAttempted: ['fa-1'],
      challengesSolved: ['fa-1'],
    });
  });
});
