/**
 * Dates, in the format the app stores them.
 *
 * The app writes `toLocaleDateString('en-GB')` — "18/12/2026" — into the
 * payload, and the certificate template prints that string verbatim. Two
 * consequences the first version of this screen got wrong:
 *
 *  * `new Date('18/12/2026')` is Invalid Date. JavaScript reads a slashed
 *    date as American, so the eighteenth month does not exist. The converter
 *    silently fell back to today, which is how copying an 8 December service
 *    record produced a certificate dated the day it was copied.
 *  * An `<input type="date">` speaks only ISO, so the payload value has to be
 *    translated in and back out. Storing the ISO string instead would print
 *    "2026-12-18" on a web-made certificate and "18/12/2026" on a phone-made
 *    one, and the app's own date picker could not read it back.
 */

const UK = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const ISO = /^(\d{4})-(\d{2})-(\d{2})/;

/** Any of the shapes a stored date turns up in, or null. */
export function parseStoredDate(value) {
  if (!value) return null;
  const text = String(value).trim();

  const uk = UK.exec(text);
  if (uk) {
    const [, d, m, y] = uk;
    const date = new Date(Number(y), Number(m) - 1, Number(d));
    // Rejects 31/02/2026 rather than rolling it into March.
    return date.getMonth() === Number(m) - 1 && date.getDate() === Number(d) ? date : null;
  }

  const iso = ISO.exec(text);
  if (iso) {
    const [, y, m, d] = iso;
    const date = new Date(Number(y), Number(m) - 1, Number(d));
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const loose = new Date(text);
  return Number.isNaN(loose.getTime()) ? null : loose;
}

const pad = (n) => String(n).padStart(2, '0');

/** What an <input type="date"> needs: yyyy-mm-dd. */
export function toDateInputValue(stored) {
  const date = parseStoredDate(stored);
  if (!date) return '';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** What the payload holds, and the certificate prints: dd/mm/yyyy. */
export function toStoredDate(value) {
  const date = parseStoredDate(value);
  if (!date) return '';
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

/** Today, in the stored format. */
export function storedToday(today = new Date()) {
  return toStoredDate(today);
}

/**
 * Twelve months on, in the stored format.
 *
 * 29 February lands on 1 March the following year, which is what Date does
 * and what a renewal a year later means in practice.
 */
export function plusTwelveMonths(stored) {
  const date = parseStoredDate(stored);
  if (!date) return '';
  const next = new Date(date);
  next.setFullYear(next.getFullYear() + 1);
  return toStoredDate(next);
}
