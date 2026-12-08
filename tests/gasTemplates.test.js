import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGasFormHtml, hasGasTemplate } from '../src/portal/appTemplate/gasRegistry.js';

// These do not re-assert the certificates' design — they are verbatim copies of
// the app's. They prove each one RUNS, including against a payload where every
// optional field is missing, which is where a port breaks: a null column
// meeting a .replace() or .map() that assumed a string.

const KINDS = [
  'cp12', 'service_record', 'commissioning', 'decommissioning',
  'warning_notice', 'breakdown_report', 'installation_cert',
];

const company = {
  name: 'Blue Flame Services',
  email: 'hello@example.com',
  phone: '07700 900000',
  address: '1 Depot Road\nLeeds\nLS1 1AA',
  logoUrl: '',
  signatureBase64: '',
};

const engineer = {
  name: 'R Khan',
  gasSafeNumber: '123456',
  gasLicenceNumber: 'L-99',
};

/** Roughly what a stored payload carries, with the fields the templates read. */
function payloadFor(kind) {
  const appliance = {
    id: '1',
    location: 'Kitchen',
    make: 'Worcester',
    model: '24i',
    type: 'Combi',
    serialNumber: 'SN123',
    gcNumber: '47-311-55',
    fgaLow: { co: '12', co2: '9.1', ratio: '0.0013' },
    fgaHigh: { co: '18', co2: '9.4', ratio: '0.0019' },
  };
  return {
    certRef: 'REF-0001',
    landlordName: 'Mr Landlord',
    landlordAddress: '1 Landlord Way',
    landlordEmail: 'l@example.com',
    landlordPhone: '020 7946 0000',
    tenantName: 'Ms Tenant',
    tenantEmail: 't@example.com',
    tenantPhone: '07700 900111',
    propertyAddress: '12 Road Lane, Leeds, LS2 2BB',
    appliances: [appliance],
    appliance,
    serviceDate: '08/12/2026',
    nextInspectionDate: '08/12/2027',
    inspectionDate: '08/12/2026',
    nextServiceDate: '08/12/2027',
    installationDate: '08/12/2026',
    commissioningDate: '08/12/2026',
    decommissioningDate: '08/12/2026',
    issueDate: '08/12/2026',
    reportDate: '08/12/2026',
    engineerSignature: '',
    customerSignature: '',
    finalChecks: {},
    finalInfo: {},
    notes: 'All in order.',
  };
}

test('every kind has a template registered', () => {
  for (const kind of KINDS) {
    assert.equal(hasGasTemplate(kind), true, `${kind} should be registered`);
  }
});

test('an unknown kind is reported, not rendered blank', () => {
  assert.equal(hasGasTemplate('something_new'), false);
  assert.equal(
    buildGasFormHtml({ kind: 'something_new', pdfData: {}, company, engineer }),
    null,
  );
});

for (const kind of KINDS) {
  test(`${kind} renders a complete document`, () => {
    const html = buildGasFormHtml({
      kind, pdfData: payloadFor(kind), company, engineer, companyLogo: '',
    });
    assert.ok(html, `${kind} returned no html`);
    assert.match(html, /<html/i);
    assert.match(html, /<\/html>/i);
    assert.match(html, /Blue Flame Services|12 Road Lane|Worcester/,
      'should carry at least one real value through');
  });

  test(`${kind} renders an unfilled but structurally complete record`, () => {
    // What the app actually stores for a form the engineer barely touched:
    // every field blank, but the shapes present — the gas analyser readings
    // are initialised from EMPTY_FGA, so fgaLow/fgaHigh always exist.
    //
    // This matters because the templates read a.fgaLow.co directly. That is
    // the app's own assumption, not something this port introduced, and it
    // holds for every payload the app can produce. A payload missing those
    // objects entirely throws, which buildGasFormHtml turns into null so the
    // viewer falls back to its readable field view rather than an error page.
    const blankFga = { co: '', co2: '', ratio: '' };
    const blankAppliance = {
      id: '1', location: '', make: '', model: '', type: '',
      serialNumber: '', gcNumber: '', fgaLow: blankFga, fgaHigh: blankFga,
    };
    const html = buildGasFormHtml({
      kind,
      pdfData: {
        appliances: [blankAppliance],
        appliance: blankAppliance,
        finalChecks: {},
        finalInfo: {},
      },
      company: { name: '', email: '', phone: '', address: '', logoUrl: '', signatureBase64: '' },
      engineer: { name: '', gasSafeNumber: '', gasLicenceNumber: '' },
    });
    assert.ok(html, `${kind} returned no html for a blank record`);
    assert.match(html, /<\/html>/i);
  });

  test(`${kind} degrades to null rather than throwing on a malformed payload`, () => {
    // Deliberately missing the fgaLow/fgaHigh objects the templates assume.
    const html = buildGasFormHtml({
      kind,
      pdfData: { appliances: [{ id: '1' }], appliance: { id: '1' }, finalChecks: {}, finalInfo: {} },
      company, engineer,
    });
    // Either it copes or it returns null — what must never happen is a throw
    // reaching the viewer.
    assert.ok(html === null || /<\/html>/i.test(html));
  });
}

test('a malformed payload returns null rather than throwing', () => {
  assert.equal(buildGasFormHtml({ kind: 'cp12', pdfData: null, company, engineer }), null);
  assert.equal(buildGasFormHtml({ kind: 'cp12', pdfData: undefined, company, engineer }), null);
});
