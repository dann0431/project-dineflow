import { apiRequest, clearSession, getToken, saveSession } from '../api.js'

export async function authenticate(email, password) {
  const response = await apiRequest('/api/auth/super-admin/login', {
    method: 'POST',
    body: { email, password },
  })
  if (response?.user?.role !== 'SUPER_ADMIN') {
    throw new Error('This account does not have Super Admin access.')
  }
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
