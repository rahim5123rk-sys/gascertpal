import { useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import StatusPicker from '../StatusPicker';
import { JOB_STATUSES, statusLabel } from '../lib/statuses';

/**
 * The jobs list, laid out for a laptop.
 *
 * The phone shows jobs as a vertical stack of cards, one at a time, because
 * that is what a thumb can handle. On a wide screen the same data fits in a
 * table where you can compare rows at a glance, sort by any column, and see
 * thirty jobs at once instead of four — which is the actual reason to open
 * this on a computer.
 */


export default function Jobs() {
  const { profile } = useOutletContext() ?? {};
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sort, setSort] = useState({ key: 'scheduled_date', dir: 'desc' });

  useEffect(() => {
    if (!profile?.company_id) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const { data, error: qErr } = await supabase
          .from('jobs')
          .select('id, title, reference, status, scheduled_date, customer_snapshot, created_at')
          .eq('company_id', profile.company_id)
          .order('scheduled_date', { ascending: false })
          .limit(500);
        if (qErr) throw qErr;
        if (!cancelled) setRows(data ?? []);
      } catch (e) {
        if (!cancelled) {
          setError(
            /fetch|network/i.test(e?.message ?? '')
              ? "Couldn't reach the server. Check your connection and try again."
              : e?.message ?? 'Could not load jobs',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [profile?.company_id]);

  const statuses = useMemo(() => {
    const seen = new Set(rows.map(r => r.status).filter(Boolean));
    return ['all', ...[...seen].sort()];
  }, [rows]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    let out = rows;

    if (statusFilter !== 'all') out = out.filter(r => r.status === statusFilter);

    if (term) {
      // Every word must appear somewhere, in any order — so "baker london"
      // finds "12 Baker Street, London" the way the app's search does.
      const words = term.split(/\s+/).filter(Boolean);
      out = out.filter(row => {
        const haystack = [
          row.title, row.reference,
          row.customer_snapshot?.name,
          row.customer_snapshot?.address,
          row.customer_snapshot?.city,
          row.customer_snapshot?.postal_code,
        ].filter(Boolean).join(' ').toLowerCase();
        return words.every(w => haystack.includes(w));
      });
    }

    const { key, dir } = sort;
    return [...out].sort((a, b) => {
      const av = key === 'customer' ? (a.customer_snapshot?.name ?? '') : (a[key] ?? '');
      const bv = key === 'customer' ? (b.customer_snapshot?.name ?? '') : (b[key] ?? '');
      // scheduled_date is epoch milliseconds. Comparing as strings happens to
      // work while every value has 13 digits, and breaks silently the moment
      // one does not — so compare numbers as numbers.
      const cmp = typeof av === 'number' && typeof bv === 'number'
        ? av - bv
        : String(av).localeCompare(String(bv));
      return dir === 'asc' ? cmp : -cmp;
    });
  }, [rows, search, statusFilter, sort]);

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
      {sort.key === sortKey && (
        <span aria-hidden="true" style={{ marginLeft: 4 }}>{sort.dir === 'asc' ? '↑' : '↓'}</span>
      )}
    </th>
  );

  return (
    <div className="p-6 max-w-[1500px] mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div className="flex items-end gap-4">
          <div>
            <h1 className="gp-h1">Jobs</h1>
            <p className="text-sm gp-muted mt-0.5">
              {loading ? 'Loading…' : `${visible.length} of ${rows.length}`}
            </p>
          </div>
          <Link to="/app/jobs/new" className="gp-btn gp-btn-primary">New job</Link>
        </div>

        {/* Filters in one row above the table, where they govern everything
            below rather than being attached to a column. */}
        <div className="flex flex-wrap items-center gap-2">
          <input
            id="jobs-search"
            className="gp-input"
            style={{ width: 260 }}
            placeholder="Search jobs, customers, addresses…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <select
            id="jobs-status"
            className="gp-input"
            style={{ width: 'auto' }}
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
          >
            {statuses.map(s => (
              <option key={s} value={s}>
                {s === 'all' ? 'All statuses' : statusLabel(s)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div
          className="gp-card p-3 mb-4 text-sm"
          style={{ color: 'var(--gp-danger)', borderColor: 'var(--gp-danger)' }}
        >
          {error}
        </div>
      )}

      <div className="gp-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="gp-table">
            <thead>
              <tr>
                <Th label="Job" sortKey="title" />
                <Th label="Reference" sortKey="reference" />
                <Th label="Customer" sortKey="customer" />
                <Th label="Address" />
                <Th label="Status" sortKey="status" />
                <Th label="Scheduled" sortKey="scheduled_date" />
                <Th label="" />
              </tr>
            </thead>
            <tbody>
              {!loading && visible.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-center gp-muted" style={{ padding: 32 }}>
                    {rows.length === 0
                      ? 'No jobs yet.'
                      : 'No jobs match those filters.'}
                  </td>
                </tr>
              )}
              {visible.map(job => {
                const snap = job.customer_snapshot ?? {};
                return (
                  <tr key={job.id}>
                    <td className="gp-title" style={{ fontWeight: 600 }}>
                      <Link
                        to={`/app/jobs/${job.id}/edit`}
                        style={{ color: 'inherit', textDecoration: 'none' }}
                      >
                        {job.title || <span className="gp-muted">(untitled)</span>}
                      </Link>
                    </td>
                    <td style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12.5 }}>
                      {job.reference ?? '—'}
                    </td>
                    <td>{snap.name ?? '—'}</td>
                    <td className="gp-muted">
                      {[snap.address_line_1 ?? snap.address, snap.city].filter(Boolean).join(', ') || '—'}
                    </td>
                    <td>
                      {/* Changeable in place: marking a job done should not
                          mean opening a form that re-saves every field. */}
                      <StatusPicker
                        table="jobs"
                        id={job.id}
                        value={job.status}
                        options={JOB_STATUSES}
                        compact
                        onChanged={next => setRows(list => list.map(
                          r => (r.id === job.id ? {...r, status: next} : r),
                        ))}
                      />
                    </td>
                    <td className="gp-num">{fmtDate(job.scheduled_date)}</td>
                    <td style={{ textAlign: 'right' }}>
                      {/* The job title links here too, but a title does not
                          look like an action — this is the one that reads as
                          "you can change this". */}
                      <Link
                        to={`/app/jobs/${job.id}/edit`}
                        className="gp-btn gp-btn-ghost"
                        style={{ padding: '4px 12px', fontSize: 13 }}
                      >
                        Edit
                      </Link>
                    </td>
                  </tr>
                );
              })}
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
