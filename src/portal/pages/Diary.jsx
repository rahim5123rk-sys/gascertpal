import { useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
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
  // Native HTML5 drag rather than a library: a month grid needs one drag type
  // and nothing a library adds would be used.
  const [dragging, setDragging] = useState(null);
  const [dropTarget, setDropTarget] = useState(null);
  const [saving, setSaving] = useState(false);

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

  /**
   * Move a job to another day.
   *
   * The new timestamp keeps the original time of day — an 09:00 job dragged to
   * Thursday is 09:00 on Thursday, not midnight. scheduled_date is epoch
   * milliseconds, so this writes a number.
   *
   * The grid updates first and rolls back if the write fails. Dragging that
   * appears to do nothing is worse than dragging that visibly undoes itself.
   */
  async function moveJob(job, targetDate) {
    const original = new Date(job.scheduled_date);
    const next = new Date(targetDate);
    next.setHours(
      original.getHours(), original.getMinutes(),
      original.getSeconds(), original.getMilliseconds(),
    );
    const ms = next.getTime();
    if (ms === job.scheduled_date) return;

    setSaving(true);
    setError(null);
    setJobs(list => list.map(j => (j.id === job.id ? { ...j, scheduled_date: ms } : j)));

    const { error: upErr } = await supabase
      .from('jobs')
      .update({ scheduled_date: ms })
      .eq('id', job.id);

    if (upErr) {
      setJobs(list => list.map(j => (j.id === job.id ? { ...j, scheduled_date: job.scheduled_date } : j)));
      setError(/fetch|network/i.test(upErr.message ?? '')
        ? "Couldn't reach the server, so the job hasn't moved."
        : upErr.message ?? "Couldn't move that job.");
    }
    setSaving(false);
  }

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
            {loading
              ? 'Loading…'
              : saving
                ? 'Moving…'
                : `${jobs.length} job${jobs.length === 1 ? '' : 's'} this view · drag to reschedule`}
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
          <Link to="/app/jobs/new" className="gp-btn gp-btn-primary">New job</Link>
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
                onDragOver={e => {
                  if (!dragging) return;
                  e.preventDefault();          // without this the drop never fires
                  setDropTarget(key);
                }}
                onDragLeave={() => setDropTarget(t => (t === key ? null : t))}
                onDrop={e => {
                  e.preventDefault();
                  setDropTarget(null);
                  if (dragging) moveJob(dragging, date);
                  setDragging(null);
                }}
                style={{
                  minHeight: 118,
                  padding: 8,
                  outline: dropTarget === key ? '2px solid var(--gp-accent)' : 'none',
                  outlineOffset: '-2px',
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
                      draggable
                      onDragStart={e => {
                        setDragging(job);
                        // Firefox will not start a drag without data set.
                        e.dataTransfer.setData('text/plain', job.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => { setDragging(null); setDropTarget(null); }}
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
                        cursor: dragging?.id === job.id ? 'grabbing' : 'grab',
                        opacity: dragging?.id === job.id ? 0.4 : 1,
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
        <DayPanel
          selected={selected}
          onClose={() => setSelected(null)}
          onMove={(job, dateStr) => {
            const [y, m, d] = dateStr.split('-').map(Number);
            if (!y || !m || !d) return;
            moveJob(job, new Date(y, m - 1, d));
            setSelected(null);
          }}
        />
      )}
    </div>
  );
}

function DayPanel({ selected, onClose, onMove }) {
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
          <div className="flex items-center gap-2">
            {selected.__day && (
              <Link
                to={`/app/jobs/new?date=${isoDay(selected.__day)}`}
                className="gp-btn gp-btn-primary"
                style={{ padding: '4px 10px' }}
              >
                New job
              </Link>
            )}
            <button className="gp-btn gp-btn-ghost" style={{ padding: '4px 10px' }} onClick={onClose}>
              Close
            </button>
          </div>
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
              <div className="flex items-center gap-2 mt-2">
                <span className="gp-pill">{job.status ?? 'unknown'}</span>
                <Link
                  to={`/app/jobs/${job.id}/edit`}
                  className="text-xs"
                  style={{ color: 'var(--gp-accent)' }}
                >
                  Edit job
                </Link>
              </div>

              <div className="mt-3">
                <label
                  htmlFor={`reschedule-${job.id}`}
                  className="gp-label block mb-1.5"
                >
                  Reschedule
                </label>
                <input
                  id={`reschedule-${job.id}`}
                  name={`reschedule-${job.id}`}
                  type="date"
                  className="gp-input"
                  defaultValue={inputDate(job.scheduled_date)}
                  onChange={e => { if (e.target.value) onMove?.(job, e.target.value); }}
                />
              </div>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}

/** yyyy-mm-dd in local time, which is what <input type="date"> expects. */
function inputDate(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '';
  return dayKey(d);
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

/** yyyy-mm-dd from a local day key, so the prefilled date is the day clicked. */
function isoDay(value) {
  const d = new Date(value);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
