import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applianceToCp12,
  finalChecksToCp12,
  serviceRecordToCp12,
  unansweredAfterConversion,
} from '../src/portal/gasForms/convert.js';

/**
 * Service record → gas safety certificate.
 *
 * The case this exists for: fifteen properties serviced, then the landlord
 * says they needed CP12s. Everything measured at the property is already
 * recorded, and retyping it is fifteen chances to mistype a GC number.
 *
 * The tests that matter most here are the ones asserting what does NOT come
 * across. A CP12 asks questions a service record never asked, and a blank the
 * engineer has to fill is correct — a confident-looking guess is not.
 */

const appliance = {
  id: 'a1',
  category: 'Boiler',
  boilerType: 'Combi',
  location: 'Kitchen',
  make: 'Worcester',
  model: 'Greenstar 30i',
  serialNumber: 'SN-99',
  gcNumber: '47-406-12',
  flueType: 'Room Sealed',
  fuelType: 'Natural Gas',
  operatingPressure: '20.5',
  burnerPressure: '9.8',
  heatInput: '24',
  fgaLow: { co: '0.002', co2: '8.1', ratio: '0.0002' },
  fgaHigh: { co: '0.003', co2: '9.4', ratio: '0.0003' },
  safetyDeviceOperation: 'Pass',
  spillageTest: 'Pass',
  ventilationAdequate: 'Yes',
  applianceCondition: 'Safe',
  partsReplaced: 'Nothing',
};

// ─── What carries over ──────────────────────────────────────────

test('the measurements an engineer took at the property come across', () => {
  const out = applianceToCp12(appliance);

  assert.equal(out.location, 'Kitchen');
  assert.equal(out.make, 'Worcester');
  assert.equal(out.model, 'Greenstar 30i');
  assert.equal(out.serialNumber, 'SN-99');
  assert.equal(out.gcNumber, '47-406-12');
  assert.equal(out.flueType, 'Room Sealed');
  assert.equal(out.operatingPressure, '20.5');
  assert.deepEqual(out.fgaLow, appliance.fgaLow);
  assert.deepEqual(out.fgaHigh, appliance.fgaHigh);
});

test('category and boiler type become the appliance type', () => {
  assert.equal(applianceToCp12(appliance).type, 'Combi Boiler');
  assert.equal(applianceToCp12({ category: 'Fire' }).type, 'Fire');
  assert.equal(applianceToCp12({ category: 'Boiler' }).type, 'Boiler');
  assert.equal(applianceToCp12({}).type, '');
});

test('the questions both forms asked keep their answers', () => {
  const out = applianceToCp12(appliance);
  assert.equal(out.spillageTest, 'Pass');
  assert.equal(out.adequateVentilation, 'Yes');
  assert.equal(out.safetyDevices, 'Yes');       // from "safety device operation: Pass"
  assert.equal(out.applianceSafeToUse, 'Yes');  // from "condition: Safe"
  assert.equal(out.applianceServiced, 'Yes');   // it came off a service record
});

test('a failed safety device stays a failure, it does not become a blank', () => {
  const out = applianceToCp12({ ...appliance, safetyDeviceOperation: 'Fail' });
  assert.equal(out.safetyDevices, 'No');
});

test('an unsafe appliance stays unsafe', () => {
  const out = applianceToCp12({ ...appliance, applianceCondition: 'Unsafe' });
  assert.equal(out.applianceSafeToUse, 'No');
});

// ─── What deliberately does not ─────────────────────────────────

test('questions a service record never asked arrive blank', () => {
  // This is the whole safety argument for the feature. A CP12 asks these and
  // a service record does not, so nobody has answered them — and a
  // certificate that looks answered when it is not is worse than no feature.
  const out = applianceToCp12(appliance);

  assert.equal(out.landlordsAppliance, '');
  assert.equal(out.satisfactoryTermination, '');
  assert.equal(out.flueVisualCondition, '');
  assert.equal(out.applianceVisualCheck, '');
});

test('the flue flow test is the smoke pellet test by another name', () => {
  assert.equal(applianceToCp12({ ...appliance, flueFlowTest: 'Pass' }).smokePelletFlueTest, 'Pass');
  assert.equal(applianceToCp12({ ...appliance, flueFlowTest: 'Fail' }).smokePelletFlueTest, 'Fail');
});

test('an unanswered safety device does not become a pass', () => {
  const out = applianceToCp12({ ...appliance, safetyDeviceOperation: '' });
  assert.equal(out.safetyDevices, '');
});

