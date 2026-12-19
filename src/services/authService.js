const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

async function authFetch(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  return { ok: response.ok, status: response.status, payload };
}

export async function fetchAuthStatus() {
  try {
    const res = await authFetch('/auth/status', { method: 'GET' });
    if (!res.ok || !res.payload || typeof res.payload.configured !== 'boolean') {
      return { configured: false, provider: 'google', googleClientId: null };
    }
    return res.payload;
  } catch {
    return { configured: false, provider: 'google', googleClientId: null };
  }
}

export async function fetchCurrentUser() {
  const res = await authFetch('/auth/me', { method: 'GET' });
  if (!res.ok) {
    return { authenticated: false, status: res.status, user: null };
  }
  return { authenticated: true, status: res.status, user: res.payload };
}

export async function signInWithGoogleIdToken(idToken) {
  const res = await authFetch('/auth/google', {
    method: 'POST',
    body: JSON.stringify({ idToken }),
  });
  if (!res.ok) {
    throw new Error(res.payload?.detail || 'Google sign-in failed.');
  }
  return res.payload;
}

export async function updateStudentProfile(displayName) {
  const res = await authFetch('/auth/me', {
    method: 'PATCH',
    body: JSON.stringify({ displayName }),
  });
  if (!res.ok) {
    throw new Error(res.payload?.detail || 'Could not update profile.');
  }
  return res.payload;
}

export async function logoutStudent() {
  await authFetch('/auth/logout', { method: 'POST' });
}
