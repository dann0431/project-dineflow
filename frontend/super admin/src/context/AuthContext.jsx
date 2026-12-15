import { createContext, useContext, useMemo, useState } from 'react';
import { authenticate, clearSession, getSession } from '../services/authService.js';
import { logAdminLogin } from '../services/localDataService.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(getSession);
  const value = useMemo(() => ({
    user,
    login(email, password, remember) {
      const session = authenticate(email, password, remember);
      setUser(session);
      logAdminLogin();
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
