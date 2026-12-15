const SESSION_KEY = 'dineflow-super-admin-session';
const DEMO_EMAIL = 'admin@dineflow.com';
const DEMO_PASSWORD = 'DemoAdmin123!';

export function authenticate(email, password, remember = false) {
  if (email.trim().toLowerCase() !== DEMO_EMAIL || password !== DEMO_PASSWORD) {
    throw new Error('Email or password is incorrect. Check your details and try again.');
  }
  const session = { email: DEMO_EMAIL, name: 'Alex Morgan', role: 'Super Admin', authenticatedAt: new Date().toISOString() };
  try {
    const storage = remember ? localStorage : sessionStorage;
    storage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch (error) {
    console.error('Unable to persist the demo session.', error);
    throw new Error('Your browser could not start a session. Check browser storage settings.');
  }
  return session;
}

export function getSession() {
  try {
    const stored = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch (error) {
    console.warn('Unable to read the demo session.', error);
    return null;
  }
}

export function clearSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_KEY);
  } catch (error) {
    console.error('Unable to clear the demo session.', error);
  }
}