test('the signature never travels', () => {
  // A signature is consent to one document, on one date, for one set of
  // findings.
  const out = serviceRecordToCp12({ customerSignature: 'data:image/png;base64,AAA' });
  assert.equal(out.customerSignature, '');
});

test('the inspection date is the day the work happened, not today', () => {
  // The visit being certified is the one that took place. Stamping today on
  // it would certify a visit that never happened and move the renewal a year
  // late with it.
  const out = serviceRecordToCp12(
    { serviceDate: '08/12/2026', nextInspectionDate: '14/03/2027' },
    { today: new Date(2026, 11, 18) },
  );
  assert.equal(out.inspectionDate, '08/12/2026');
  assert.equal(out.nextDueDate, '08/12/2027', 'next due is twelve months on from the inspection');
});

test('with no service date to go on it falls back to today', () => {
  const out = serviceRecordToCp12({}, { today: new Date(2026, 11, 18) });
  assert.equal(out.inspectionDate, '18/12/2026');
  assert.equal(out.nextDueDate, '18/12/2027');
});

test('the reference is not reused — a certificate gets its own', () => {
  const out = serviceRecordToCp12({ certRef: 'REF-0042' });
  assert.equal(out.certRef, '');
});

// ─── The customer becomes the landlord ──────────────────────────

test('the person paying becomes the landlord, and the property stays put', () => {
  const out = serviceRecordToCp12({
    customerName: 'A Patel',
    customerCompany: 'Patel Lettings',
    customerAddress: '9 High Street, Leeds, LS1 1AA',
    customerEmail: 'a@example.com',
    customerPhone: '07700900000',
    propertyAddress: '22 Brickfields Road, Worcester, WR4 9TJ',
  });

  assert.equal(out.landlordName, 'A Patel');
  assert.equal(out.landlordCompany, 'Patel Lettings');
  assert.equal(out.landlordAddress, '9 High Street, Leeds, LS1 1AA');
  assert.equal(out.landlordEmail, 'a@example.com');
  assert.equal(out.landlordPhone, '07700900000');
  // The two addresses are separate fields and must not be conflated — the
  // landlord lives in Leeds and the boiler is in Worcester.
  assert.equal(out.propertyAddress, '22 Brickfields Road, Worcester, WR4 9TJ');
  assert.notEqual(out.landlordAddress, out.propertyAddress);
});

test('there is no tenant on a service record, so there is none afterwards', () => {
  const out = serviceRecordToCp12({ customerName: 'A Patel' });
  assert.equal(out.tenantName, '');
  assert.equal(out.tenantEmail, '');
  assert.equal(out.tenantPhone, '');
});

// ─── Final checks ───────────────────────────────────────────────

test('the final checks both forms share come across', () => {
  const out = finalChecksToCp12({
    tightnessTestPerformed: 'Yes',
    emergencyControlAccessible: 'Yes',
    coAlarmFitted: 'Yes',
    coAlarmTested: 'Yes',
    coAlarmInDate: 'Yes',
    overallFaults: 'None found',
    additionalWork: 'Fit a filter',
  });

  assert.equal(out.tightnessTest, 'Yes');
  assert.equal(out.ecvAccessible, 'Yes');
  assert.equal(out.coAlarmFitted, 'Yes');
  assert.equal(out.coAlarmTestSatisfactory, 'Yes');
  assert.equal(out.coAlarmInDate, 'Yes');
  assert.equal(out.faults, 'None found; Additional work recommended: Fit a filter');
  assert.equal(out.rectificationWork, '');
});

test('CP12-only final checks stay blank', () => {
  const out = finalChecksToCp12({ tightnessTestPerformed: 'Yes' });
  assert.equal(out.visualInspection, '');
  assert.equal(out.equipotentialBonding, '');
});

// ─── Telling the engineer what is left ──────────────────────────

test('every blank is listed, not the handful the first version knew about', () => {
  // It used to name four fields and stay quiet about the rest, so a blank
  // bonding check or smoke alarm was invisible — worse than no banner,
  // because it implied the certificate was complete.
  const converted = serviceRecordToCp12({ appliances: [appliance] });
  const gaps = unansweredAfterConversion(converted);
  const kitchen = gaps.find(g => g.appliance === 'Kitchen');

  assert.ok(kitchen);
  for (const field of ["Landlord's appliance", 'Satisfactory termination',
                       'Flue visual condition', 'Appliance visual check']) {
    assert.ok(kitchen.fields.includes(field), `${field} should be listed`);
  }

  const final = gaps.find(g => g.appliance === 'Final checks');
  assert.ok(final, 'the final checks are part of the certificate too');
  for (const field of ['Satisfactory visual inspection', 'Equipotential bonding',
                       'Smoke alarm fitted', 'CO alarm test date']) {
    assert.ok(final.fields.includes(field), `${field} should be listed`);
  }
});

