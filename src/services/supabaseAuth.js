import { circuits } from '../data';
import { challenges } from '../data/challenges';

const VALID_CIRCUITS = new Set(circuits.map((c) => c.id));
const VALID_CHALLENGES = new Set(challenges.map((c) => c.id));
const SESSION_STORAGE_KEY = 'lumen-supabase-session';

export function getActiveSession() {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.accessToken || typeof parsed.expiresAt !== 'number') {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    if (Date.now() >= parsed.expiresAt) {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearAuthSession() {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
}

export function parseOAuthCallbackHash(hash = typeof window !== 'undefined' ? window.location.hash : '') {
  if (!hash || !hash.includes('access_token=')) return null;
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const accessToken = params.get('access_token');
  const expiresIn = Number(params.get('expires_in') || 3600);
  if (!accessToken || !Number.isFinite(expiresIn) || expiresIn <= 0) return null;

  const session = {
    accessToken,
    expiresAt: Date.now() + expiresIn * 1000,
  };
  if (typeof window !== 'undefined' && window.sessionStorage) {
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    if (window.history?.replaceState) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }
  return session;
}

export function getSupabaseConfigStatus(env = import.meta.env) {
  const url = (env?.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const anonKey = (env?.VITE_SUPABASE_ANON_KEY || '').trim();

  if (!url || !anonKey) {
    return {
      configured: false,
      url: null,
      reason: 'Supabase authentication is not configured (missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY).',
    };
  }

  return {
    configured: true,
    url,
    reason: null,
  };
}

export function buildGoogleOAuthUrl(redirectTo, env = import.meta.env) {
  const status = getSupabaseConfigStatus(env);
  if (!status.configured) {
    throw new Error(status.reason);
  }
  const params = new URLSearchParams({
    provider: 'google',
    redirect_to: redirectTo || (typeof window !== 'undefined' ? `${window.location.origin}/app/circuits` : ''),
  });
  return `${status.url}/auth/v1/authorize?${params.toString()}`;
}

export function migrateLocalProgressPayload(rawProgress) {
  if (!rawProgress || typeof rawProgress !== 'object' || Array.isArray(rawProgress)) {
    return { circuitsVisited: [], challengesAttempted: [], challengesSolved: [] };
  }
  const clean = (arr, validSet) =>
    Array.isArray(arr) ? Array.from(new Set(arr.filter((id) => typeof id === 'string' && validSet.has(id)))) : [];

  return {
    circuitsVisited: clean(rawProgress.circuitsVisited, VALID_CIRCUITS),
    challengesAttempted: clean(rawProgress.challengesAttempted, VALID_CHALLENGES),
    challengesSolved: clean(rawProgress.challengesSolved, VALID_CHALLENGES),
  };
}
