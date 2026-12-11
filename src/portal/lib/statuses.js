// The status values the app actually stores, and the labels it shows.
//
// Taken from the app rather than invented, because the app looks statuses up
// in a map keyed by the stored value: STATUS_CONFIG[job.status] on the job
// screen, and a fixed list on the document screen. A value the app does not
// recognise does not display as itself — a job set to "Completed" from the web
// fell back to showing "Pending" on the phone, because the app's key is
// "complete". That is what this module exists to prevent.
//
// Labels and values are therefore separate: the stored value is the app's, and
// the label is what a person reads.

/** Jobs: lowercase snake_case, from STATUS_CONFIG in the app's job screen. */
export const JOB_STATUSES = [
  {value: 'pending', label: 'Pending'},
  {value: 'in_progress', label: 'In Progress'},
  {value: 'complete', label: 'Complete'},
  {value: 'paid', label: 'Paid'},
  {value: 'cancelled', label: 'Cancelled'},
];

/** Invoices: title case, from INVOICE_STATUSES on the document screen. */
export const INVOICE_STATUSES = [
  {value: 'Draft', label: 'Draft'},
  {value: 'Sent', label: 'Sent'},
  {value: 'Unpaid', label: 'Unpaid'},
  {value: 'Paid', label: 'Paid'},
  {value: 'Overdue', label: 'Overdue'},
];

/** Quotes: a quote is accepted or declined, never paid. */
export const QUOTE_STATUSES = [
  {value: 'Draft', label: 'Draft'},
  {value: 'Sent', label: 'Sent'},
  {value: 'Accepted', label: 'Accepted'},
  {value: 'Declined', label: 'Declined'},
];

export function statusesFor(kind) {
  if (kind === 'quote') return QUOTE_STATUSES;
  if (kind === 'invoice') return INVOICE_STATUSES;
  // Gas certificates have no status workflow in the app; their status is set
  // at signing and not something the web should be changing.
  return [];
}

/**
 * The label for a stored value.
 *
 * Tolerant of case and of the older values already in the table — jobs were
 * written as both "pending" and "Pending" over the app's life — so an existing
 * row reads correctly rather than showing a raw key.
 */
export function statusLabel(value, kind) {
  const raw = String(value ?? '').trim();
  if (!raw) return '—';

  const options = kind ? statusesFor(kind) : [...JOB_STATUSES, ...INVOICE_STATUSES, ...QUOTE_STATUSES];
  const match = options.find(o => o.value.toLowerCase() === raw.toLowerCase());
  if (match) return match.label;

  // An unknown value is shown as it is stored rather than hidden: if something
  // odd is in the column, seeing it is more useful than a dash.
  return raw.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

/** Is this stored value one the app understands? */
export function isKnownStatus(value, kind) {
  const raw = String(value ?? '').trim().toLowerCase();
  return statusesFor(kind).some(o => o.value.toLowerCase() === raw);
}

/**
 * Tone for a status pill. Keyed on meaning rather than on the exact string, so
 * "complete" and "Completed" and "Paid" all read as settled.
 */
export function statusTone(value) {
  const raw = String(value ?? '').trim().toLowerCase();
  if (['paid', 'complete', 'completed', 'accepted'].includes(raw)) return 'good';
  if (['overdue', 'declined', 'cancelled'].includes(raw)) return 'bad';
  if (['in_progress', 'in progress', 'sent'].includes(raw)) return 'active';
  return 'quiet';
}
