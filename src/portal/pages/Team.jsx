import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { supabase } from '../../lib/supabase';

/**
 * Team and billing, in the portal's own clothes.
 *
 * The sidebar used to link straight out to /team, which is styled for the
 * marketing site — clicking it threw you into a different-looking product
 * mid-task. This shows the same information in the portal's language and hands
 * off to that page only for the actions that live there: Stripe checkout and
 * the billing portal, which are genuinely its job and not worth rebuilding.
 */
export default function Team() {
  const { profile } = useOutletContext() ?? {};
  const [company, setCompany] = useState(null);
  const [workers, setWorkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  const isAdmin = profile?.role === 'admin';

  useEffect(() => {
    if (!profile?.company_id) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const [co, ws] = await Promise.all([
          supabase.from('companies')
            .select('id, name, invite_code, worker_seat_limit, stripe_seat_tier, stripe_status, stripe_current_period_end')
            .eq('id', profile.company_id)
            .maybeSingle(),
          supabase.from('profiles')
            .select('id, email, display_name, created_at')
            .eq('company_id', profile.company_id)
            .eq('role', 'worker')
            .order('created_at', { ascending: true }),
        ]);
        if (co.error) throw co.error;
        if (cancelled) return;
        setCompany(co.data ?? null);
        setWorkers(ws.data ?? []);
      } catch (e) {
        if (!cancelled) {
          setError(/fetch|network/i.test(e?.message ?? '')
            ? "Couldn't reach the server. Check your connection and try again."
            : e?.message ?? 'Could not load your team');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [profile?.company_id]);

  async function copyInvite() {
    if (!company?.invite_code) return;
    try {
      await navigator.clipboard.writeText(company.invite_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy to the clipboard.');
    }
  }

  const seatLimit = company?.worker_seat_limit ?? 0;
  const used = workers.length;
  const free = Math.max(seatLimit - used, 0);

  return (
    <div className="p-6 max-w-[1000px] mx-auto">
      <div className="mb-5">
        <h1 className="gp-h1">Team &amp; billing</h1>
        <p className="text-sm gp-muted mt-0.5">
          {loading ? 'Loading…' : company?.name ?? 'Your company'}
        </p>
      </div>

      {error && (
        <div className="gp-card p-3 mb-4 text-sm" style={{ color: 'var(--gp-danger)' }}>{error}</div>
      )}

      {!isAdmin && !loading && (
        <div className="gp-card p-5 mb-4">
          <p className="text-sm gp-title">Only the company admin can manage seats and billing.</p>
          <p className="text-sm gp-muted mt-1">
            You are signed in as a worker, so this page is read-only.
          </p>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_300px] items-start">
        <div className="space-y-4">
          <div className="gp-card overflow-hidden">
            <h2 className="gp-title" style={{ fontWeight: 600, padding: '14px 14px 8px' }}>
              Workers ({used})
            </h2>
            {loading ? (
              <p className="gp-muted text-sm" style={{ padding: '0 14px 16px' }}>Loading…</p>
            ) : workers.length === 0 ? (
              <p className="gp-muted text-sm" style={{ padding: '0 14px 16px' }}>
                No workers yet. Share your invite code and they can join from the app.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="gp-table">
                  <thead><tr><th>Name</th><th>Email</th><th>Joined</th></tr></thead>
                  <tbody>
                    {workers.map(w => (
                      <tr key={w.id}>
                        <td className="gp-title" style={{ fontWeight: 600 }}>
                          {w.display_name || <span className="gp-muted">(no name)</span>}
                        </td>
                        <td>{w.email ?? '—'}</td>
                        <td className="gp-num">{fmtDate(w.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {company?.invite_code && isAdmin && (
            <div className="gp-card p-5">
              <p className="gp-label">Invite code</p>
              <div className="flex flex-wrap items-center gap-3 mt-1.5">
                <code
                  className="gp-title"
                  style={{
                    fontSize: 20, fontWeight: 700, letterSpacing: '0.08em',
                    fontFamily: 'ui-monospace, monospace',
                  }}
                >
                  {company.invite_code}
                </code>
                <button className="gp-btn gp-btn-ghost" onClick={copyInvite}>
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="text-sm gp-muted mt-2">
                A worker enters this when registering in the app. It stays the same
                until you regenerate it, which you can do in the app.
              </p>
            </div>
          )}
        </div>

        <div className="gp-card p-5 lg:sticky lg:top-6">
          <p className="gp-label">Seats</p>
          <p className="gp-title gp-num" style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.1 }}>
            {used} <span className="gp-muted" style={{ fontSize: 16, fontWeight: 400 }}>of {seatLimit}</span>
          </p>
          <p className="text-sm gp-muted mt-1">
            {seatLimit === 0
              ? 'No worker seats on your plan yet.'
              : free > 0
                ? `${free} seat${free === 1 ? '' : 's'} free.`
                : 'All seats in use — add more to invite another worker.'}
          </p>

          {company?.stripe_seat_tier && (
            <div className="mt-4 pt-4" style={{ borderTop: '1px solid var(--gp-divider)' }}>
              <p className="gp-label">Plan</p>
              <p className="gp-title" style={{ fontWeight: 600 }}>{company.stripe_seat_tier}</p>
              {company.stripe_status && company.stripe_status !== 'active' && (
                <p className="text-sm mt-1" style={{ color: 'var(--gp-warning)' }}>
                  Billing status: {company.stripe_status}
                </p>
              )}
              {company.stripe_current_period_end && (
                <p className="text-sm gp-muted mt-1">
                  Renews {fmtDate(company.stripe_current_period_end)}
                </p>
              )}
            </div>
          )}

          {isAdmin && (
            <>
              {/* Checkout and the Stripe billing portal live on /team. Those
                  are redirects into Stripe, not screens worth rebuilding —
                  this page is the summary, that page is the till. */}
              <a href="/team" className="gp-btn gp-btn-primary w-full mt-5">
                {seatLimit > 0 ? 'Manage billing' : 'Add worker seats'}
              </a>
              <p className="text-xs gp-muted mt-2">
                Opens the billing page, where seats are purchased and invoices
                are managed through Stripe.
              </p>
            </>
          )}

          <p className="text-xs gp-muted mt-4 pt-4" style={{ borderTop: '1px solid var(--gp-divider)' }}>
            Your £20/month Pro subscription is billed through the App Store on
            your phone. Worker seats are separate and billed here.
          </p>
        </div>
      </div>
    </div>
  );
}

function fmtDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
