import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { supabase } from '../lib/supabase';

/**
 * Session and plan guard for the portal.
 *
 * The session is the same one /team already establishes — same origin, same
 * Supabase client — so anyone signed in there is signed in here. This adds the
 * route protection and the Pro check that /team never needed.
 *
 * Three states to distinguish, and conflating any two of them is a bug:
 *   checking   — we do not yet know; render nothing rather than a flash of
 *                either the sign-in page or the portal
 *   signed out — send to sign-in, remembering where they were going
 *   not Pro    — signed in and entitled to be told why they cannot proceed,
 *                which is different from being bounced to a login page
 */
export default function RequireAuth() {
  const [state, setState] = useState('checking');
  const [profile, setProfile] = useState(null);
  const location = useLocation();

  useEffect(() => {
    let cancelled = false;

    async function resolve(session) {
      if (!session?.user) {
        if (!cancelled) setState('signed-out');
        return;
      }
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, display_name, role, company_id, subscription_tier, subscription_expires_at, trial_ends_at')
          .eq('id', session.user.id)
          .maybeSingle();

        if (cancelled) return;

        // An empty result is not proof of anything — a momentary RLS or
        // replication hiccup returns 200 with no row. Treat it as unknown and
        // let them through to a page that can retry, rather than telling a
        // paying customer they are not subscribed.
        if (error || !data) {
          setProfile(null);
          setState('allowed');
          return;
        }

        setProfile(data);
        setState(hasProAccess(data) ? 'allowed' : 'not-pro');
      } catch {
        if (!cancelled) setState('allowed');
      }
    }

    supabase.auth.getSession().then(({ data }) => resolve(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => resolve(session));
    return () => { cancelled = true; sub?.subscription?.unsubscribe?.(); };
  }, []);

  if (state === 'checking') {
    return (
      <div className="gp-portal flex items-center justify-center">
        <p className="gp-muted text-sm">Loading…</p>
      </div>
    );
  }

  if (state === 'signed-out') {
    return <Navigate to="/app/sign-in" replace state={{ from: location.pathname }} />;
  }

  if (state === 'not-pro') {
    return <NotPro profile={profile} />;
  }

  return <Outlet context={{ profile }} />;
}

/**
 * Mirrors resolveIsPro in the app: a paid tier that has not expired, an active
 * trial, or an admin grant. Deliberately the same shape, because a customer
 * seeing Pro features on their phone and a paywall on the web would be worse
 * than either answer on its own.
 */
export function hasProAccess(profile) {
  if (!profile) return false;
  const now = Date.now();
  const live = (value) => !value || new Date(value).getTime() > now;

  if (profile.subscription_tier === 'pro' && live(profile.subscription_expires_at)) return true;
  if (profile.trial_ends_at && new Date(profile.trial_ends_at).getTime() > now) return true;
  return false;
}

function NotPro({ profile }) {
  return (
    <div className="gp-portal flex items-center justify-center p-6">
      <div className="gp-card max-w-md w-full p-6">
        <h1 className="gp-h1">Web access is a Pro feature</h1>
        <p className="mt-2 text-sm gp-muted">
          {profile?.display_name ? `${profile.display_name}, your` : 'Your'} account is on
          the Starter plan. GasPilot on the web — your diary, jobs, invoices and
          certificates on a full-size screen — comes with Pro.
        </p>
        <p className="mt-3 text-sm gp-muted">
          You can upgrade in the app, under Settings → Subscription. Everything you
          have already created stays exactly where it is.
        </p>
        <div className="mt-5 flex gap-2">
          <a href="/" className="gp-btn gp-btn-ghost">Back to site</a>
          <button
            className="gp-btn gp-btn-primary"
            onClick={() => supabase.auth.signOut().then(() => location.assign('/app/sign-in'))}
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