test("a boiler's defaulted N/A tests are not reported as blank", () => {
  // They are answered — N/A is an answer — so listing them would be noise on
  // every single boiler certificate.
  const converted = serviceRecordToCp12({ appliances: [appliance] });
  const kitchen = unansweredAfterConversion(converted).find(g => g.appliance === 'Kitchen');

  assert.ok(!kitchen.fields.includes('Spillage test'));
  assert.ok(!kitchen.fields.includes('Smoke pellet flue test'));
});

test('a hob gets no such default, and its blanks are reported', () => {
  const converted = serviceRecordToCp12({
    appliances: [{ id: 'h', category: 'Hob', location: 'Kitchen hob' }],
  });
  const hob = unansweredAfterConversion(converted).find(g => g.appliance === 'Kitchen hob');

  assert.ok(hob.fields.includes('Spillage test'));
  assert.ok(hob.fields.includes('Smoke pellet flue test'));
});

test('listing blanks never returns an error or a reason to stop', () => {
  // Blank fields are allowed. This is information, not validation — nothing
  // it returns may be used to block a preview, a save or a send.
  const gaps = unansweredAfterConversion(serviceRecordToCp12({ appliances: [appliance] }));
  assert.ok(Array.isArray(gaps));
  for (const group of gaps) {
    assert.ok(Array.isArray(group.fields));
    assert.ok(!('error' in group) && !('blocking' in group) && !('required' in group));
  }
});

test('the list shrinks as the engineer answers, and empties when done', () => {
  const converted = serviceRecordToCp12({ appliances: [appliance] });
  const before = unansweredAfterConversion(converted)
    .reduce((n, g) => n + g.fields.length, 0);

  converted.appliances[0].landlordsAppliance = 'Yes';
  const after = unansweredAfterConversion(converted)
    .reduce((n, g) => n + g.fields.length, 0);
  assert.equal(after, before - 1, 'answering one field removes exactly one entry');

  // Fill everything in and the banner has nothing left to say.
  for (const a of converted.appliances) {
    for (const key of ['location', 'make', 'model', 'type', 'serialNumber', 'gcNumber',
                       'flueType', 'operatingPressure', 'heatInput', 'safetyDevices',
                       'spillageTest', 'smokePelletFlueTest', 'satisfactoryTermination',
                       'flueVisualCondition', 'adequateVentilation', 'landlordsAppliance',
                       'inspected', 'applianceVisualCheck', 'applianceServiced',
                       'applianceSafeToUse']) {
      a[key] = a[key] || 'Yes';
    }
  }
  for (const key of ['visualInspection', 'ecvAccessible', 'tightnessTest',
                     'equipotentialBonding', 'coAlarmFitted', 'coAlarmTestSatisfactory',
                     'coAlarmTestDate', 'coAlarmExpiryDate', 'coAlarmInDate',
                     'smokeAlarmFitted', 'smokeAlarmTested']) {
    converted.finalChecks[key] = converted.finalChecks[key] || 'Yes';
  }
  assert.deepEqual(unansweredAfterConversion(converted), []);
});

// ─── Nothing is lost ────────────────────────────────────────────

test('defects and remedial work carry over, named by appliance', () => {
  // The worst bug in the first cut: a record with defects produced a
  // certificate with the defects box empty, while the banner said everything
  // had come across. A CP12 has no per-appliance free text, so it folds into
  // the certificate-wide boxes rather than vanishing.
  const out = serviceRecordToCp12({
    appliances: [{
      id: 'a', category: 'Boiler', location: 'Kitchen',
      defectsFound: 'Cracked heat exchanger seal',
      remedialActionTaken: 'Replaced seal',
      recommendedWork: 'Replace expansion vessel next visit',
      partsReplaced: 'Door seal',
      engineerNotes: 'Customer advised',
    }],
    finalInfo: { overallFaults: 'Nothing else found' },
  });

  assert.match(out.finalChecks.faults, /Cracked heat exchanger seal/);
  assert.match(out.finalChecks.faults, /Kitchen/);
  assert.match(out.finalChecks.faults, /Nothing else found/);
  assert.match(out.finalChecks.rectificationWork, /Replaced seal/);
  assert.match(out.finalChecks.faults, /Kitchen: Recommended, not carried out: Replace expansion vessel/);
  assert.doesNotMatch(out.finalChecks.rectificationWork, /expansion vessel/);
  assert.match(out.finalChecks.workCarriedOut, /Door seal/);
  assert.match(out.finalChecks.workCarriedOut, /Customer advised/);
});

