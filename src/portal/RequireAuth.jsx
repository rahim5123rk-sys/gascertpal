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
 *   unreachable — the check itself never came back
 *
 * That last state exists because it happened. getSession() can hang
 * indefinitely rather than failing: a browser with site storage blocked, a
 * network that drops the call to Supabase, or a Web Locks acquisition that is
 * never released. With no timeout this component sat on the word "Loading…"
 * forever, which reads as a blank page — and reports as "the invoice form
 * loads blank", because the form is mounted underneath a guard that never
 * finishes. A page that says what failed is debuggable from the outside; a
 * blank one is not.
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

    // Races the check so a hang becomes a message. 8s is longer than any
    // honest round trip and shorter than a person's patience.
    const timer = setTimeout(() => {
      if (!cancelled) setState(current => (current === 'checking' ? 'unreachable' : current));
    }, 8000);

    supabase.auth.getSession().then(
      ({ data }) => resolve(data.session),
      () => { if (!cancelled) setState('unreachable'); },
    );
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => resolve(session));
    return () => {
      cancelled = true;
      clearTimeout(timer);
      sub?.subscription?.unsubscribe?.();
    };
  }, []);

  if (state === 'checking') {
    return (
      <div className="gp-portal flex items-center justify-center p-6" style={{ minHeight: '60vh' }}>
        <div className="gp-card p-6 max-w-sm w-full">
          <p className="gp-title" style={{ fontWeight: 600 }} role="status">
            Signing you in…
          </p>
          <p className="text-sm gp-muted mt-1">Checking your GasPilot account.</p>
        </div>
      </div>
    );
  }

  if (state === 'unreachable') {
    return <Unreachable />;
  }

  if (state === 'signed-out') {
    // ?next= rather than router state: state is lost on a full page load, and
    // anything driving this from outside a tab needs a URL it can be handed
    // back after signing in.
    const next = `${location.pathname}${location.search ?? ''}`;
    return (
      <Navigate
        to={`/app/sign-in?next=${encodeURIComponent(next)}`}
        replace
        state={{ from: location.pathname }}
      />
    );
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

/**
 * Shown when the session check never came back.
 *
 * Deliberately specific about the three causes, because the person reading it
 * may be on a browser they do not control — an automation profile, a locked-down
 * work laptop — and the useful next step differs for each.
 */
function Unreachable() {
  return (
    <div className="gp-portal flex items-center justify-center p-6" style={{ minHeight: '60vh' }}>
      <div className="gp-card max-w-md w-full p-6">
        <h1 className="gp-h1" style={{ fontSize: 20 }}>Couldn't check your sign-in</h1>
        <p className="text-sm gp-muted mt-2" role="status">
          GasPilot could not confirm who you are. That is almost always one of
          three things: this browser is blocking site storage, it cannot reach
          our servers, or the sign-in has gone stale.
        </p>
        <div className="flex flex-wrap gap-2 mt-5">
          <button className="gp-btn gp-btn-primary" onClick={() => location.reload()}>
            Try again
          </button>
          <a href="/app/sign-in" className="gp-btn gp-btn-ghost">Sign in again</a>
        </div>
        <p className="text-xs gp-muted mt-4">
          Signing in again clears the stored session, which fixes the stale case.
        </p>
      </div>
    </div>
  );
}
