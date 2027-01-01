export const API_BASE_URL = import.meta.env.VITE_API_URL
  || (import.meta.env.DEV ? 'http://localhost:5000' : 'https://project-dineflow.onrender.com');
const SESSION_KEY = 'dineflow-admin-session-v1';
export const SESSION_EXPIRED_EVENT = 'dineflow-admin-session-expired';

export function getSession() {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    if (!session || typeof session !== 'object' || !session.user || typeof session.user !== 'object') return null;
    const token = session.token || session.accessToken;
    return typeof token === 'string' && token ? { ...session, token } : null;
  }
  catch { return null; }
}
export function saveSession(session) {
  const token = session?.accessToken || session?.token;
  if (!token || !session.user) throw new Error('The server returned an invalid login response.');
  const saved = { token, user: session.user };
  localStorage.setItem(SESSION_KEY, JSON.stringify(saved));
  return saved;
}
export function clearSession() { localStorage.removeItem(SESSION_KEY); }

export async function apiRequest(path, { method = 'GET', body } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = getSession()?.token;
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}${path}`, {
    method, headers, cache: 'no-store',
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const payload = response.status === 204 ? null : await response.json().catch(() => null);
  if (response.status === 401 && getSession()?.token === token) {
    clearSession();
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  }
  if (!response.ok) {
    const error = new Error(payload?.error || `DineFlow API request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return payload;
}