test('readings with no CP12 column survive as text rather than vanishing', () => {
  const out = serviceRecordToCp12({
    appliances: [{ id: 'a', location: 'Kitchen', burnerPressure: '9.8',
                   standingPressure: '21', gasSoundness: 'Pass', fuelType: 'Natural Gas' }],
  });
  assert.match(out.finalChecks.workCarriedOut, /burner pressure 9\.8/);
  assert.match(out.finalChecks.workCarriedOut, /standing pressure 21/);
  assert.match(out.finalChecks.workCarriedOut, /gas soundness Pass/);
});

test('each appliance\'s defects are attributed to it', () => {
  const out = serviceRecordToCp12({
    appliances: [
      { id: 'a', location: 'Kitchen', defectsFound: 'Seal gone' },
      { id: 'b', location: 'Lounge fire', defectsFound: 'Pilot unstable' },
    ],
  });
  assert.match(out.finalChecks.faults, /Kitchen: Seal gone/);
  assert.match(out.finalChecks.faults, /Lounge fire: Pilot unstable/);
});

test('an unrecorded tightness test stays blank, like every other unanswered question', () => {
  const out = serviceRecordToCp12({ finalInfo: {} });
  assert.equal(out.finalChecks.tightnessTest, '');

  const na = serviceRecordToCp12({ finalInfo: { tightnessTestPerformed: 'N/A' } });
  assert.equal(na.finalChecks.tightnessTest, 'N/A', 'a recorded N/A stands');
});

test('a blank tightness test is listed in the blanks', () => {
  // It is not invented, it is reported — which is what the banner is for.
  const out = serviceRecordToCp12({ finalInfo: {} });
  const final = unansweredAfterConversion(out).find(g => g.appliance === 'Final checks');
  assert.ok(final.fields.includes('Tightness test'));
});

// ─── Nothing misreported ────────────────────────────────────────

test('recommended work is never certified as work carried out', () => {
  const { finalChecks } = serviceRecordToCp12({
    appliances: [{ ...appliance, recommendedWork: 'Replace flue seal' }],
    finalInfo: { additionalWork: 'Upgrade meter pipework' },
  });
  assert.match(finalChecks.faults, /Recommended, not carried out: Replace flue seal/);
  assert.match(finalChecks.faults, /Additional work recommended: Upgrade meter pipework/);
  assert.doesNotMatch(
    finalChecks.rectificationWork + finalChecks.workCarriedOut,
    /flue seal|meter pipework/,
  );
});

test('each failed installation check is recorded as a fault', () => {
  for (const [key, text] of [
    ['gasMeterCondition', 'Gas meter in good condition: No'],
    ['pipeworkCondition', 'Pipework condition satisfactory: No'],
    ['ventilationSatisfactory', 'Ventilation satisfactory: No'],
  ]) {
    assert.equal(finalChecksToCp12({ [key]: 'No' }).faults, text);
    for (const fine of ['Yes', 'N/A', '']) {
      assert.equal(finalChecksToCp12({ [key]: fine }).faults, '', `${key} ${fine}`);
    }
  }
});

test('notes stay separated on a certificate that collapses line breaks', () => {
  const { finalChecks } = serviceRecordToCp12({
    appliances: [
      { location: 'Kitchen', defectsFound: 'Seal gone\nCase loose' },
      { location: 'Lounge', defectsFound: 'Pilot unstable' },
    ],
  });
  assert.equal(finalChecks.faults, 'Kitchen: Seal gone; Case loose; Lounge: Pilot unstable');
});

// ─── Robustness ─────────────────────────────────────────────────

test('it survives a payload with nothing in it', () => {
  const out = serviceRecordToCp12(undefined);
  assert.equal(out.landlordName, '');
  assert.deepEqual(out.appliances, []);
  assert.ok(out.finalChecks);
});

test('every appliance comes across, not just the first', () => {
  const out = serviceRecordToCp12({
    appliances: [appliance, { ...appliance, id: 'a2', location: 'Airing cupboard' }],
  });
  assert.equal(out.appliances.length, 2);
  assert.deepEqual(out.appliances.map(a => a.location), ['Kitchen', 'Airing cupboard']);
});
