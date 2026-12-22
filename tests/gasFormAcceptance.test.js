import test from 'node:test';
import assert from 'node:assert/strict';
import { serviceRecordToCp12, unansweredAfterConversion } from '../src/portal/gasForms/convert.js';
import { buildGasDocumentRow, customerSnapshotFrom, expiryDateFrom } from '../src/portal/gasForms/save.js';
import { buildGasFormHtml } from '../src/portal/appTemplate/gasRegistry.js';
import { matchesSearch, propertyAddressOf } from '../src/portal/lib/documents.js';

/**
 * The whole journey, as reported.
 *
 * An old boiler service record with defects and blank checks, copied to a
 * certificate. Every step of the acceptance check in one place, because these
 * bugs were each individually small and together made the feature unusable.
 */

/** A real-shaped service record: December, a boiler with defects, much unanswered. */
const SOURCE = {
  customerName: 'Patel Lettings',
  customerCompany: 'Patel Lettings Ltd',
  customerAddress: '9 High Street, Leeds, LS1 1AA',
  customerEmail: 'a@example.com',
  customerPhone: '07700900000',
  propertyAddress: '14 Bromyard Road, Worcester, WR2 5EE',
  serviceDate: '08/12/2026',   // as the app stores it: dd/mm/yyyy
  nextInspectionDate: '08/12/2027',
  certRef: 'SR-0019',
  customerSignature: 'data:image/png;base64,SIGNED',
  appliances: [{
    id: 'a1',
    category: 'Boiler', boilerType: 'Combi', location: 'Kitchen',
    make: 'Worcester', model: 'Greenstar 30i', gcNumber: '47-406-12',
    flueType: 'Room Sealed', operatingPressure: '20.5', burnerPressure: '9.8',
    defectsFound: 'Cracked heat exchanger seal',
    remedialActionTaken: 'Seal replaced',
    recommendedWork: 'Expansion vessel due next visit',
    applianceCondition: 'Safe',
    // Deliberately unanswered, as on a real hurried record.
    safetyDeviceOperation: '', spillageTest: '', flueFlowTest: '',
  }],
  finalInfo: { overallFaults: '', additionalWork: '' },
};

const converted = () => serviceRecordToCp12(SOURCE, { today: new Date('2026-12-19T09:00:00Z') });

test('the inspection date is the service date, not today', () => {
  // And in the format the app stores and the certificate prints. Reading it
  // as ISO is what made every copy fall back to the day it was copied:
  // new Date('08/12/2026') is Invalid Date.
  assert.equal(converted().inspectionDate, '08/12/2026');
});

test('the renewal is twelve months after the inspection', () => {
  assert.equal(converted().nextDueDate, '08/12/2027');
});

test('the defects and the remedial work come across', () => {
  const out = converted();
  assert.match(out.finalChecks.faults, /Cracked heat exchanger seal/);
  assert.match(out.finalChecks.rectificationWork, /Seal replaced/);
  assert.match(out.finalChecks.faults, /Recommended, not carried out: Expansion vessel/);
  assert.doesNotMatch(out.finalChecks.rectificationWork, /Expansion vessel/);
});

test("the boiler's spillage and smoke pellet tests read N/A", () => {
  const [boiler] = converted().appliances;
  assert.equal(boiler.spillageTest, 'N/A');
  assert.equal(boiler.smokePelletFlueTest, 'N/A');
});

test('and are not then reported as blank', () => {
  const kitchen = unansweredAfterConversion(converted()).find(g => g.appliance === 'Kitchen');
  assert.ok(!kitchen.fields.includes('Spillage test'));
  assert.ok(!kitchen.fields.includes('Smoke pellet flue test'));
});

test('every other blank is listed', () => {
  const gaps = unansweredAfterConversion(converted());
  const kitchen = gaps.find(g => g.appliance === 'Kitchen');
  const final = gaps.find(g => g.appliance === 'Final checks');

  for (const f of ["Landlord's appliance", 'Satisfactory termination',
                   'Flue visual condition', 'Appliance visual check', 'Safety devices']) {
    assert.ok(kitchen.fields.includes(f), `${f} should be listed`);
  }
  for (const f of ['Satisfactory visual inspection', 'Equipotential bonding',
                   'Smoke alarm fitted', 'CO alarm test date', 'CO alarm expiry date']) {
    assert.ok(final.fields.includes(f), `${f} should be listed`);
  }
});

