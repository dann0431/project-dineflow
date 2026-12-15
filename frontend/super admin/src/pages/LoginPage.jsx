import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';

export default function LoginPage() {
  const { login } = useAuth();
  const [values, setValues] = useState({ email: '', password: '', remember: true });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function submit(event) {
    event.preventDefault();
    setError('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) return setError('Enter a valid email address.');
    if (!values.password) return setError('Enter your password.');
    setBusy(true);
    try {
      login(values.email, values.password, values.remember);
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-brand">
        <div className="brand-lockup"><span className="brand-mark">d</span><span>DineFlow</span></div>
        <div className="login-brand-copy">
          <div className="eyebrow light-eyebrow"><span className="live-dot" /> PLATFORM OPERATIONS</div>
          <h1>One platform.<br /><span>Every table.</span></h1>
          <p>Manage your growing hospitality network with clarity, confidence, and care.</p>
        </div>
        <div className="login-footnote"><span>✦</span> Built for hospitality, designed for people.</div>
      </section>
      <section className="login-form-side">
        <div className="mobile-login-brand brand-lockup"><span className="brand-mark">d</span><span>DineFlow</span></div>
        <div className="login-card">
          <div className="login-icon">✳</div>
          <p className="eyebrow">SUPER ADMIN PORTAL</p>
          <h2>Welcome back</h2>
          <p className="muted">Sign in to your platform workspace.</p>
          <form onSubmit={submit} noValidate>
            <label>Email address</label>
            <input autoComplete="username" type="email" placeholder="you@dineflow.com" value={values.email} onChange={(event) => setValues({ ...values, email: event.target.value })} />
            <label>Password</label>
            <div className="password-input"><input autoComplete="current-password" type={showPassword ? 'text' : 'password'} placeholder="Enter your password" value={values.password} onChange={(event) => setValues({ ...values, password: event.target.value })} /><button type="button" className="text-button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? 'Hide' : 'Show'}</button></div>
            <div className="login-options"><label className="checkbox-label"><input type="checkbox" checked={values.remember} onChange={(event) => setValues({ ...values, remember: event.target.checked })} /> Remember me</label><span className="muted tiny">Secure demo access</span></div>
            {error && <div className="form-alert">{error}</div>}
            <button type="submit" className="button button-primary login-submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <span>→</span></button>
          </form>
          <div className="demo-credentials"><div><span className="status-dot green-dot" /> Demo credentials</div><code>admin@dineflow.com</code><code>DemoAdmin123!</code></div>
          <p className="login-security">Demo authentication only. Production access will use server-side RBAC.</p>
        </div>
        <div className="login-copyright">© 2025 DineFlow · Super Admin</div>
      </section>
    </main>
  );
}
