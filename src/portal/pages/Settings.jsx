import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import InlineField from '../InlineField';
import { resolveLogoUrl } from '../lib/companyLogo';
import {
  SECTIONS,
  buildSettingPatch,
  fieldsIn,
  readSetting,
  settingUnchanged,
} from '../lib/settings';

/**
 * Settings, minus everything that only means something on a phone.
 *
 * Deliberately not a port of the app's settings screen. Dark mode, push
 * notifications, offline mode and calendar sync are properties of a device,
 * and offering them here would either do nothing or quietly disagree with the
 * phone. What is here is the shared stuff — who you are, your company, and
 * the defaults that end up on documents — all of which is easier to type on a
 * keyboard than a phone, which is the point of the web version.
 *
 * Every field saves on its own, through the same inline editing the customer
 * page uses. See lib/settings.js for why that is more delicate than it looks:
 * four of these live inside one shared jsonb blob that also holds the job
 * reference counter and every colleague's Gas Safe number.
 */
export default function Settings() {
  const { profile } = useOutletContext() ?? {};
  const [company, setCompany] = useState(null);
  const [logoUrl, setLogoUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (!profile?.company_id) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: qErr } = await supabase
        .from('companies')
        .select('id, name, address, email, phone, logo_url, settings')
        .eq('id', profile.company_id)
        .maybeSingle();
      if (qErr) throw qErr;
      setCompany(data ?? null);
      setLogoUrl(await resolveLogoUrl(data?.logo_url));
    } catch (e) {
      setError(/fetch|network/i.test(e?.message ?? '')
        ? "Couldn't reach the server. Check your connection and try again."
        : e?.message ?? 'Could not load your settings');
    } finally {
      setLoading(false);
    }
  }, [profile?.company_id]);

  useEffect(() => { void load(); }, [load]);

  const context = { company, profile, userId: profile?.id };

  /**
   * Save one field.
   *
   * Re-reads the company first. The settings blob is shared, and writing a
   * merge built from a copy loaded ten minutes ago would resurrect whatever
   * else has changed in it since — including another engineer's details.
   */
  async function save(field, value) {
    if (settingUnchanged(field, value, context)) return;

    let fresh = company;
    const spec = fieldsIn('you').concat(fieldsIn('company'), fieldsIn('invoicing'), fieldsIn('reminders'))
      .find(f => f.field === field);

    if (spec && (spec.where === 'settings' || spec.where === 'userSettings')) {
      const { data } = await supabase
        .from('companies').select('id, settings').eq('id', profile.company_id).maybeSingle();
      if (data) fresh = { ...company, settings: data.settings ?? {} };
    }

    const { table, id, patch } = buildSettingPatch(field, value, { ...context, company: fresh });
    const { error: updateError } = await supabase.from(table).update(patch).eq('id', id);
    if (updateError) {
      throw new Error(
        updateError.message?.includes('row-level security')
          ? 'Only the company admin can change that.'
          : "That didn't save. Try again.",
      );
    }

    // Reflect it locally so the field shows the saved value without a reload.
    if (table === 'companies') setCompany(current => ({ ...(fresh ?? current), ...patch }));
  }

  const isAdmin = profile?.role === 'admin';

  return (
    <div className="p-6 max-w-[860px] mx-auto">
      <div className="mb-5">
        <h1 className="gp-h1">Settings</h1>
        <p className="text-sm gp-muted mt-0.5">
          {loading ? 'Loading…' : 'Tap any value to change it.'}
        </p>
      </div>

      {error && (
        <div className="gp-card p-3 mb-4 text-sm" style={{ color: 'var(--gp-danger)' }}>{error}</div>
      )}

      {!isAdmin && !loading && (
        <div className="gp-card p-4 mb-4">
          <p className="text-sm gp-title">Your own details are yours to change.</p>
          <p className="text-sm gp-muted mt-1">
            Company details and invoice defaults are set by the company admin.
          </p>
        </div>
      )}

      {SECTIONS.map(section => {
        // A worker can edit their own details but not the company's.
        const readOnly = !isAdmin && section.key !== 'you';
        return (
          <section key={section.key} className="gp-card p-5 mb-4">
            <h2 className="gp-title" style={{ fontWeight: 600, fontSize: 16 }}>{section.title}</h2>
            {section.note && <p className="text-sm gp-muted mt-0.5 mb-4">{section.note}</p>}
            {!section.note && <div style={{ height: 12 }} />}

            <div className={section.key === 'company' || section.key === 'you'
              ? 'grid gap-x-6 gap-y-4 sm:grid-cols-2'
              : 'space-y-4'}>
              {fieldsIn(section.key).map(spec => {
                const value = readSetting(spec.field, context);
                if (readOnly) {
                  return (
                    <div key={spec.field}>
                      <p className="gp-label" style={{ marginBottom: 2 }}>{spec.label}</p>
                      <p className="text-sm gp-title" style={{ whiteSpace: 'pre-wrap' }}>
                        {spec.boolean ? (value ? 'On' : 'Off') : (value || '—')}
                      </p>
                    </div>
                  );
                }
                return (
                  <InlineField
                    key={spec.field}
                    label={spec.label}
                    hint={spec.hint}
                    value={value}
                    type={spec.type}
                    multiline={spec.multiline}
                    boolean={spec.boolean}
                    onSave={next => save(spec.field, next)}
                  />
                );
              })}
            </div>
          </section>
        );
      })}

      {/* ── Branding ── */}
      <section className="gp-card p-5 mb-4">
        <h2 className="gp-title" style={{ fontWeight: 600, fontSize: 16 }}>Logo</h2>
        <p className="text-sm gp-muted mt-0.5 mb-4">
          Appears on your invoices, quotes and certificates.
        </p>
        {logoUrl ? (
          <img
            src={logoUrl}
            alt="Your company logo"
            style={{ maxHeight: 64, maxWidth: 220, objectFit: 'contain' }}
          />
        ) : (
          <p className="text-sm gp-muted">No logo uploaded yet.</p>
        )}
        <p className="text-xs gp-muted mt-3">
          Change it in the app under Settings → Branding.
        </p>
      </section>

      {/* ── Things that live elsewhere, named so they are not hunted for ── */}
      <section className="gp-card p-5">
        <h2 className="gp-title" style={{ fontWeight: 600, fontSize: 16 }}>Elsewhere</h2>
        <div className="mt-3 space-y-2 text-sm">
          <p>
            <Link to="/app/team" style={{ color: 'var(--gp-accent)' }}>Team and billing</Link>
            <span className="gp-muted"> — workers, seats and your plan.</span>
          </p>
          <p>
            <span className="gp-title">Your signature</span>
            <span className="gp-muted"> — drawn in the app, where you have a finger.</span>
          </p>
          <p>
            <span className="gp-title">Subscription</span>
            <span className="gp-muted"> — managed in the app, under Settings → Subscription.</span>
          </p>
        </div>
        <p className="text-xs gp-muted mt-4">
          Dark mode, notifications, offline mode and calendar sync are settings
          on your phone, so they are not shown here.
        </p>
      </section>
    </div>
  );
}
