import test from 'node:test';
import assert from 'node:assert/strict';
import {
  joinAddress, joinStreetOnly, splitAddress, splitStreetOnly,
} from '../src/portal/gasForms/address.js';

/**
 * The address, in parts.
 *
 * The app collects four fields and joins them with ", ". The web has to do
 * the same, or a certificate written on a laptop opens on a phone with empty
 * address fields. Splitting back is the fiddly half: an address does not
 * arrive in a predictable number of pieces, and nothing may be dropped.
 */

test('it joins exactly as the app joins', () => {
  assert.equal(
    joinAddress({ addressLine1: '14 Bromyard Road', addressLine2: 'Flat 2',
                  city: 'Worcester', postCode: 'WR2 5EE' }),
    '14 Bromyard Road, Flat 2, Worcester, WR2 5EE',
  );
});

test('empty parts are skipped, not left as stray commas', () => {
  assert.equal(
    joinAddress({ addressLine1: '14 Bromyard Road', addressLine2: '',
                  city: 'Worcester', postCode: '' }),
    '14 Bromyard Road, Worcester',
  );
  assert.equal(joinAddress({}), '');
});

test('a full address survives a round trip', () => {
  const original = '14 Bromyard Road, Flat 2, Worcester, WR2 5EE';
  assert.equal(joinAddress(splitAddress(original)), original);
});

test('the postcode is recognised at the end', () => {
  const parts = splitAddress('14 Bromyard Road, Worcester, WR2 5EE');
  assert.equal(parts.addressLine1, '14 Bromyard Road');
  assert.equal(parts.city, 'Worcester');
  assert.equal(parts.postCode, 'WR2 5EE');
  assert.equal(parts.addressLine2, '');
});

test('a long address keeps its middle, it does not lose a flat number', () => {
  // Dropping "Flat 2, Second Floor" off a gas certificate is not acceptable.
  const parts = splitAddress('14 Bromyard Road, Flat 2, Second Floor, Worcester, WR2 5EE');
  assert.equal(parts.addressLine1, '14 Bromyard Road');
  assert.equal(parts.addressLine2, 'Flat 2, Second Floor');
  assert.equal(parts.city, 'Worcester');
  assert.equal(parts.postCode, 'WR2 5EE');
  assert.equal(joinAddress(parts), '14 Bromyard Road, Flat 2, Second Floor, Worcester, WR2 5EE');
});

test('no part of the input is ever dropped', () => {
  for (const address of [
    '1 A Street',
    '1 A Street, Townsville',
    '1 A Street, Townsville, AB1 2CD',
    '1 A Street, Block B, Townsville, AB1 2CD',
    '1 A Street, Block B, Level 3, Rear, Townsville, AB1 2CD',
  ]) {
    assert.equal(joinAddress(splitAddress(address)), address, address);
  }
});

test('an address with no postcode does not invent one', () => {
  const parts = splitAddress('14 Bromyard Road, Worcester');
  assert.equal(parts.postCode, '');
  assert.equal(parts.city, 'Worcester');
});

test('a single line stays a single line', () => {
  const parts = splitAddress('14 Bromyard Road');
  assert.equal(parts.addressLine1, '14 Bromyard Road');
  assert.equal(parts.city, '');
  assert.equal(parts.postCode, '');
});

test('nothing in, nothing out', () => {
  assert.deepEqual(splitAddress(''), { addressLine1: '', addressLine2: '', city: '', postCode: '' });
  assert.deepEqual(splitAddress(null), { addressLine1: '', addressLine2: '', city: '', postCode: '' });
});

// ─── The landlord, whose city and postcode are separate payload fields ──

test('the landlord address joins only the street lines', () => {
  assert.equal(
    joinStreetOnly({ addressLine1: '9 High Street', addressLine2: 'Suite 4',
                     city: 'Leeds', postCode: 'LS1 1AA' }),
    '9 High Street, Suite 4',
  );
});

test('a landlord with separate city and postcode keeps them', () => {
  const parts = splitStreetOnly('9 High Street, Suite 4', 'Leeds', 'LS1 1AA');
  assert.equal(parts.addressLine1, '9 High Street');
  assert.equal(parts.addressLine2, 'Suite 4');
  assert.equal(parts.city, 'Leeds');
  assert.equal(parts.postCode, 'LS1 1AA');
});

test('a landlord whose whole address went in one box is read apart', () => {
  // Engineers do this as often as not, and the City and Postcode rows on the
  // certificate then sat empty beside a complete address.
  const parts = splitStreetOnly('9 High Street, Leeds, LS1 1AA', '', '');
  assert.equal(parts.addressLine1, '9 High Street');
  assert.equal(parts.city, 'Leeds');
  assert.equal(parts.postCode, 'LS1 1AA');
});

// ─── What the payload ends up holding ───────────────────────────

test('the property parts become the one string the app reads', () => {
  // The app's CP12 joins tenant address line 1, line 2, city and postcode
  // with ", " into propertyAddress. Anything else and a web-made certificate
  // opens on a phone with an address it cannot take apart.
  const parts = { addressLine1: '14 Bromyard Road', addressLine2: '',
                  city: 'Worcester', postCode: 'WR2 5EE' };
  assert.equal(joinAddress(parts), '14 Bromyard Road, Worcester, WR2 5EE');
});

test("the landlord's city and postcode stay out of their address line", () => {
  // They are separate fields in the payload — landlordCity and
  // landlordPostcode — and duplicating them into landlordAddress would print
  // the town twice on the certificate.
  const parts = { addressLine1: '9 High Street', addressLine2: '',
                  city: 'Leeds', postCode: 'LS1 1AA' };
  assert.equal(joinStreetOnly(parts), '9 High Street');
});

test('editing a saved certificate puts the address back in its boxes', () => {
  const saved = { propertyAddress: '14 Bromyard Road, Flat 2, Worcester, WR2 5EE' };
  const parts = splitAddress(saved.propertyAddress);

  assert.equal(parts.addressLine1, '14 Bromyard Road');
  assert.equal(parts.addressLine2, 'Flat 2');
  assert.equal(parts.city, 'Worcester');
  assert.equal(parts.postCode, 'WR2 5EE');
  // And saving it again changes nothing.
  assert.equal(joinAddress(parts), saved.propertyAddress);
});
