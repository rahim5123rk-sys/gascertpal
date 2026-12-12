import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import EditableField from '../EditableField';
import {
  documentLabel,
  formatMoney,
  isGasForm,
  matchesSearch,
  resolveDocumentGrandTotal,
} from '../lib/documents';

/**
 * The address book, with each customer's history attached.
 *
 * On the phone a customer is a row you tap to open a screen. Here the list and
 * the detail sit side by side, so you can click down a column of customers and
 * read each one's jobs and documents without losing your place — the thing a
 * wide screen is for.
 */
export default function Customers() {
  const { profile } = useOutletContext() ?? {};
  const navigate = useNavigate();
  const [customers, setCustomers] = useState([]);
  const [docs, setDocs] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);

  /**
   * Fold a saved patch into the loaded list.
   *
   * The whole patch, not just the edited field: changing an address part also
   * rewrites the combined `address` string, and the copy on screen has to
   * match what is now in the row.
   */
  const applyCustomerPatch = (id, patch) => setCustomers(
    list => list.map(c => (c.id === id ? {...c, ...patch} : c)),
  );

  useEffect(() => {
    if (!profile?.company_id) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        // Three queries in parallel rather than per-customer lookups on click:
        // a company's whole book is small enough to hold, and it makes
        // selecting a customer instant instead of a round trip each time.
        const [c, d, j] = await Promise.all([
          supabase.from('customers')
            .select('id, name, company_name, email, phone, address_line_1, address_line_2, city, region, postal_code, address, created_at')
            .eq('company_id', profile.company_id)
            .order('name', { ascending: true })
            .limit(2000),
          supabase.from('documents')
            .select('id, type, reference, status, created_at, total, items, discount_percent, payment_info, customer_id, customer_snapshot')
            .eq('company_id', profile.company_id)
            .order('created_at', { ascending: false })
            .limit(2000),
          supabase.from('jobs')
            .select('id, title, status, scheduled_date, customer_id')
            .eq('company_id', profile.company_id)
            .order('scheduled_date', { ascending: false })
            .limit(2000),
        ]);
        if (c.error) throw c.error;
        if (cancelled) return;
        setCustomers(c.data ?? []);
        setDocs(d.data ?? []);
        setJobs(j.data ?? []);
      } catch (e) {
        if (!cancelled) {
          setError(/fetch|network/i.test(e?.message ?? '')
            ? "Couldn't reach the server. Check your connection and try again."
            : e?.message ?? 'Could not load customers');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [profile?.company_id]);

  const visible = useMemo(() => customers.filter(c => matchesSearch([
    c.name, c.company_name, c.email, c.phone, c.address_line_1, c.city, c.postal_code,
  ], search)), [customers, search]);

  const selected = useMemo(
    () => visible.find(c => c.id === selectedId) ?? visible[0] ?? null,
    [visible, selectedId],
  );

  const forCustomer = useMemo(() => {
    if (!selected) return { docs: [], jobs: [], billed: 0 };
    // Matched on customer_id, falling back to the snapshot name for documents
    // written before customer_id was populated.
    const mine = docs.filter(d =>
      d.customer_id === selected.id
      || (!d.customer_id && d.customer_snapshot?.name && d.customer_snapshot.name === selected.name));
    return {
      docs: mine,
      jobs: jobs.filter(j => j.customer_id === selected.id),
      billed: mine
        .filter(d => !isGasForm(d))
        .reduce((sum, d) => sum + resolveDocumentGrandTotal(d), 0),
    };
  }, [selected, docs, jobs]);

  return (
    <div className="p-6 max-w-[1500px] mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="gp-h1">Customers</h1>
          <p className="text-sm gp-muted mt-0.5">
            {loading ? 'Loading…' : `${visible.length} of ${customers.length}`}
          </p>
        </div>
        <input
          id="customers-search"
          className="gp-input"
          style={{ width: 300 }}
          placeholder="Search name, company, address, phone…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {error && (
        <div className="gp-card p-3 mb-4 text-sm" style={{ color: 'var(--gp-danger)' }}>{error}</div>
      )}

      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        <div className="gp-card overflow-hidden" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
          {!loading && visible.length === 0 && (
            <p className="gp-muted text-sm" style={{ padding: 20 }}>
              {customers.length === 0 ? 'No customers yet.' : 'Nothing matches that search.'}
            </p>
          )}
          {visible.map(c => {
            const active = selected?.id === c.id;
            return (
              <button
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                style={{
                  display: 'block',
                  width: '100%',
                  textAlign: 'left',
                  padding: '11px 14px',
                  borderBottom: '1px solid var(--gp-divider)',
                  background: active ? 'var(--gp-elevated)' : 'transparent',
                  cursor: 'pointer',
                }}
              >
                <span className="block text-sm gp-title" style={{ fontWeight: active ? 700 : 600 }}>
                  {c.name || '(unnamed)'}
                </span>
                <span className="block text-xs gp-muted">
                  {[c.company_name, c.city].filter(Boolean).join(' · ') || '—'}
                </span>
              </button>
            );
          })}
        </div>

        {selected ? (
          <div className="space-y-4">
            <div className="gp-card p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="gp-h1" style={{ fontSize: 18 }}>
                  {selected.name || '(unnamed)'}
                </h2>
                <span className="text-xs gp-muted">
                  Added {fmtDate(selected.created_at)}
                </span>
              </div>

              {/* Each field saves on its own. Correcting a postcode should not
                  mean re-submitting nine fields and wondering which of them
                  you have just overwritten. */}
              <p className="text-xs gp-muted mt-1">Tap any detail to change it.</p>

              <div className="grid gap-x-6 gap-y-3 mt-4 sm:grid-cols-2">
                {['name', 'company_name', 'email', 'phone'].map(field => (
                  <EditableField
                    key={field}
                    field={field}
                    customer={selected}
                    onSaved={patch => applyCustomerPatch(selected.id, patch)}
                  />
                ))}
              </div>

              <div
                className="grid gap-x-6 gap-y-3 mt-4 pt-4 sm:grid-cols-2"
                style={{ borderTop: '1px solid var(--gp-divider)' }}
              >
                {['address_line_1', 'address_line_2', 'city', 'region', 'postal_code'].map(field => (
                  <EditableField
                    key={field}
                    field={field}
                    customer={selected}
                    onSaved={patch => applyCustomerPatch(selected.id, patch)}
                  />
                ))}
              </div>

              <div className="flex flex-wrap gap-5 mt-5 pt-4" style={{ borderTop: '1px solid var(--gp-divider)' }}>
                <Stat label="Documents" value={forCustomer.docs.length} />
                <Stat label="Jobs" value={forCustomer.jobs.length} />
                <Stat label="Billed" value={formatMoney(forCustomer.billed)} />
              </div>
            </div>

            <Panel title={`Documents (${forCustomer.docs.length})`}>
              {forCustomer.docs.length === 0
                ? <Empty>Nothing raised for this customer yet.</Empty>
                : (
                  <table className="gp-table">
                    <thead>
                      <tr><th>Reference</th><th>Type</th><th>Status</th><th style={{textAlign:'right'}}>Total</th><th>Created</th></tr>
                    </thead>
                    <tbody>
                      {forCustomer.docs.map(d => (
                        <tr
                          key={d.id}
                          onClick={() => navigate(`/app/documents/${d.id}`)}
                          style={{ cursor: 'pointer' }}
                        >
                          <td style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12.5 }}>
                            {d.reference ?? 'Open'}
                          </td>
                          <td className="gp-title">{documentLabel(d)}</td>
                          <td><span className="gp-pill">{d.status ?? '—'}</span></td>
                          <td className="gp-num" style={{ textAlign: 'right' }}>
                            {isGasForm(d) ? '—' : formatMoney(resolveDocumentGrandTotal(d))}
                          </td>
                          <td className="gp-num">{fmtDate(d.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
            </Panel>

            <Panel title={`Jobs (${forCustomer.jobs.length})`}>
              {forCustomer.jobs.length === 0
                ? <Empty>No jobs for this customer.</Empty>
                : (
                  <table className="gp-table">
                    <thead><tr><th>Job</th><th>Status</th><th>Scheduled</th></tr></thead>
                    <tbody>
                      {forCustomer.jobs.map(j => (
                        <tr key={j.id}>
                          <td className="gp-title">{j.title || '(untitled)'}</td>
                          <td><span className="gp-pill">{j.status ?? '—'}</span></td>
                          <td className="gp-num">{fmtDate(j.scheduled_date)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
            </Panel>
          </div>
        ) : (
          <div className="gp-card p-6">
            <p className="gp-muted text-sm">Select a customer to see their history.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function Field({ label, value }) {
  return (
    <div>
      <p className="gp-label">{label}</p>
      <p className="gp-title">{value || '—'}</p>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div>
      <p className="gp-label">{label}</p>
      <p className="gp-title gp-num" style={{ fontSize: 20, fontWeight: 700 }}>{value}</p>
    </div>
  );
}

function Panel({ title, children }) {
  return (
    <div className="gp-card overflow-hidden">
      <h3 className="gp-title" style={{ fontWeight: 600, padding: '14px 14px 8px' }}>{title}</h3>
      <div className="overflow-x-auto">{children}</div>
    </div>
  );
}

function Empty({ children }) {
  return <p className="gp-muted text-sm" style={{ padding: '0 14px 16px' }}>{children}</p>;
}

function fmtDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