test('no safety check is answered that nobody answered', () => {
  // The rule the whole feature turns on. A service record that left the
  // safety device operation blank must not produce a certificate saying the
  // safety devices are satisfactory.
  const [boiler] = converted().appliances;
  for (const key of ['safetyDevices', 'satisfactoryTermination', 'flueVisualCondition',
                     'adequateVentilation', 'landlordsAppliance', 'applianceVisualCheck']) {
    assert.equal(boiler[key], '', `${key} was answered by nobody and must stay blank`);
  }
  // And nothing anywhere silently became a Pass.
  assert.ok(!Object.entries(boiler)
    .filter(([k]) => !['spillageTest', 'smokePelletFlueTest'].includes(k))
    .some(([, v]) => v === 'Pass'));
});

test('a blank certificate still renders — blanks never block a preview', () => {
  const html = buildGasFormHtml({
    kind: 'cp12',
    pdfData: converted(),
    company: { name: 'Blue Flame' },
    engineer: { name: 'R Khan' },
    companyLogo: '',
  });
  assert.ok(html && html.length > 1000, 'a certificate with blanks must still preview');
  assert.match(html, /Bromyard/, 'the property is on the certificate');
  assert.match(html, /Cracked heat exchanger seal/, 'so are the defects');
});

test('and still saves — nothing validates it away', () => {
  const pdfData = converted();
  const row = buildGasDocumentRow({
    documentType: 'cp12',
    payload: { kind: 'cp12', version: 1, pdfData },
    companyId: 'co-1', userId: 'u-1', certRef: 'REF-0043',
    expiryDate: expiryDateFrom('cp12', pdfData),
    customerSnapshot: customerSnapshotFrom('cp12', pdfData),
    label: 'Gas Safety Certificate',
    now: new Date('2026-12-19T09:00:00Z'),
  });

  assert.equal(row.type, 'cp12');
  assert.ok(row.expiry_date.startsWith('2027-12-08'),
            `expiry should be the renewal date, got ${row.expiry_date}`);
});

test('it then lists under the property and is found by the street name', () => {
  const pdfData = converted();
  const saved = {
    type: 'cp12',
    reference: 'REF-0043',
    customer_snapshot: customerSnapshotFrom('cp12', pdfData),
    payment_info: JSON.stringify({ kind: 'cp12', pdfData }),
  };

  assert.match(propertyAddressOf(saved), /Bromyard/);
  assert.ok(!propertyAddressOf(saved).includes('High Street'), 'not the landlord');

  const haystack = [saved.reference, saved.customer_snapshot.name,
                    propertyAddressOf(saved), saved.customer_snapshot.address_line_1];
  assert.ok(matchesSearch(haystack, 'Bromyard'));
  assert.ok(matchesSearch(haystack, 'Patel'));
  assert.ok(matchesSearch(haystack, 'REF-0043'));
});

test('the signature and received-by do not travel', () => {
  const out = converted();
  assert.equal(out.customerSignature, '');
  assert.equal(out.receivedByName, '');
  assert.equal(out.receivedByDate, '');
});

// ─── Keep working ───────────────────────────────────────────────

test('a boiler and a hob on one certificate behave differently', () => {
  const out = serviceRecordToCp12({
    ...SOURCE,
    appliances: [
      SOURCE.appliances[0],
      { id: 'a2', category: 'Hob', location: 'Kitchen hob' },
    ],
  });

  assert.equal(out.appliances.length, 2);
  assert.equal(out.appliances[0].spillageTest, 'N/A', 'boiler defaults');
  assert.equal(out.appliances[1].spillageTest, '', 'a hob gets no such default');
});

test('tightness can still be N/A', () => {
  const na = serviceRecordToCp12({ finalInfo: { tightnessTestPerformed: 'N/A' } });
  assert.equal(na.finalChecks.tightnessTest, 'N/A');
});

test('tightness offers exactly the three answers the app offers', async () => {
  // The app is the reference. The web form must not invent a fourth option
  // that a phone-made certificate could never carry.
  const { CP12_FINAL_SECTIONS } = await import('../src/portal/gasForms/schema.js');
  const tightness = CP12_FINAL_SECTIONS
    .flatMap(s => s.fields)
    .find(f => f.key === 'tightnessTest');

  assert.deepEqual(tightness.options, ['Yes', 'No', 'N/A']);
});
