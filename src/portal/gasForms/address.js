/**
 * Addresses, in the parts the app collects them in.
 *
 * The app asks for Address Line 1, Address Line 2, City / Town and Postcode
 * as four fields and joins them with ", " into the single string the payload
 * carries. The web form asked for one blob, which meant a certificate written
 * here could not be opened in the app with its fields populated, and the
 * City and Postcode rows on the certificate sat empty beside a complete
 * address.
 *
 * So: four fields here too, joined exactly as the app joins them. And because
 * an existing certificate only has the joined string, a matching split —
 * which is the fiddly half, and the reason this is a tested module rather
 * than two lines in a component.
 */

const UK_POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;

export const EMPTY_ADDRESS = {
  addressLine1: '', addressLine2: '', city: '', postCode: '',
};

/** Exactly the app's join: non-empty parts, comma-space separated. */
export function joinAddress(parts) {
  return [parts?.addressLine1, parts?.addressLine2, parts?.city, parts?.postCode]
    .map(p => (p ?? '').trim())
    .filter(Boolean)
    .join(', ');
}

/** The landlord's, where city and postcode live in their own payload fields. */
export function joinStreetOnly(parts) {
  return [parts?.addressLine1, parts?.addressLine2]
    .map(p => (p ?? '').trim())
    .filter(Boolean)
    .join(', ');
}

/**
 * The joined string back into parts.
 *
 * Addresses do not arrive in a predictable number of pieces, so this reads
 * from the end — a trailing postcode is recognisable, the piece before it is
 * the town — and gives everything left over to the two street lines. Anything
 * it cannot place goes into line 2 rather than being dropped, because losing
 * a floor or a flat number off a gas certificate is not acceptable.
 */
export function splitAddress(text) {
  const parts = String(text ?? '').split(',').map(p => p.trim()).filter(Boolean);
  if (parts.length === 0) return { ...EMPTY_ADDRESS };

  const out = { ...EMPTY_ADDRESS };
  const rest = [...parts];

  if (rest.length > 1 && UK_POSTCODE.test(rest[rest.length - 1])) {
    out.postCode = rest.pop();
  }
  if (rest.length > 1) out.city = rest.pop();

  out.addressLine1 = rest.shift() ?? '';
  out.addressLine2 = rest.join(', ');
  return out;
}

/** The landlord's, where the city and postcode were kept separately already. */
export function splitStreetOnly(text, city = '', postCode = '') {
  const parts = String(text ?? '').split(',').map(p => p.trim()).filter(Boolean);

  // If the separate fields were never filled, the whole address is likely in
  // the one box — fall back to reading it apart.
  if (!city && !postCode && parts.length > 2) {
    return splitAddress(text);
  }
  return {
    addressLine1: parts[0] ?? '',
    addressLine2: parts.slice(1).join(', '),
    city,
    postCode,
  };
}
