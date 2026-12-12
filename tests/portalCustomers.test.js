import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CustomerFieldError,
  EDITABLE_FIELDS,
  buildCustomerPatch,
  combineAddress,
  isAddressPart,
  isUnchanged,
} from '../src/portal/lib/customers.js';

/**
 * Editing one field on a customer.
 *
 * The table keeps the address twice — as parts, and as `address`, the
 * comma-joined string the app builds from them. `address` is what the PDF
 * prints and what the email subject reads, so writing only the part that
 * changed leaves the string the customer actually sees stale and wrong. That
 * is the one thing a granular edit must get right.
 */
const PATEL = {
  id: 'c1',
  name: 'Mrs Patel',
  company_name: null,
  email: 'patel@example.com',
  phone: '07700 900123',
  address_line_1: '8 Mill Lane',
  address_line_2: null,
  city: 'Leeds',
  region: null,
  postal_code: 'LS1 4AB',
  address: '8 Mill Lane, Leeds, LS1 4AB',
};

// ─── The combined address comes along ───────────────────────────

test('changing a city rewrites the combined address too', () => {
  const patch = buildCustomerPatch('city', 'Bradford', PATEL);
  assert.equal(patch.city, 'Bradford');
  assert.equal(patch.address, '8 Mill Lane, Bradford, LS1 4AB');
});

test('changing the postcode rewrites it in both places, upper-cased', () => {
  const patch = buildCustomerPatch('postal_code', 'bd1 2hp', PATEL);
  assert.equal(patch.postal_code, 'BD1 2HP');
  assert.equal(patch.address, '8 Mill Lane, Leeds, BD1 2HP');
});

test('a non-address field does not touch the address', () => {
  const patch = buildCustomerPatch('phone', '07700 900999', PATEL);
  assert.deepEqual(Object.keys(patch), ['phone']);
});

test('every address part is treated as one', () => {
  for (const field of ['address_line_1', 'address_line_2', 'city', 'region', 'postal_code']) {
    assert.equal(isAddressPart(field), true, `${field} should rewrite the address`);
    assert.ok('address' in buildCustomerPatch(field, 'x', PATEL), `${field} must bring address`);
  }
  for (const field of ['name', 'company_name', 'email', 'phone']) {
    assert.equal(isAddressPart(field), false);
  }
});

test('clearing an address part removes it from the string, not just blanks it', () => {
  const withLine2 = {...PATEL, address_line_2: 'Flat 3', address: '8 Mill Lane, Flat 3, Leeds, LS1 4AB'};
  const patch = buildCustomerPatch('address_line_2', '', withLine2);
  assert.equal(patch.address_line_2, null);
  assert.equal(patch.address, '8 Mill Lane, Leeds, LS1 4AB');
});

test('a customer with every address part cleared says so', () => {
  // The app's own wording, so a document reads the same either way.
  const bare = {address_line_1: '', address_line_2: '', city: '', region: '', postal_code: ''};
  assert.equal(combineAddress(bare), 'No address provided');
  assert.equal(combineAddress({}), 'No address provided');
  assert.equal(combineAddress(null), 'No address provided');
});

test('the joined order matches the app', () => {
  assert.equal(
    combineAddress({
      address_line_1: '8 Mill Lane', address_line_2: 'Flat 3',
      city: 'Leeds', region: 'West Yorkshire', postal_code: 'ls1 4ab',
    }),
    '8 Mill Lane, Flat 3, Leeds, West Yorkshire, LS1 4AB',
  );
});

// ─── Normalising ────────────────────────────────────────────────

test('values are trimmed', () => {
  assert.equal(buildCustomerPatch('name', '  Mr Jones  ', PATEL).name, 'Mr Jones');
});

test('a cleared nullable field becomes null, not an empty string', () => {
  // The app checks `|| null` and shows "no email on file"; '' defeats both.
  for (const field of ['company_name', 'email', 'phone', 'address_line_2', 'city', 'region']) {
    assert.equal(buildCustomerPatch(field, '', PATEL)[field], null, `${field} should null out`);
  }
});

test('a name cannot be emptied', () => {
  // A customer with no name is unfindable in every picker, on the app and the
  // web, and the pickers match on name.
  assert.throws(() => buildCustomerPatch('name', '', PATEL), CustomerFieldError);
  assert.throws(() => buildCustomerPatch('name', '   ', PATEL), CustomerFieldError);
});

test('the refusal names the field, because it is shown to the engineer', () => {
  try {
    buildCustomerPatch('name', '', PATEL);
    assert.fail('should have thrown');
  } catch (error) {
    assert.match(error.message, /Name cannot be empty/);
  }
});

test('a column that is not editable is refused', () => {
  // id, company_id and created_at are not a person's to change.
  for (const field of ['id', 'company_id', 'created_at', 'address', 'nonsense']) {
    assert.throws(() => buildCustomerPatch(field, 'x', PATEL), CustomerFieldError);
  }
});

test('address is not directly editable, only derived', () => {
  // Editing the joined string by hand would immediately disagree with the
  // parts it is built from.
  assert.ok(!('address' in EDITABLE_FIELDS));
});

// ─── Not writing when nothing changed ───────────────────────────

test('an unchanged value needs no write', () => {
  assert.equal(isUnchanged('city', 'Leeds', PATEL), true);
  assert.equal(isUnchanged('city', '  Leeds  ', PATEL), true, 'whitespace only');
  assert.equal(isUnchanged('postal_code', 'ls1 4ab', PATEL), true, 'case only, for a postcode');
  assert.equal(isUnchanged('city', 'Bradford', PATEL), false);
});

test('filling a field that was null counts as a change', () => {
  assert.equal(isUnchanged('company_name', 'Acme Lettings', PATEL), false);
  assert.equal(isUnchanged('company_name', '', PATEL), true, 'still empty');
});

// ─── Every editable field has a label ───────────────────────────

test('each editable field has a label a person would recognise', () => {
  for (const [field, spec] of Object.entries(EDITABLE_FIELDS)) {
    assert.ok(spec.label, `${field} needs a label`);
    assert.ok(!spec.label.includes('_'), `${field}'s label is a column name`);
  }
  // County, not Region: the field is addressing a UK property.
  assert.equal(EDITABLE_FIELDS.region.label, 'County');
});
