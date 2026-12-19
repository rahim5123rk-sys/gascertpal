import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import StatusPicker from '../StatusPicker';
import {
  documentKind,
  documentLabel,
  formatMoney,
  isGasForm,
  matchesSearch,
  propertyAddressOf,
  resolveDocumentGrandTotal,
  siteAddressLine,
} from '../lib/documents';

const SELECT =
  'id, type, status, reference, created_at, updated_at, expiry_date, customer_snapshot, job_address, number, date, total, items, discount_percent, payment_info';

/**
 * One list component for both document sections.
 *
 * Certificates and invoices differ only in which rows they include and which
 * columns matter — the fetching, searching, sorting and empty states are
 * identical, and writing them twice would mean fixing every bug twice.
 *
 * `mode` is 'gas' for certificates or 'billing' for invoices and quotes.
 */
export default function DocumentList({ mode }) {
  const { profile } = useOutletContext() ?? {};
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState('all');
  const [sort, setSort] = useState({ key: 'created_at', dir: 'desc' });

  const isBilling = mode === 'billing';

  useEffect(() => {
    if (!profile?.company_id) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const { data, error: qErr } = await supabase
          .from('documents')
          .select(SELECT)
          .eq('company_id', profile.company_id)
          .order('created_at', { ascending: false })
          .limit(1000);
        if (qErr) throw qErr;
        if (!cancelled) setRows(data ?? []);
      } catch (e) {
        if (!cancelled) {
          setError(/fetch|network/i.test(e?.message ?? '')
            ? "Couldn't reach the server. Check your connection and try again."
            : e?.message ?? 'Could not load documents');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [profile?.company_id]);

  // Split with the app's own classifier, so a legacy gas form saved under the
  // 'quote' type lands among the certificates here exactly as it does there.
  const scoped = useMemo(
    () => rows.filter(row => (isBilling ? !isGasForm(row) : isGasForm(row))),
    [rows, isBilling],
  );

  const kinds = useMemo(() => {
    const seen = new Set(scoped.map(documentKind).filter(Boolean));
    return ['all', ...[...seen].sort()];
  }, [scoped]);

  const visible = useMemo(() => {
    let out = scoped;
    if (kindFilter !== 'all') out = out.filter(r => documentKind(r) === kindFilter);

    if (search.trim()) {
      out = out.filter(row => matchesSearch([
        row.reference,
        row.customer_snapshot?.name,
        row.customer_snapshot?.company_name,
        // The property, which for a certificate lives in the locked payload
        // and was previously in nothing that search could see — so a street
        // name found no certificates at all.
        propertyAddressOf(row),
        // And the landlord's own address, so searching either still works.
        row.customer_snapshot?.address_line_1,
        row.customer_snapshot?.city,
        row.customer_snapshot?.postal_code,
        documentLabel(row),
        row.status,
      ], search));
    }

    const { key, dir } = sort;
    return [...out].sort((a, b) => {
      let av;
      let bv;
      if (key === 'customer') {
        av = a.customer_snapshot?.name ?? '';
        bv = b.customer_snapshot?.name ?? '';
      } else if (key === 'total') {
        av = resolveDocumentGrandTotal(a);
        bv = resolveDocumentGrandTotal(b);
      } else if (key === 'kind') {
        av = documentLabel(a);
        bv = documentLabel(b);
      } else {
        av = a[key] ?? '';
        bv = b[key] ?? '';
      }
      const cmp = typeof av === 'number' && typeof bv === 'number'
        ? av - bv
        : String(av).localeCompare(String(bv));
      return dir === 'asc' ? cmp : -cmp;
    });
  }, [scoped, search, kindFilter, sort]);

  // Summed through the shared calculator, so the figure here agrees with the
  // PDF the customer received rather than the stored column.
  const outstanding = useMemo(() => {
    if (!isBilling) return null;
    return visible
      .filter(r => documentKind(r) === 'invoice' && String(r.status).toLowerCase() !== 'paid')
      .reduce((sum, r) => sum + resolveDocumentGrandTotal(r), 0);
  }, [visible, isBilling]);

  function toggleSort(key) {
    setSort(s => s.key === key
      ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' }
      : { key, dir: 'asc' });
  }

  const Th = ({ label, sortKey, align }) => (
    <th
      onClick={sortKey ? () => toggleSort(sortKey) : undefined}
      style={{
        cursor: sortKey ? 'pointer' : 'default',
        textAlign: align === 'right' ? 'right' : 'left',
        userSelect: 'none',
      }}
      aria-sort={sort.key === sortKey ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
    >
      {label}
      {sort.key === sortKey && <span aria-hidden="true" style={{ marginLeft: 4 }}>{sort.dir === 'asc' ? '↑' : '↓'}</span>}
    </th>
  );

  return (
    <div className="p-6 max-w-[1500px] mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="gp-h1">{isBilling ? 'Invoices & quotes' : 'Certificates'}</h1>
          <p className="text-sm gp-muted mt-0.5">
            {loading
              ? 'Loading…'
              : `${visible.length} of ${scoped.length}`}
            {outstanding > 0 && (
              <> · <span style={{ color: 'var(--gp-warning)' }}>{formatMoney(outstanding)} outstanding</span></>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isBilling ? (
            <>
              <Link to="/app/new/invoice" className="gp-btn gp-btn-primary">New invoice</Link>
              <Link to="/app/new/quote" className="gp-btn gp-btn-ghost">New quote</Link>
            </>
          ) : (
            <>
              <Link to="/app/new/cp12" className="gp-btn gp-btn-primary">New certificate</Link>
              <Link to="/app/new/service-record" className="gp-btn gp-btn-ghost">New service record</Link>
            </>
          )}
          <input
            id={`${mode}-search`}
            className="gp-input"
            style={{ width: 280 }}
            placeholder="Search reference, customer, address…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <select
            id={`${mode}-kind`}
            className="gp-input"
            style={{ width: 'auto' }}
            value={kindFilter}
            onChange={e => setKindFilter(e.target.value)}
          >
            {kinds.map(k => (
              <option key={k} value={k}>
                {k === 'all' ? 'All types' : (documentLabel({ type: k }) ?? k)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="gp-card p-3 mb-4 text-sm" style={{ color: 'var(--gp-danger)' }}>{error}</div>
      )}

      <div className="gp-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="gp-table">
            <thead>
              <tr>
                <Th label="Reference" sortKey="reference" />
                <Th label="Type" sortKey="kind" />
                <Th label="Customer" sortKey="customer" />
                <Th label="Property" />
                <Th label="Status" sortKey="status" />
                {isBilling && <Th label="Total" sortKey="total" align="right" />}
                <Th label={isBilling ? 'Issued' : 'Created'} sortKey="created_at" />
                {!isBilling && <Th label="Next due" sortKey="expiry_date" />}
                {isBilling && <Th label="" />}
              </tr>
            </thead>
            <tbody>
              {!loading && visible.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center gp-muted" style={{ padding: 32 }}>
                    {scoped.length === 0
                      ? isBilling
                        ? 'No invoices or quotes yet.'
                        : 'No certificates yet. Fill one in on the app and it will appear here.'
                      : 'Nothing matches those filters.'}
                  </td>
                </tr>
              )}
              {visible.map(doc => (
                <tr
                  key={doc.id}
                  onClick={() => navigate(`/app/documents/${doc.id}`)}
                  style={{ cursor: 'pointer' }}
                >
                  <td style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12.5 }}>
                    <Link
                      to={`/app/documents/${doc.id}`}
                      onClick={e => e.stopPropagation()}
                    >
                      {doc.reference ?? 'Open'}
                    </Link>
                  </td>
                  <td className="gp-title" style={{ fontWeight: 600 }}>{documentLabel(doc)}</td>
                  <td>{doc.customer_snapshot?.name ?? '—'}</td>
                  <td className="gp-muted">{siteAddressLine(doc) || '—'}</td>
                  <td onClick={e => e.stopPropagation()}>
                    {/* Billing documents get a picker; a certificate's status
                        is set at signing and is not the web's to change. */}
                    {isBilling ? (
                      <StatusPicker
                        table="documents"
                        id={doc.id}
                        value={doc.status}
                        kind={doc.type}
                        compact
                        onChanged={next => setRows(list => list.map(
                          r => (r.id === doc.id ? {...r, status: next} : r),
                        ))}
                      />
                    ) : (
                      <span className="gp-pill">{doc.status ?? '—'}</span>
                    )}
                  </td>
                  {isBilling && (
                    <td className="gp-num" style={{ textAlign: 'right' }}>
                      {formatMoney(resolveDocumentGrandTotal(doc))}
                    </td>
                  )}
                  <td className="gp-num">{fmtDate(doc.created_at)}</td>
                  {/* The raw column, which is a full ISO timestamp on rows
                      written with one. fmtDate was right here in the file and
                      every other date already used it. */}
                  {!isBilling && <td className="gp-num">{fmtDate(doc.expiry_date)}</td>}
                  {isBilling && (
                    <td style={{ textAlign: 'right' }}>
                      {/* Editing used to mean opening the document and finding
                          a ghost button among three others. Certificates have
                          no Edit because the portal has no form builders. */}
                      <Link
                        to={`/app/edit/${doc.id}`}
                        onClick={e => e.stopPropagation()}
                        className="gp-btn gp-btn-ghost"
                        style={{ padding: '4px 12px', fontSize: 13 }}
                      >
                        Edit
                      </Link>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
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
