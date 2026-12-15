export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

async function get(path) {
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}${path}`);
  if (!response.ok) {
    const payload = await response.json();
    const message = typeof payload.error === 'string' && payload.error.trim()
      ? payload.error
      : `DineFlow API request failed (${response.status}).`;
    throw new Error(message);
  }
  return response.json();
}

export async function getPlatformData() {
  const results = await Promise.allSettled([
    get('/api/venues'),
    get('/api/orders'),
    get('/api/feedback'),
  ]);
  const errors = [];
  const values = results.map((result, index) => {
    const path = ['/api/venues', '/api/orders', '/api/feedback'][index];
    if (result.status === 'rejected') {
      errors.push(`${path}: ${result.reason.message}`);
      return null;
    }
    if (!Array.isArray(result.value)) {
      errors.push(`${path}: expected an array response.`);
      return null;
    }
    return result.value;
  });
  return { venues: values[0], orders: values[1], feedback: values[2], errors };
}
