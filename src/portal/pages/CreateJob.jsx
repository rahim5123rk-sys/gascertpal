import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import CustomerPicker from '../CustomerPicker';
import NewCustomerModal from '../NewCustomerModal';
import { resolveAssignees } from '../lib/jobs';
import { JOB_STATUSES } from '../lib/statuses';

/**
 * Book a job, or change one.
 *
 * Same component for both, switched by the route, as the document form is —
 * the fields are identical and a second screen would be this one twice.
 *
 * Fields and their types match the app's job screen so a job booked here is
 * the same row: scheduled_date is epoch milliseconds, the reference comes from
 * the shared atomic counter, and the customer snapshot has the shape the app's
 * load path expects.
 */

// Statuses come from lib/statuses.js, which takes them from the app. This
// list used to be invented here — 'Scheduled', 'Completed' — and the app looks
// a job's status up in a map keyed by the stored value, so a job marked
// "Completed" on the web displayed as "Pending" on the phone.
const DURATIONS = [30, 60, 90, 120, 180, 240, 480];

export default function CreateJob() {
  const { id: editId } = useParams();
  const isEditing = !!editId;
  const { profile } = useOutletContext() ?? {};
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [customers, setCustomers] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [addingCustomer, setAddingCustomer] = useState(false);

  const [title, setTitle] = useState('');
  const [customerId, setCustomerId] = useState(() => params.get('customer') ?? '');
  const [date, setDate] = useState(() => {
    // The diary links here with the day already chosen, which is the whole
    // point of booking from a calendar rather than retyping the date.
    const given = params.get('date');
    return /^\d{4}-\d{2}-\d{2}$/.test(given ?? '') ? given : localDateValue(new Date());
  });
  const [time, setTime] = useState('09:00');
  const [duration, setDuration] = useState(60);
  const [status, setStatus] = useState('pending');
  const [assignedTo, setAssignedTo] = useState('');
  const [price, setPrice] = useState('');
  const [notes, setNotes] = useState('');

  const [reference, setReference] = useState('');
  // The whole assigned_to array as loaded. The dropdown picks one worker, so
  // saving from it would drop everyone else off a job assigned to a team.
  const [originalAssignedTo, setOriginalAssignedTo] = useState(null);
  const [saving, setSaving] = useState(false);
  const [loadingJob, setLoadingJob] = useState(isEditing);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);

  useEffect(() => {
    if (!profile?.company_id) return;
    let cancelled = false;
    (async () => {
      const [c, w] = await Promise.all([
        supabase.from('customers')
          .select('id, name, company_name, email, phone, address_line_1, address_line_2, city, region, postal_code, address')
          .eq('company_id', profile.company_id)
          .order('name', { ascending: true })
          .limit(2000),
        supabase.from('profiles')
          .select('id, display_name, email, role')
          .eq('company_id', profile.company_id)
          .order('display_name', { ascending: true }),
      ]);
      if (cancelled) return;
      setCustomers(c.data ?? []);
      setWorkers(w.data ?? []);
    })();
    return () => { cancelled = true; };
  }, [profile?.company_id]);

  // A preview only. The number is taken and advanced at save, so opening the
  // form and walking away does not burn a job number.
  useEffect(() => {
    if (!profile?.company_id || isEditing) return;
    let cancelled = false;
    supabase
      .from('companies').select('settings').eq('id', profile.company_id).maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setReference(jobReference(data?.settings?.nextJobNumber || 1));
      });
    return () => { cancelled = true; };
  }, [profile?.company_id, isEditing]);

  useEffect(() => {
    if (!editId) return;
    let cancelled = false;
    (async () => {
      setLoadingJob(true);
      try {
        const { data, error: qErr } = await supabase
          .from('jobs')
          .select('id, reference, title, customer_id, status, scheduled_date, estimated_duration, price, notes, assigned_to')
          .eq('id', editId)
          .maybeSingle();
        if (qErr) throw qErr;
        if (!data) throw new Error('That job could not be found.');
        if (cancelled) return;

        setReference(data.reference ?? '');
        setTitle(data.title ?? '');
        setCustomerId(data.customer_id ?? '');
        setStatus(data.status ?? 'pending');
        setDuration(data.estimated_duration ?? 60);
        setPrice(data.price == null ? '' : String(data.price));
        setNotes(data.notes ?? '');
        // assigned_to is an array of worker ids on the row.
        setOriginalAssignedTo(Array.isArray(data.assigned_to) ? data.assigned_to : null);
        setAssignedTo(Array.isArray(data.assigned_to) ? (data.assigned_to[0] ?? '') : (data.assigned_to ?? ''));
        if (data.scheduled_date) {
          const when = new Date(data.scheduled_date);
          setDate(localDateValue(when));
          setTime(`${pad(when.getHours())}:${pad(when.getMinutes())}`);
        }
      } catch (e) {
        if (!cancelled) setError(e?.message ?? 'Could not load the job');
      } finally {
        if (!cancelled) setLoadingJob(false);
      }
    })();
    return () => { cancelled = true; };
  }, [editId]);

  const customer = useMemo(
    () => customers.find(c => c.id === customerId) ?? null,
    [customers, customerId],
  );

  const canSave = !!title.trim() && !!date && !saving;

  async function save() {
    if (!profile?.company_id) return;
    setSaving(true);
    setError(null);
    try {
      let finalRef = reference;
      let usedNumber = null;
      if (!isEditing) {
        const taken = await reserveJobNumber(profile.company_id);
        finalRef = taken.reference;
        usedNumber = taken.number;
      }

      // Built from local date and time parts, not parsed from a string, so the
      // stored instant is the one the engineer chose in their own timezone.
      const [y, m, d] = date.split('-').map(Number);
      const [hh, mm] = (time || '09:00').split(':').map(Number);
      const when = new Date(y, (m ?? 1) - 1, d ?? 1, hh ?? 9, mm ?? 0, 0, 0);

      const payload = {
        company_id: profile.company_id,
        reference: finalRef,
        title: title.trim(),
        customer_id: customerId || null,
        customer_snapshot: buildSnapshot(customer),
        // An array, as the app writes it. Falls back to whoever is booking,
        // because an unassigned job shows up for nobody.
        //
        // On an edit where the selection has not moved, the original array is
        // written back verbatim: the dropdown shows one worker, so rebuilding
        // from it would quietly unassign everyone else from a team job.
        assigned_to: resolveAssignees({
          selected: assignedTo,
          original: originalAssignedTo,
          fallback: profile.id,
        }),
        status,
        scheduled_date: when.getTime(),
        estimated_duration: Number(duration) || 60,
        price: price.trim() ? parseFloat(price) : null,
        notes: notes.trim() || null,
      };

      const write = isEditing
        ? supabase.from('jobs').update(payload).eq('id', editId).select('id, reference, title').single()
        : supabase.from('jobs').insert(payload).select('id, reference, title').single();

      const { data, error: wErr } = await write;
      if (wErr) throw wErr;

      // Advanced only once the job exists, so a failed insert leaves the
      // numbering alone. Same order as the app's create screen.
      if (usedNumber != null) {
        await advanceJobNumber(profile.company_id, usedNumber);
      }

      setSaved(data);
    } catch (e) {
      setError(/fetch|network/i.test(e?.message ?? '')
        ? "Couldn't reach the server, so nothing was saved."
        : e?.message ?? 'Could not save the job');
    } finally {
      setSaving(false);
    }
  }

  if (saved) {
    return (
      <div className="p-6 max-w-[700px] mx-auto">
        <div className="gp-card p-6">
          <h1 className="gp-h1">Job {isEditing ? 'updated' : 'booked'}</h1>
          <p className="text-sm gp-title mt-2" role="status">
            {saved.reference} — {saved.title}
          </p>
          <div className="flex flex-wrap gap-2 mt-5">
            <button className="gp-btn gp-btn-primary" onClick={() => navigate('/app/jobs')}>
              Back to jobs
            </button>
            <button className="gp-btn gp-btn-ghost" onClick={() => navigate('/app')}>
              Open the diary
            </button>
            {!isEditing && (
              <button
                className="gp-btn gp-btn-ghost"
                onClick={() => {
                  setSaved(null); setTitle(''); setCustomerId('');
                  setNotes(''); setPrice('');
                }}
              >
                Book another
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-[900px] mx-auto">
      {addingCustomer && (
        <NewCustomerModal
          companyId={profile?.company_id}
          onClose={() => setAddingCustomer(false)}
          onCreated={created => {
            setCustomers(list => [...list, created].sort(
              (a, b) => String(a.name ?? '').localeCompare(String(b.name ?? '')),
            ));
            setCustomerId(created.id);
            setAddingCustomer(false);
          }}
        />
      )}

      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="gp-h1">{isEditing ? `Edit ${reference || 'job'}` : 'New job'}</h1>
          <p className="text-sm gp-muted mt-0.5">
            {isEditing
              ? (loadingJob ? 'Loading…' : status)
              : (reference ? `Will be ${reference}` : '')}
          </p>
        </div>
        <button className="gp-btn gp-btn-ghost" onClick={() => navigate('/app/jobs')}>
          Cancel
        </button>
      </div>

      {error && (
        <div className="gp-card p-3 mb-4 text-sm" style={{ color: 'var(--gp-danger)' }}>{error}</div>
      )}

      <div className="gp-card p-5 space-y-4">
        <div>
          <label htmlFor="job-title" className="gp-label block mb-1.5">What is the job</label>
          <input
            id="job-title"
            name="title"
            className="gp-input"
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Boiler service, landlord certificate, breakdown…"
          />
        </div>

        <CustomerPicker
          customers={customers}
          value={customerId}
          onChange={setCustomerId}
          onAddNew={() => setAddingCustomer(true)}
          inputId="job-customer"
        />

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="job-date" className="gp-label block mb-1.5">Date</label>
            <input
              id="job-date" name="date" type="date" className="gp-input"
              value={date} onChange={e => setDate(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="job-time" className="gp-label block mb-1.5">Start time</label>
            <input
              id="job-time" name="time" type="time" className="gp-input"
              value={time} onChange={e => setTime(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="job-duration" className="gp-label block mb-1.5">Expected length</label>
            <select
              id="job-duration" name="duration" className="gp-input"
              value={duration} onChange={e => setDuration(Number(e.target.value))}
            >
              {DURATIONS.map(mins => (
                <option key={mins} value={mins}>
                  {mins < 60 ? `${mins} minutes` : mins === 60 ? '1 hour' : `${mins / 60} hours`}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="job-status" className="gp-label block mb-1.5">Status</label>
            <select
              id="job-status" name="status" className="gp-input"
              value={status} onChange={e => setStatus(e.target.value)}
            >
              {JOB_STATUSES.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="job-assigned" className="gp-label block mb-1.5">Assigned to</label>
            <select
              id="job-assigned" name="assignedTo" className="gp-input"
              value={assignedTo} onChange={e => setAssignedTo(e.target.value)}
            >
              <option value="">Me</option>
              {workers.map(w => (
                <option key={w.id} value={w.id}>
                  {w.display_name || w.email || w.id}{w.role === 'admin' ? ' (admin)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="job-price" className="gp-label block mb-1.5">Price</label>
            <input
              id="job-price" name="price" className="gp-input gp-num" inputMode="decimal"
              value={price} onChange={e => setPrice(e.target.value)} placeholder="Optional"
            />
          </div>
        </div>

        <div>
          <label htmlFor="job-notes" className="gp-label block mb-1.5">Notes</label>
          <textarea
            id="job-notes" name="notes" className="gp-input" rows={3}
            value={notes} onChange={e => setNotes(e.target.value)}
            placeholder="Access details, what to bring, anything the engineer needs"
          />
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button className="gp-btn gp-btn-primary" disabled={!canSave} onClick={save}>
            {saving ? 'Saving…' : isEditing ? 'Save changes' : 'Book job'}
          </button>
          {!canSave && !saving && (
            <span className="text-xs gp-muted self-center">
              {!title.trim() ? 'Give the job a title to save.' : ''}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

/** yyyy-mm-dd from local parts, not an ISO slice, which shifts to UTC. */
function localDateValue(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function pad(n) {
  return String(n).padStart(2, '0');
}

/** The customer_snapshot shape the app writes, so the app can edit this job. */
function buildSnapshot(customer) {
  if (!customer) return null;
  const combined = [
    customer.address_line_1, customer.address_line_2,
    customer.city, customer.region, customer.postal_code,
  ].filter(Boolean).join(', ');
  return {
    name: (customer.name || customer.company_name || '').trim(),
    company_name: (customer.company_name || '').trim(),
    address_line_1: (customer.address_line_1 || '').trim(),
    address_line_2: (customer.address_line_2 || '').trim(),
    city: (customer.city || '').trim(),
    region: (customer.region || '').trim(),
    postal_code: (customer.postal_code || '').trim().toUpperCase(),
    phone: (customer.phone || '').trim(),
    email: (customer.email || '').trim(),
    billing_address_line_1: (customer.address_line_1 || '').trim(),
    billing_city: (customer.city || '').trim(),
    billing_postal_code: (customer.postal_code || '').trim().toUpperCase(),
    address: combined || customer.address || 'No address provided',
  };
}

/**
 * The app's reference format, from the app's counter.
 *
 * Deliberately not the get_next_job_reference RPC: that migration shipped but
 * nothing calls it, and it emits JOB-0001 off its own counter while every job
 * created on a phone is JR-0001 off companies.settings.nextJobNumber. Using
 * the RPC here would give one company two unrelated numbering series.
 */
function jobReference(number) {
  return `JR-${String(number).padStart(4, '0')}`;
}

/**
 * Take the next free job number.
 *
 * settings.nextJobNumber is a read-modify-write, so two people booking at once
 * can read the same number. Checking whether the reference already exists
 * closes that window and also repairs a counter that has drifted behind the
 * jobs already in the table — which happens if a write failed after the insert.
 */
async function reserveJobNumber(companyId) {
  const { data: company } = await supabase
    .from('companies').select('settings').eq('id', companyId).maybeSingle();

  let number = Number(company?.settings?.nextJobNumber) || 1;

  for (let attempt = 0; attempt < 25; attempt += 1) {
    const reference = jobReference(number);
    const { data: clash } = await supabase
      .from('jobs').select('id')
      .eq('company_id', companyId).eq('reference', reference)
      .limit(1).maybeSingle();
    if (!clash) return { reference, number };
    number += 1;
  }
  // Past 25 collisions something is wrong with the counter, not with this
  // booking; a timestamp suffix keeps the job savable and visibly odd.
  return { reference: `JR-${Date.now().toString().slice(-6)}`, number };
}

/** Move the counter past the number this job took. */
async function advanceJobNumber(companyId, usedNumber) {
  const { data: company } = await supabase
    .from('companies').select('settings').eq('id', companyId).maybeSingle();
  const settings = company?.settings ?? {};
  // Never move the counter backwards: another booking may have advanced it
  // past us while this one was saving.
  const next = Math.max(Number(settings.nextJobNumber) || 1, usedNumber + 1);
  await supabase
    .from('companies')
    .update({ settings: { ...settings, nextJobNumber: next } })
    .eq('id', companyId);
}
