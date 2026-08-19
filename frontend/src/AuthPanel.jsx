import React, { useState } from 'react';
import ThemeToggle from './ThemeToggle.jsx';

const STATES = [
  { code: 'TX', label: 'Texas' },
  { code: 'CA', label: 'California' },
  { code: 'FL', label: 'Florida' }
];

export default function AuthPanel({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [form, setForm] = useState({
    email: '',
    password: '',
    subdomain: '',
    agencyName: '',
    stateCode: 'TX'
  });

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const url = mode === 'login' ? '/api/v1/auth/login' : '/api/v1/saas/signup';
      const body = mode === 'login'
        ? { email: form.email, password: form.password, subdomain: form.subdomain || undefined }
        : { agencyName: form.agencyName, stateCode: form.stateCode, adminEmail: form.email, password: form.password };

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.subdomains) {
          setShowAdvanced(true);
          throw new Error(`${json.error} Options: ${json.subdomains.join(', ')}`);
        }
        throw new Error(json.error || `Request failed (${res.status})`);
      }
      const data = json.data || json;
      if (!data.token) throw new Error('Server did not return a token');
      onAuth(data.token, data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const switchMode = () => {
    setMode(mode === 'login' ? 'signup' : 'login');
    setError(null);
    setShowAdvanced(false);
  };

  return (
    <div className="auth-shell">
      <div className="auth-theme-toggle"><ThemeToggle /></div>
      <div className="auth-card">
        <div className="auth-brand">
          <div className="auth-logo">SR</div>
          <h1>SmartRecon</h1>
          <p>3-Way Escrow Reconciliation</p>
        </div>

        <div className="auth-tabs">
          <button
            type="button"
            className={mode === 'login' ? 'active' : ''}
            onClick={() => { setMode('login'); setError(null); }}
          >Sign in</button>
          <button
            type="button"
            className={mode === 'signup' ? 'active' : ''}
            onClick={() => { setMode('signup'); setError(null); }}
          >Create account</button>
        </div>

        {error && <div className="error">{error}</div>}

        <form onSubmit={submit} className="auth-form">
          {mode === 'signup' && (
            <>
              <label className="field">
                <span>Agency name</span>
                <input required value={form.agencyName} onChange={set('agencyName')} placeholder="Acme Title Co." />
              </label>
              <label className="field">
                <span>Jurisdiction</span>
                <select value={form.stateCode} onChange={set('stateCode')}>
                  {STATES.map((s) => <option key={s.code} value={s.code}>{s.label}</option>)}
                </select>
              </label>
            </>
          )}

          <label className="field">
            <span>Work email</span>
            <input required type="email" value={form.email} onChange={set('email')} placeholder="you@agency.com" autoComplete="email" />
          </label>

          <label className="field">
            <span>Password</span>
            <input
              required
              type="password"
              minLength={8}
              value={form.password}
              onChange={set('password')}
              placeholder="At least 8 characters"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
          </label>

          {mode === 'login' && showAdvanced && (
            <label className="field">
              <span>Agency subdomain</span>
              <input value={form.subdomain} onChange={set('subdomain')} placeholder="e.g. acmetitle" />
              <small>Only needed if your email is registered at more than one agency.</small>
            </label>
          )}

          <button type="submit" className="primary block" disabled={busy}>
            {busy ? 'Working...' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>

          {mode === 'login' && !showAdvanced && (
            <button type="button" className="link-btn" onClick={() => setShowAdvanced(true)}>
              Belong to more than one agency?
            </button>
          )}

          <div className="auth-switch">
            {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}{' '}
            <button type="button" className="link-btn inline" onClick={switchMode}>
              {mode === 'login' ? 'Create one' : 'Sign in'}
            </button>
          </div>
        </form>

        <div className="auth-divider"><span>or</span></div>
        <button
          type="button"
          className="demo-btn"
          onClick={() => onAuth('demo', { email: 'demo@smartrecon.dev', role: 'DEMO', tenant_id: 'demo-tenant' })}
        >
          Explore in demo mode (no signup)
        </button>
        <p className="demo-hint">Uses canned data. No database or Stripe required.</p>
      </div>

      <div className="auth-footer">
        Multi-tenant SaaS &middot; RLS-isolated &middot; KMS-encrypted &middot; Daily 3-way reconciliation
      </div>
    </div>
  );
}
