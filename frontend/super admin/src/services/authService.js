import { apiRequest, clearSession, getToken, saveSession } from '../api.js'

export async function authenticate(email, password) {
  const response = await apiRequest('/api/auth/login/super-admin', {
    method: 'POST',
    body: { email, password },
  })
  return saveSession(response)
}

export function getSession() {
  const token = getToken()
  if (!token) return null
  try {
    const stored = JSON.parse(localStorage.getItem('dineflow-super-admin-session') || 'null')
    return stored?.user ? stored : null
  } catch {
    return null
  }
}

export { clearSession }
