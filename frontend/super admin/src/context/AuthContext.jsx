import { createContext, useContext, useMemo, useState } from 'react';
import { authenticate, clearSession, getSession } from '../services/authService.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(getSession);
  const value = useMemo(() => ({
    user,
    async login(email, password) {
      const session = await authenticate(email, password);
      setUser(session);
      return session;
    },
    logout() {
      clearSession();
      setUser(null);
    }
  }), [user]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider.');
  return context;
}
