import { parseStoredDate } from './dates.js';

/**
 * Writing a certificate the app will recognise.
 *
 * A gas form is stored as a locked payload — the whole document, frozen, in
 * the `payment_info` column — plus a row whose other columns the list screens
 * read. The app writes a particular shape and reads it back assuming that
 * shape, so anything written here has to match it exactly or the certificate
 * renders blank on a phone while looking fine on the laptop that made it.
 *
 * Kept pure and separate from the screen so the shape can be tested without a
 * browser, a session or a database.
 */

/** The document row the app writes for a gas form. See formDocumentService. */
export function buildGasDocumentRow({
  documentType,
  payload,
  companyId,
  userId,
  certRef,
  expiryDate,
  customerId = null,
  customerSnapshot = null,
  jobId = null,
  label,
  status = 'Sent',
  now = new Date(),
}) {
  if (!companyId) throw new Error('A certificate needs a company.');
  if (!userId) throw new Error('A certificate needs an engineer.');
  if (!certRef) throw new Error('A certificate needs a reference.');

  return {
    company_id: companyId,
    user_id: userId,
    type: documentType,
    // The app derives this from the clock to keep it unique without a round
    // trip; same derivation here so the two cannot collide differently.
    number: Number(String(now.getTime()).slice(-8)),
    reference: certRef,
    date: now.toISOString(),
    expiry_date: expiryDate || null,
    status,
    job_id: jobId || null,
    customer_id: customerId || null,
    customer_snapshot: customerSnapshot,
    items: [],
    subtotal: 0,
    discount_percent: 0,
    total: 0,
    notes: `${label} (locked snapshot)`,
    payment_info: JSON.stringify(payload),
  };
}

/** The locked payload itself, as the app's builders produce it. */
export function buildLockedPayload({ kind, pdfData, company, engineer, savedAt = new Date() }) {
  return {
    kind,
    version: 1,
    savedAt: savedAt.toISOString(),
    pdfData,
    company,
    engineer,
  };
}

/**
 * Editing keeps the row and replaces the payload.
 *
 * The reference, the number and the original date are what the certificate was
 * issued under; a correction does not reissue it. Only the content, the expiry
 * and the customer link can move.
 */
export function buildGasDocumentUpdate({ payload, expiryDate, customerId, customerSnapshot }) {
  const update = { payment_info: JSON.stringify(payload) };
  if (expiryDate !== undefined) update.expiry_date = expiryDate || null;
  if (customerId !== undefined) update.customer_id = customerId || null;
  if (customerSnapshot !== undefined) update.customer_snapshot = customerSnapshot;
  return update;
}

/**
 * Who the certificate is for, in the shape the list screens read.
 *
 * The landlord is the customer on a CP12; the property is where the work was.
 * They are separate fields throughout and must not be flattened into one — a
 * landlord in Leeds with a flat in Worcester is the ordinary case, and the
 * app had a bug once where the site address overwrote the landlord's.
 */
export function customerSnapshotFrom(kind, pdfData) {
  const data = pdfData ?? {};
  if (kind === 'cp12') {
    return {
      name: data.landlordName || '',
      email: data.landlordEmail || '',
      phone: data.landlordPhone || '',
      address: data.landlordAddress || '',
      address_line_1: data.landlordAddress || '',
      city: data.landlordCity || '',
      postal_code: data.landlordPostcode || '',
    };
  }
  return {
    name: data.customerName || '',
    email: data.customerEmail || '',
    phone: data.customerPhone || '',
    address: data.customerAddress || '',
    address_line_1: data.customerAddress || '',
    city: '',
    postal_code: '',
  };
}

/**
 * The renewal date a gas form expires on, taken from the form's own field.
 *
 * Parsed with parseStoredDate rather than new Date, because the payload holds
 * dd/mm/yyyy and JavaScript reads a slashed date as American — "08/12/2027"
 * became the eleventh of August. This column drives the renewal reminders and
 * the Next due column, so being four months out is not cosmetic.
 */
export function expiryDateFrom(kind, pdfData) {
  const value = kind === 'cp12' ? pdfData?.nextDueDate : pdfData?.nextInspectionDate;
  const date = parseStoredDate(value);
  return date ? date.toISOString() : null;
}
