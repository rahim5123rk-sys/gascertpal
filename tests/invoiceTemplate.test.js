import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDocumentHtml } from '../src/portal/appTemplate/invoiceHtml.ts';

// The template is a verbatim copy of the app's. These tests do not re-assert
// its design — they prove it RUNS against the shapes a database row actually
// produces, which is where a port goes wrong: a column that is null in
// practice meeting a .replace() or .map() that assumed a string.

const company = {
  name: 'Blue Flame Services',
  email: 'hello@example.com',
  phone: '07700 900000',
  address: '1 Depot Road\nLeeds\nLS1 1AA',
  logoUrl: undefined,
  signatureBase64: null,
  invoiceTerms: 'Payment due within 14 days.',
  quoteTerms: '',
  gasSafeNumber: '123456',
  gasLicenceNumber: '',
};

const doc = {
  type: 'invoice',
  number: 12,
  reference: 'INV-0012',
  date: '8 December 2026',
  expiryDate: '22 December 2026',
  status: 'Unpaid',
  customerName: 'Mr Landlord',
  customerCompany: 'Landlord Properties Ltd',
  customerAddress1: '1 Landlord Way',
  customerAddress2: 'Suite 3',
  customerCity: 'London',
  customerPostcode: 'EC1A 1BB',
  customerEmail: 'landlord@example.com',
  customerPhone: '020 7946 0000',
  jobAddress1: '12 Road Lane',
  jobAddress2: '',
  jobCity: 'Leeds',
  jobPostcode: 'LS2 2BB',
  items: [
    { description: 'Boiler service', quantity: 1, unitPrice: 90, vatPercent: 20 },
    { description: 'Replacement thermocouple', quantity: 2, unitPrice: 15.5, vatPercent: 20 },
  ],
  discountPercent: 0,
  partialPayment: 0,
  notes: 'Thanks for your business.',
};

test('renders a complete invoice document', () => {
  const html = buildDocumentHtml(doc, company);
  assert.match(html, /<html/i);
  assert.match(html, /<\/html>/i);
  assert.match(html, /INVOICE/);
  assert.match(html, /INV-0012/);
  assert.match(html, /Mr Landlord/);
  assert.match(html, /Boiler service/);
});

test('the total includes VAT, matching the app', () => {
  // 90 + 31 = 121 ex VAT, +20% = 145.20
  const html = buildDocumentHtml(doc, company);
  assert.match(html, /145\.20/);
});

test('renders a quote with quote wording', () => {
  const html = buildDocumentHtml({ ...doc, type: 'quote', reference: 'QTE-0003' }, company);
  assert.match(html, /QUOTE/);
  assert.match(html, /QTE-0003/);
});

test('survives a row where every optional field is null', () => {
  // The real failure mode of a port: columns that are null in practice
  // reaching a .replace() or .map() that assumed a string.
  const sparse = {
    type: 'invoice',
    number: 1,
    reference: undefined,
    date: '',
    expiryDate: '',
    status: '',
    customerName: '',
    customerCompany: undefined,
    customerAddress1: '',
    customerAddress2: undefined,
    customerCity: '',
    customerPostcode: '',
    customerEmail: undefined,
    customerPhone: undefined,
    jobAddress1: '',
    jobAddress2: undefined,
    jobCity: '',
    jobPostcode: '',
    items: [],
    discountPercent: 0,
    partialPayment: 0,
    notes: undefined,
  };
  const bare = {
    name: '', email: '', phone: '', address: '',
    logoUrl: undefined, signatureBase64: null,
    invoiceTerms: '', quoteTerms: '', gasSafeNumber: '', gasLicenceNumber: '',
  };
  const html = buildDocumentHtml(sparse, bare);
  assert.match(html, /<\/html>/i);
});

test('a discount scales VAT and reaches the output', () => {
  const html = buildDocumentHtml({ ...doc, discountPercent: 10 }, company);
  assert.match(html, /Discount \(10%\)/);
});

test('rich-text descriptions are sanitised, not passed through', () => {
  // Pasted markup must not carry its own styling into the document.
  const html = buildDocumentHtml({
    ...doc,
    items: [{
      description: '<span style="font-size:40px;font-family:Comic Sans MS">Pasted</span>',
      quantity: 1, unitPrice: 10, vatPercent: 0,
    }],
  }, company);
  assert.match(html, /Pasted/);
  assert.doesNotMatch(html, /Comic Sans/);
  assert.doesNotMatch(html, /font-size:40px/);
});

test('a script tag in a description cannot reach the document', () => {
  const html = buildDocumentHtml({
    ...doc,
    items: [{ description: '<script>alert(1)</script>Legit', quantity: 1, unitPrice: 1, vatPercent: 0 }],
  }, company);
  assert.doesNotMatch(html, /<script>alert/);
});

// ─── Address lines ──────────────────────────────────────────────
//
// Reported: "bill to repeats the street line because the customer name is the
// address". Engineers routinely name a customer after the property, and the
// block printed the name and then the first address line unconditionally.

test('the street is not repeated when it is also the customer name', () => {
  const html = buildDocumentHtml(
    {
      ...doc,
      customerName: '8 Mill Lane',
      customerAddress1: '8 Mill Lane',
      customerCity: 'Leeds',
      customerPostcode: 'LS1 4AB',
    },
    company,
  );
  const billTo = html.slice(html.indexOf('Bill To'), html.indexOf('Property &amp; Tenant'));
  const occurrences = billTo.split('8 Mill Lane').length - 1;
  assert.equal(occurrences, 1, 'the street should appear once, as the name');
  assert.ok(billTo.includes('Leeds'));
  assert.ok(billTo.includes('LS1 4AB'));
});

test('case and spacing differences still count as the same line', () => {
  const html = buildDocumentHtml(
    {...doc, customerName: '8 Mill Lane', customerAddress1: '8  mill  lane'},
    company,
  );
  const billTo = html.slice(html.indexOf('Bill To'), html.indexOf('Property &amp; Tenant'));
  assert.ok(!billTo.toLowerCase().includes('8  mill  lane'));
});

test('a missing city leaves no blank line', () => {
  // City and postcode used to print unconditionally, so a customer with no
  // city got an empty row in the middle of their address.
  const html = buildDocumentHtml(
    {...doc, customerName: 'Mrs Patel', customerAddress1: '8 Mill Lane', customerCity: '', customerPostcode: 'LS1 4AB'},
    company,
  );
  assert.ok(!html.includes('<div class="addr-text"></div>'));
});

test('a full address still prints every line, in order', () => {
  const html = buildDocumentHtml(
    {
      ...doc,
      customerName: 'Mrs Patel',
      customerCompany: 'Patel Lettings',
      customerAddress1: '8 Mill Lane',
      customerAddress2: 'Flat 3',
      customerCity: 'Leeds',
      customerPostcode: 'LS1 4AB',
    },
    company,
  );
  const billTo = html.slice(html.indexOf('Bill To'), html.indexOf('Property &amp; Tenant'));
  const order = ['Mrs Patel', 'Patel Lettings', '8 Mill Lane', 'Flat 3', 'Leeds', 'LS1 4AB'];
  let cursor = -1;
  for (const line of order) {
    const at = billTo.indexOf(line);
    assert.ok(at > cursor, `${line} is missing or out of order`);
    cursor = at;
  }
});

test('the site heading is no longer the typo', () => {
  // "SiteAddress / Tenant" was printing on every invoice a customer received.
  const html = buildDocumentHtml(doc, company);
  assert.ok(!html.includes('SiteAddress'));
  assert.ok(html.includes('Property &amp; Tenant'));
});
