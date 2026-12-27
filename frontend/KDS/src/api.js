export const API_BASE_URL = import.meta.env.VITE_API_URL
  || (import.meta.env.DEV ? 'http://localhost:5000' : 'https://project-dineflow.onrender.com');
const SESSION_KEY = 'dineflow-kds-auth-v1';

export function getToken() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null')?.token || ''; }
  catch { return ''; }
}
export function getSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); }
  catch { return null; }
}

export function saveSession(session) {
  const token = session?.accessToken || session?.token;
  if (!token || !session.user) throw new Error('The server returned an invalid login response.');
  const saved = { token, user: session.user };
  localStorage.setItem(SESSION_KEY, JSON.stringify(saved));
  return saved;
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

export async function apiRequest(path, { method = 'GET', body, includeAuth = true } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = includeAuth ? getToken() : '';
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}${path}`, {
    method, headers, cache: 'no-store',
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const payload = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error || `DineFlow API request failed (${response.status}).`);
  return payload;
}
