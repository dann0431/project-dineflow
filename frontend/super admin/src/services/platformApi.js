import { API_BASE_URL, apiRequest } from '../api.js'
export { API_BASE_URL }

export function createPlatformVenue(payload) {
  return apiRequest('/api/venues', { method: 'POST', body: payload })
}
export function updatePlatformVenue(id, payload) {
  return apiRequest(`/api/venues/${encodeURIComponent(id)}`, { method: 'PATCH', body: payload })
}
export function deletePlatformVenue(id) {
  return apiRequest(`/api/venues/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function getPlatformData() {
  const paths = ['/api/super-admin/venues', '/api/orders', '/api/feedback', '/api/super-admin/overview', '/api/super-admin/users', '/api/super-admin/audit-logs']
  const results = await Promise.allSettled(paths.map((path) => apiRequest(path)))
  const errors = []
  const values = results.map((result, index) => {
    if (result.status === 'rejected') {
      errors.push(`${paths[index]}: ${result.reason.message}`)
      return null
    }
    return result.value
  })
  return {
    venues: values[0],
    orders: values[1],
    feedback: values[2],
    overview: values[3],
    users: values[4],
    audit: values[5],
    errors,
  }
}
