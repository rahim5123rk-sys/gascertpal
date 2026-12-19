import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSiteAddressRow, filterSiteAddresses, formatSiteAddress,
  siteAddressToParts, SITE_ADDRESS_CONFLICT,
} from '../src/portal/gasForms/siteAddresses.js';

/**
 * Saved properties, shared with the app.
 *
 * One table, one shape, one dedupe key. A property saved on the phone has to
 * appear on the laptop and the other way round — if the web wrote a different
 * shape, the app's picker could not dedupe against it and the engineer would
 * see the same house listed twice.
 */
const saved = {
  id: 's1',
  address_line_1: '14 Bromyard Road',
  address_line_2: 'Flat 2',
  city: 'Worcester',
  post_code: 'WR2 5EE',
  tenant_title: 'Mrs',
  tenant_name: 'Okafor',
  tenant_email: 'o@example.com',
  tenant_phone: '07700900111',
};

test('choosing a saved property fills every field, granularly', () => {
  // The whole point: one click, and the four address boxes and the tenant
  // are populated rather than retyped.
  const parts = siteAddressToParts(saved);

  assert.equal(parts.addressLine1, '14 Bromyard Road');
  assert.equal(parts.addressLine2, 'Flat 2');
  assert.equal(parts.city, 'Worcester');
  assert.equal(parts.postCode, 'WR2 5EE');
  assert.equal(parts.tenantTitle, 'Mrs');
  assert.equal(parts.tenantName, 'Okafor');
  assert.equal(parts.tenantEmail, 'o@example.com');
  assert.equal(parts.tenantPhone, '07700900111');
});

test('a sparse saved row produces blanks, never undefined', () => {
  const parts = siteAddressToParts({ address_line_1: '1 A Street' });
  assert.equal(parts.city, '');
  assert.equal(parts.tenantName, '');
  for (const value of Object.values(parts)) assert.equal(typeof value, 'string');
});

test('the picker searches street, town, postcode and tenant, as the app does', () => {
  const list = [saved, {
    address_line_1: '9 High Street', city: 'Leeds',
    post_code: 'LS1 1AA', tenant_name: 'Patel',
  }];

  assert.equal(filterSiteAddresses(list, 'bromyard').length, 1);
  assert.equal(filterSiteAddresses(list, 'worcester').length, 1);
  assert.equal(filterSiteAddresses(list, 'WR2').length, 1);
  assert.equal(filterSiteAddresses(list, 'okafor').length, 1);
  assert.equal(filterSiteAddresses(list, 'leeds').length, 1);
  assert.equal(filterSiteAddresses(list, '').length, 2, 'no term shows everything');
});

test('search survives rows with missing columns', () => {
  const list = [{ address_line_1: '1 A Street' }, {}];
  assert.doesNotThrow(() => filterSiteAddresses(list, 'street'));
  assert.equal(filterSiteAddresses(list, 'street').length, 1);
});

test('the list line reads as an address', () => {
  assert.equal(formatSiteAddress(saved), '14 Bromyard Road, Flat 2, Worcester, WR2 5EE');
  assert.equal(formatSiteAddress({ address_line_1: '1 A Street' }), '1 A Street');
});

// ─── Writing back ───────────────────────────────────────────────

test('the row written is the row the app writes', () => {
  const row = buildSiteAddressRow('co-1', {
    addressLine1: '  14 Bromyard Road ', addressLine2: 'Flat 2',
    city: 'Worcester', postCode: ' wr2 5ee ',
    tenantTitle: 'Mrs', tenantName: 'Okafor',
    tenantEmail: 'o@example.com', tenantPhone: '07700900111',
  });

  assert.deepEqual(Object.keys(row).sort(), [
    'address_line_1', 'address_line_2', 'city', 'company_id', 'post_code',
    'tenant_email', 'tenant_name', 'tenant_phone', 'tenant_title',
  ].sort());

  assert.equal(row.address_line_1, '14 Bromyard Road', 'trimmed');
  assert.equal(row.post_code, 'WR2 5EE', 'trimmed and upper-cased, as the app stores it');
});

test('empty optional fields are null, not empty strings', () => {
  // The app writes null. Empty strings would defeat any partial index and
  // read differently in the picker.
  const row = buildSiteAddressRow('co-1', { addressLine1: '1 A Street', postCode: 'AB1 2CD' });
  assert.equal(row.address_line_2, null);
  assert.equal(row.city, null);
  assert.equal(row.tenant_name, null);
});

test('a property with no street or no postcode is not remembered', () => {
  // The app's rule. Saving half an address would put a row in the picker
  // that can never be matched again.
  assert.equal(buildSiteAddressRow('co-1', { addressLine1: '1 A Street' }), null);
  assert.equal(buildSiteAddressRow('co-1', { postCode: 'AB1 2CD' }), null);
  assert.equal(buildSiteAddressRow('', { addressLine1: '1 A', postCode: 'AB1 2CD' }), null);
});

test('the dedupe key matches the app exactly', () => {
  // A different key and the same house appears twice in the picker.
  assert.equal(SITE_ADDRESS_CONFLICT, 'company_id,address_line_1,post_code');
});
