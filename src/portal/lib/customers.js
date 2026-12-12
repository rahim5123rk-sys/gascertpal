// Changing one field on a customer.
//
// The customers table keeps the address twice: as parts (address_line_1,
// city, postal_code…) and as `address`, a comma-joined string the app builds
// from those parts. `address` is what the PDF prints, what the email subject
// reads, and what the job list shows — so editing `city` alone and writing
// only `city` leaves the string the customer actually sees stale and wrong.
//
// That is the whole reason this is a module rather than a one-line update:
// a granular edit has to be granular about intent and complete about effect.

/** Columns a person may edit, with how each is normalised. */
export const EDITABLE_FIELDS = {
  name: {label: 'Name', required: true},
  company_name: {label: 'Company', nullable: true},
  email: {label: 'Email', nullable: true, type: 'email'},
  phone: {label: 'Phone', nullable: true, type: 'tel'},
  // Nullable for the same reason the create path is: '' sits inside the
  // partial unique index on (company, name, address_line_1) and makes a
  // placeholder name unusable more than once.
  address_line_1: {label: 'Address line 1', nullable: true},
  address_line_2: {label: 'Address line 2', nullable: true},
  city: {label: 'City', nullable: true},
  region: {label: 'County', nullable: true},
  postal_code: {label: 'Postcode', uppercase: true, nullable: true},
};

/** The parts `address` is built from, in the order the app joins them. */
const ADDRESS_PARTS = ['address_line_1', 'address_line_2', 'city', 'region', 'postal_code'];

export function isAddressPart(field) {
  return ADDRESS_PARTS.includes(field);
}

/**
 * The combined address string, built the way buildCustomerSnapshot does.
 *
 * The postcode is upper-cased here as well as in its own column — they used to
 * disagree, so a customer who typed "ls1 4ab" got it both ways on the same
 * document.
 */
export function combineAddress(customer) {
  const joined = ADDRESS_PARTS
    .map(part => {
      const value = String(customer?.[part] ?? '').trim();
      return part === 'postal_code' ? value.toUpperCase() : value;
    })
    .filter(Boolean)
    .join(', ');
  return joined || 'No address provided';
}

export class CustomerFieldError extends Error {}

/**
 * The patch for changing one field.
 *
 * Returns every column that must change, not just the one edited — so an
 * address part brings `address` with it. Throws rather than silently writing
 * an empty name: a customer with no name is unfindable in every picker in the
 * app and on the web.
 */
export function buildCustomerPatch(field, rawValue, current) {
  const spec = EDITABLE_FIELDS[field];
  if (!spec) throw new CustomerFieldError(`${field} is not editable.`);

  let value = String(rawValue ?? '').trim();
  if (spec.uppercase) value = value.toUpperCase();

  if (spec.required && !value) {
    throw new CustomerFieldError(`${spec.label} cannot be empty.`);
  }

  // Nullable columns store null rather than '' so the app's `|| null` checks
  // and its "no email on file" messages behave.
  const stored = !value && spec.nullable ? null : value;

  const patch = {[field]: stored};

  if (isAddressPart(field)) {
    patch.address = combineAddress({...current, [field]: value});
  }

  return patch;
}

/** Has the value actually changed? Avoids a write for an unchanged field. */
export function isUnchanged(field, rawValue, current) {
  const spec = EDITABLE_FIELDS[field];
  let next = String(rawValue ?? '').trim();
  if (spec?.uppercase) next = next.toUpperCase();
  const existing = String(current?.[field] ?? '').trim();
  return next === existing;
}
