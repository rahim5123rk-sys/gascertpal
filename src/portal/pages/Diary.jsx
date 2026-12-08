import { useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { supabase } from '../../lib/supabase';

/**
 * A month grid of scheduled work.
 *
 * This is the clearest case for the web version existing. The phone shows an
 * agenda — one day after another, scrolled — because a month grid on a 390px
 * screen gives each day about 50px and is unreadable. On a laptop the whole
 * month fits at once, which is how you actually plan a week: by looking at
 * where the gaps are.
 */

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const STATUS_TONE = {
  completed: 'var(--gp-success)',
  'in progress': 'var(--gp-accent)',
  cancelled: 'var(--gp-danger)',
};

export default function Diary() {
  const { profile } = useOutletContext() ?? {};
  const [cursor, setCursor] = useState(() => startOfMonth(new Date()));
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);

  // Fetch the visible grid's full span, not just the month: the grid shows
  // trailing days from the previous month and leading days from the next, and
  // a job sitting in those cells would otherwise be invisible.
  const span = useMemo(() => gridSpan(cursor), [cursor]);

  useEffect(() => {
    if (!profile?.company_id) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const { data, error: qErr } = await supabase
          .from('jobs')
          .select('id, title, reference, status, scheduled_date, customer_snapshot')
          .eq('company_id', profile.company_id)
          // scheduled_date is a bigint of epoch milliseconds, not a
          // timestamp — jobs are written with scheduledDate.getTime(). An ISO
          // string here fails with "invalid input syntax for type bigint".
          .gte('scheduled_date', span.start.getTime())
          .lte('scheduled_date', span.end.getTime())
          .order('scheduled_date', { ascending: true });
        if (qErr) throw qErr;
        if (!cancelled) setJobs(data ?? []);
      } catch (e) {
        if (!cancelled) {
          setError(/fetch|network/i.test(e?.message ?? '')
            ? "Couldn't reach the server. Check your connection."
            : e?.message ?? 'Could not load the diary');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [profile?.company_id, span.start, span.end]);

  const byDay = useMemo(() => {
    const map = new Map();
    for (const job of jobs) {
      if (!job.scheduled_date) continue;
      const key = dayKey(new Date(job.scheduled_date));
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(job);
    }
    return map;
  }, [jobs]);

  const cells = useMemo(() => {
    const out = [];
    const d = new Date(span.start);
    while (d <= span.end) {
      out.push(new Date(d));
      d.setDate(d.getDate() + 1);
    }
    return out;
  }, [span]);

  const todayKey = dayKey(new Date());
  const monthLabel = cursor.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

  function shiftMonth(delta) {
    setCursor(c => {
      const next = new Date(c);
      next.setMonth(next.getMonth() + delta);
      return startOfMonth(next);
    });
  }

  return (
    <div className="p-6 max-w-[1500px] mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="gp-h1">Diary</h1>
          <p className="text-sm gp-muted mt-0.5">
            {loading ? 'Loading…' : `${jobs.length} job${jobs.length === 1 ? '' : 's'} this view`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button className="gp-btn gp-btn-ghost" onClick={() => shiftMonth(-1)} aria-label="Previous month">←</button>
          <span className="gp-title font-semibold" style={{ minWidth: 150, textAlign: 'center' }}>
            {monthLabel}
          </span>
          <button className="gp-btn gp-btn-ghost" onClick={() => shiftMonth(1)} aria-label="Next month">→</button>
          <button
            className="gp-btn gp-btn-ghost"
            onClick={() => setCursor(startOfMonth(new Date()))}
          >
            Today
          </button>
        </div>
      </div>

      {error && (
        <div className="gp-card p-3 mb-4 text-sm" style={{ color: 'var(--gp-danger)' }}>{error}</div>
      )}

      <div className="gp-card overflow-hidden">
        <div className="grid grid-cols-7" style={{ borderBottom: '1px solid var(--gp-divider)' }}>
          {WEEKDAYS.map(day => (
            <div key={day} className="gp-label" style={{ padding: '10px 12px', textAlign: 'left' }}>
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {cells.map((date, i) => {
            const key = dayKey(date);
            const dayJobs = byDay.get(key) ?? [];
            const inMonth = date.getMonth() === cursor.getMonth();
            const isToday = key === todayKey;

            return (
              <div
                key={key}
                style={{
                  minHeight: 118,
                  padding: 8,
                  borderRight: (i + 1) % 7 === 0 ? 'none' : '1px solid var(--gp-divider)',
                  borderBottom: '1px solid var(--gp-divider)',
                  // Days outside the month stay visible but recede, so the
                  // grid reads as a continuous calendar rather than a month
                  // floating in blank cells.
                  background: inMonth ? 'transparent' : 'var(--gp-elevated)',
                  opacity: inMonth ? 1 : 0.55,
                }}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span
                    className="gp-num"
                    style={{
                      fontSize: 13,
                      fontWeight: isToday ? 700 : 500,
                      color: isToday ? 'var(--gp-card)' : 'var(--gp-muted)',
                      background: isToday ? 'var(--gp-accent)' : 'transparent',
                      borderRadius: 999,
                      padding: isToday ? '1px 7px' : 0,
                    }}
                  >
                    {date.getDate()}
                  </span>
                  {dayJobs.length > 2 && (
                    <span className="text-[10px] gp-muted">{dayJobs.length}</span>
                  )}
                </div>

                <div className="space-y-1">
                  {dayJobs.slice(0, 3).map(job => (
                    <button
                      key={job.id}
                      onClick={() => setSelected(job)}
                      title={`${job.title ?? 'Untitled'} — ${job.customer_snapshot?.name ?? ''}`}
                      style={{
                        display: 'block',
                        width: '100%',
                        textAlign: 'left',
                        fontSize: 11.5,
                        lineHeight: 1.3,
                        padding: '3px 6px',
                        borderRadius: 6,
                        background: 'var(--gp-primary-wash)',
                        color: 'var(--gp-title)',
                        borderLeft: `2px solid ${STATUS_TONE[String(job.status ?? '').toLowerCase()] ?? 'var(--gp-accent)'}`,
                        cursor: 'pointer',
                        overflow: 'hidden',
                        whiteSpace: 'nowrap',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {job.title || job.customer_snapshot?.name || 'Job'}
                    </button>
                  ))}
                  {dayJobs.length > 3 && (
                    <button
                      onClick={() => setSelected({ __day: key, jobs: dayJobs })}
                      className="text-[11px]"
                      style={{ color: 'var(--gp-accent)', cursor: 'pointer' }}
                    >
                      +{dayJobs.length - 3} more
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {selected && (
        <DayPanel selected={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}

function DayPanel({ selected, onClose }) {
  const list = selected.__day ? selected.jobs : [selected];
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(15,23,42,.45)' }}
      onClick={onClose}
    >
      <div className="gp-card p-5 w-full max-w-md" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <h2 className="gp-h1" style={{ fontSize: 18 }}>
            {selected.__day
              ? new Date(selected.__day).toLocaleDateString('en-GB', {
                  weekday: 'long', day: 'numeric', month: 'long',
                })
              : 'Job'}
          </h2>
          <button className="gp-btn gp-btn-ghost" style={{ padding: '4px 10px' }} onClick={onClose}>
            Close
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {list.map(job => (
            <div key={job.id} style={{ borderTop: '1px solid var(--gp-divider)', paddingTop: 12 }}>
              <p className="gp-title font-semibold">{job.title || '(untitled)'}</p>
              <p className="text-sm gp-muted">
                {job.customer_snapshot?.name ?? 'No customer'}
                {job.reference ? ` · ${job.reference}` : ''}
              </p>
              {job.customer_snapshot && (
                <p className="text-sm gp-muted mt-0.5">
                  {[job.customer_snapshot.address_line_1, job.customer_snapshot.city]
                    .filter(Boolean).join(', ')}
                </p>
              )}
              <span className="gp-pill mt-2">{job.status ?? 'unknown'}</span>
            </div>
          ))}
        </div>

        <p className="text-xs gp-muted mt-4">
          Rescheduling by dragging comes next. For now, change a job in the app.
        </p>
      </div>
    </div>
  );
}

function startOfMonth(date) {
  const d = new Date(date);
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Monday-start grid covering the whole month plus the partial weeks either side. */
function gridSpan(monthStart) {
  const start = new Date(monthStart);
  const lead = (start.getDay() + 6) % 7; // Monday = 0
  start.setDate(start.getDate() - lead);
  start.setHours(0, 0, 0, 0);

  const monthEnd = new Date(monthStart);
  monthEnd.setMonth(monthEnd.getMonth() + 1);
  monthEnd.setDate(0);
  const trail = 6 - ((monthEnd.getDay() + 6) % 7);
  const end = new Date(monthEnd);
  end.setDate(end.getDate() + trail);
  end.setHours(23, 59, 59, 999);

  return { start, end };
}

/**
 * Local calendar day, not an ISO slice.
 *
 * toISOString() converts to UTC first, so a job scheduled at 00:30 local in
 * winter lands on the previous day — the bug the app already fixed in
 * formatLocalDateKey.
 */
function dayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
