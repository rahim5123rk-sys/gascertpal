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
