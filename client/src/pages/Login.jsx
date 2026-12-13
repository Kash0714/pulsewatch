import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { parseError } from '../api/client.js';

export default function Login() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError(''); setFieldErrors({}); setBusy(true);
    try {
      await (mode === 'login' ? login(form) : register(form));
    } catch (err) {
      const { message, fields } = parseError(err);
      setFieldErrors(fields);
      setError(Object.keys(fields).length ? '' : message);
      setBusy(false);
    }
  }

  const isLogin = mode === 'login';
  return (
    <section className="auth">
      <h1>{isLogin ? 'Sign in' : 'Create your account'}</h1>
      <p className="muted">Know when your site or API goes down, and how long it stayed down.</p>
      <form className="card form" onSubmit={submit} noValidate>
        <label className="field">
          <span>Email</span>
          <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" required />
          {fieldErrors.email && <small className="error">{fieldErrors.email}</small>}
        </label>
        <label className="field">
          <span>Password</span>
          <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete={isLogin ? 'current-password' : 'new-password'} required />
          {fieldErrors.password && <small className="error">{fieldErrors.password}</small>}
          {!isLogin && !fieldErrors.password && <small className="muted">At least 8 characters</small>}
        </label>
        {error && <p className="error banner">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Please wait…' : isLogin ? 'Sign in' : 'Create account'}</button>
      </form>
      <p className="muted switch">
        {isLogin ? 'New here?' : 'Already have an account?'}{' '}
        <button className="link" onClick={() => { setMode(isLogin ? 'register' : 'login'); setError(''); setFieldErrors({}); }}>
          {isLogin ? 'Create an account' : 'Sign in'}
        </button>
      </p>
    </section>
  );
}
