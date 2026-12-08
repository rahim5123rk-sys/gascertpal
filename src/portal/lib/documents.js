/**
 * Document classification and money, ported from the app.
 *
 * ⚠ SHARED LOGIC — KEEP IN SYNC
 *   trade-flow-app/src/utils/documentFilters.ts
 *
 * The money side is NOT duplicated here: it is re-exported from
 * appTemplate/documentTotals.ts, which is a byte copy of the app's module.
 *
 * These live in a separate repository, so this is a deliberate copy rather
 * than an import. The risk of a copy is drift, and drift here is not cosmetic:
 * two implementations of the same invoice arithmetic disagreeing is exactly
 * what caused the VAT bug where the PDF a customer received and the total the
 * app stored were different numbers.
 *
 * Two things guard against that. The tests beside this file assert the same
 * cases as the app's own tests, so a change on one side fails on the other.
 * And nothing is reimplemented from memory — the rules below are the app's
 * rules, including the odd-looking ones, which are odd for reasons recorded in
 * the comments.
 */

// ─── Classification ────────────────────────────────────────────────

export const GAS_FORM_KINDS = new Set([
  'cp12',
  'service_record',
  'commissioning',
  'decommissioning',
  'warning_notice',
  'breakdown_report',
  'installation_cert',
]);

export const DOCUMENT_LABELS = {
  cp12: 'Gas Safety Record',
  service_record: 'Service Record',
  commissioning: 'Commissioning Certificate',
  decommissioning: 'Decommissioning Certificate',
  warning_notice: 'Warning Notice',
  breakdown_report: 'Breakdown Report',
  installation_cert: 'Installation Certificate',
  invoice: 'Invoice',
  quote: 'Quote',
};

/** Gas forms store their payload as JSON in payment_info, with a `kind`. */
export function getPayloadKind(doc) {
  if (!doc?.payment_info) return null;
  try {
    return JSON.parse(doc.payment_info)?.kind ?? null;
  } catch {
    return null;
  }
}

/**
 * Whether a document is a gas form rather than an invoice or quote.
 *
 * The reference-prefix check is not redundant: some legacy gas forms were
 * saved under the 'quote' type by a fallback path, and their payment_info
 * kind does not parse. Without the prefix test those rows would appear
 * among the quotes.
 */
export function isGasForm(doc) {
  if (!doc) return false;
  if (GAS_FORM_KINDS.has(doc.type)) return true;
  const ref = doc.reference ?? '';
  if (ref.startsWith('CP12-') || ref.startsWith('SR-') || ref.startsWith('REF-')) return true;
  const kind = getPayloadKind(doc);
  return kind !== null && GAS_FORM_KINDS.has(kind);
}

/** The document's real kind, preferring an explicit type then the payload. */
export function documentKind(doc) {
  if (!doc) return null;
  const kind = getPayloadKind(doc);
  if (GAS_FORM_KINDS.has(doc.type)) return doc.type;
  if (kind && GAS_FORM_KINDS.has(kind)) return kind;

  const ref = doc.reference ?? '';
  if (ref.startsWith('CP12-')) return 'cp12';
  if (ref.startsWith('SR-')) return 'service_record';
  if (ref.startsWith('INV-')) return 'invoice';
  if (ref.startsWith('QTE-')) return 'quote';

  return doc.type ?? null;
}

export function documentLabel(doc) {
  const kind = documentKind(doc);
  return DOCUMENT_LABELS[kind] ?? kind ?? 'Document';
}

// ─── Money ─────────────────────────────────────────────────────────
//
// Re-exported from the verbatim copy of the app's own module rather than
// reimplemented. There was briefly a second hand-written implementation here,
// which is precisely the duplication that caused the VAT bug: two versions of
// the same arithmetic drifting apart. Node strips types natively, so the .ts
// loads here and in the tests without a build step.

export {
  computeDocumentTotals,
  resolveDocumentGrandTotal,
} from '../appTemplate/documentTotals.ts';

export function formatMoney(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value)) return '—';
  return `£${value.toLocaleString('en-GB', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Site address for a document, preferring the property worked on.
 *
 * job_address mirrors the billing address when "same as billing" was ticked,
 * which is still the right property.
 */
export function siteAddressLine(doc) {
  const job = doc?.job_address ?? {};
  const snap = doc?.customer_snapshot ?? {};
  const parts = [
    job.address_line_1 || snap.address_line_1,
    job.city || snap.city,
  ].filter(Boolean);
  if (parts.length) return parts.join(', ');
  const postcode = job.postcode || snap.postal_code;
  return postcode || snap.address || '';
}

/** Every word must appear somewhere, in any order — as the app's search does. */
export function matchesSearch(haystackParts, term) {
  const words = String(term ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = haystackParts.filter(Boolean).join(' ').toLowerCase();
  return words.every(w => text.includes(w));
}
