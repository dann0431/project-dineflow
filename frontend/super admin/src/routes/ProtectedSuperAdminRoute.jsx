import { useAuth } from '../context/AuthContext.jsx';
import LoginPage from '../pages/LoginPage.jsx';

export default function ProtectedSuperAdminRoute({ children }) {
  const { user } = useAuth();
  return user ? children : <LoginPage />;
}
