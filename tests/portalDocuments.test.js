import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDocumentTotals,
  documentKind,
  documentLabel,
  isGasForm,
  matchesSearch,
  resolveDocumentGrandTotal,
  siteAddressLine,
} from '../src/portal/lib/documents.js';

// These mirror trade-flow-app/tests/documentTotals.test.ts on purpose.
//
// They now exercise the verbatim copy of the app's module itself, not a
// hand-written port — documents.js re-exports it, and Node strips the types
// natively. So these assertions guard the actual code the portal runs, and a
// bad re-copy of the app's file fails here.

test('grand total includes VAT', () => {
  const t = computeDocumentTotals({items: [{quantity: 1, unitPrice: 100, vatPercent: 20}]});
  assert.equal(t.subtotal, 100);
  assert.equal(t.vat, 20);
  assert.equal(t.grandTotal, 120);
});

test('a discount scales VAT down with the goods', () => {
  const t = computeDocumentTotals({
    items: [{quantity: 1, unitPrice: 100, vatPercent: 20}],
    discountPercent: 10,
  });
  assert.equal(t.discountAmount, 10);
  assert.equal(t.vat, 18);
  assert.equal(t.grandTotal, 108);
});

test('mixed VAT rates', () => {
  const t = computeDocumentTotals({items: [
    {quantity: 1, unitPrice: 100, vatPercent: 20},
    {quantity: 1, unitPrice: 100, vatPercent: 5},
  ]});
  assert.equal(t.grandTotal, 225);
});

test('string numbers from jsonb parse', () => {
  const t = computeDocumentTotals({items: [{quantity: '2', unitPrice: '10.50', vatPercent: '20'}]});
  assert.equal(t.grandTotal, 25.2);
});

test('nothing yields zero, never NaN', () => {
  for (const items of [[], null, undefined]) {
    assert.equal(computeDocumentTotals({items}).grandTotal, 0);
  }
  assert.equal(computeDocumentTotals({
    items: [{quantity: 1, unitPrice: 100, vatPercent: 20}],
    discountPercent: 100,
  }).grandTotal, 0);
});

test('totals round to whole pence', () => {
  const t = computeDocumentTotals({items: [{quantity: 3, unitPrice: 0.335, vatPercent: 20}]});
  assert.equal(t.grandTotal, 1.21);
});

test('a legacy row reports its real value, not the stored one', () => {
  // Written before the VAT fix: items carry 20%, total does not.
  assert.equal(resolveDocumentGrandTotal({
    items: [{quantity: 1, unitPrice: 100, vatPercent: 20}],
    total: 100,
  }), 120);
});

test('a row with no items falls back to the stored total', () => {
  assert.equal(resolveDocumentGrandTotal({items: [], total: 250}), 250);
  assert.equal(resolveDocumentGrandTotal(null), 0);
});

// ─── Classification ────────────────────────────────────────────────

test('gas forms are detected by type', () => {
  assert.equal(isGasForm({type: 'cp12'}), true);
  assert.equal(isGasForm({type: 'service_record'}), true);
  assert.equal(isGasForm({type: 'invoice'}), false);
});

test('a legacy gas form saved as a quote is still a gas form', () => {
  // The case the reference-prefix check exists for: saved under type 'quote'
  // by a fallback path, with an unparseable payload. Without the prefix test
  // it would show up among the quotes.
  assert.equal(isGasForm({type: 'quote', reference: 'REF-0042', payment_info: 'not json'}), true);
});

test('gas forms are detected by payload kind', () => {
  assert.equal(isGasForm({type: 'quote', payment_info: '{"kind":"warning_notice"}'}), true);
});

test('invoices and quotes are not gas forms', () => {
  assert.equal(isGasForm({type: 'invoice', reference: 'INV-0001'}), false);
  assert.equal(isGasForm({type: 'quote', reference: 'QTE-0001'}), false);
  assert.equal(isGasForm(null), false);
});

test('kind resolves from type, payload, then reference', () => {
  assert.equal(documentKind({type: 'cp12'}), 'cp12');
  assert.equal(documentKind({type: 'quote', payment_info: '{"kind":"service_record"}'}), 'service_record');
  assert.equal(documentKind({type: 'quote', reference: 'CP12-0001'}), 'cp12');
  assert.equal(documentKind({type: 'invoice', reference: 'INV-0001'}), 'invoice');
});

test('labels are human, and unknown kinds do not crash', () => {
  assert.equal(documentLabel({type: 'cp12'}), 'Gas Safety Record');
  assert.equal(documentLabel({type: 'something_new'}), 'something_new');
  assert.equal(documentLabel(null), 'Document');
});

// ─── Address and search ────────────────────────────────────────────

test('the site address prefers the property worked on', () => {
  assert.equal(siteAddressLine({
    job_address: {address_line_1: '12 Road Lane', city: 'Leeds'},
    customer_snapshot: {address_line_1: '1 Landlord Way', city: 'London'},
  }), '12 Road Lane, Leeds');
});

test('the site address falls back through postcode then combined', () => {
  assert.equal(siteAddressLine({job_address: {postcode: 'M1 2AB'}}), 'M1 2AB');
  assert.equal(siteAddressLine({customer_snapshot: {address: '9 Old Road, Leeds'}}), '9 Old Road, Leeds');
  assert.equal(siteAddressLine({}), '');
});

test('search needs every word, in any order', () => {
  const parts = ['12 Baker Street', 'London', 'INV-0001'];
  assert.equal(matchesSearch(parts, 'baker london'), true);
  assert.equal(matchesSearch(parts, 'london baker'), true);
  assert.equal(matchesSearch(parts, 'baker manchester'), false);
  assert.equal(matchesSearch(parts, ''), true, 'no term matches everything');
});
