import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';

/**
 * Portal sign-in.
 *
 * /team already had an inline sign-in form, but it was embedded in that page
 * rather than being a route, so there was nothing for a protected route to
 * redirect to. This is the same Supabase call on its own page, and it returns
 * people to wherever they were trying to reach.
 */
export default function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const navigate = useNavigate();
  const location = useLocation();

  // ?next= first, router state second. A full page load keeps the query string
  // but discards router state, so the URL is the only version of "where they
  // were going" that survives being handed to a different tab or a browser
  // being driven from outside.
  const destination = (() => {
    const next = new URLSearchParams(location.search).get('next');
    // Same-origin paths only: an open redirect here would send someone who
    // just typed their password to whatever site was in the link.
    if (next && next.startsWith('/app') && !next.startsWith('/app/sign-in')) return next;
    if (location.state?.from && location.state.from !== '/app/sign-in') return location.state.from;
    return '/app';
  })();

  // Already signed in — don't make them type credentials they do not need.
  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled && data.session) navigate(destination, { replace: true });
    });
    return () => { cancelled = true; };
  }, [destination, navigate]);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authError) throw authError;
      navigate(destination, { replace: true });
    } catch (e) {
      const message = e?.message ?? 'Could not sign in';
      // Supabase returns "Invalid login credentials", which reads as though
      // the account is the problem rather than the typing.
      setError(/invalid login/i.test(message) ? 'Wrong email or password.' : message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="gp-portal flex items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="flex items-center justify-center gap-2 mb-5">
          <img src="/logowebsite.png" alt="GasPilot" className="h-8 w-auto object-contain" />
          <span
            className="font-display text-[25px] font-bold tracking-tight"
            style={{ color: 'var(--gp-title)' }}
          >
            GasPilot
          </span>
        </div>
        <div className="gp-card p-6">
          <h1 className="gp-h1">Sign in to GasPilot</h1>
          <p className="mt-1.5 text-sm gp-muted">
            The same email and password you use in the app.
          </p>

          <form onSubmit={submit} className="mt-5 space-y-3">
            <div>
              <label htmlFor="portal-email" className="gp-label block mb-1.5">Email</label>
              <input
                id="portal-email"
                type="email"
                autoComplete="email"
                className="gp-input"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
              />
            </div>

            <div>
              <label htmlFor="portal-password" className="gp-label block mb-1.5">Password</label>
              <input
                id="portal-password"
                type="password"
                autoComplete="current-password"
                className="gp-input"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
              />
            </div>

            {error && (
              <p className="text-sm" style={{ color: 'var(--gp-danger)' }}>{error}</p>
            )}

            <button type="submit" disabled={busy} className="gp-btn gp-btn-primary w-full">
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <div className="mt-4 flex items-center justify-between text-sm">
            <a href="/forgot-password" style={{ color: 'var(--gp-accent)' }}>Forgot password?</a>
            <a href="/" className="gp-muted">Back to site</a>
          </div>
        </div>

        <p className="mt-4 text-center text-xs gp-muted">
          Web access is included with GasPilot Pro.
        </p>
      </div>
    </div>
  );
}
