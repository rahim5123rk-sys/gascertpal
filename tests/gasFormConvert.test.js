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
  assert.equal(out.smokePelletFlueTest, '');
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

test('the service date does not become the inspection date', () => {
  // Reusing it would backdate a certificate issued today.
  const out = serviceRecordToCp12(
    { serviceDate: '2026-03-14', nextInspectionDate: '2027-03-14' },
    { today: new Date('2026-12-18T10:00:00Z') },
  );
  assert.equal(out.inspectionDate, '2026-12-18');
  assert.equal(out.nextDueDate, '2027-12-18');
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
    additionalWork: 'Replaced seal',
  });

  assert.equal(out.tightnessTest, 'Yes');
  assert.equal(out.ecvAccessible, 'Yes');
  assert.equal(out.coAlarmFitted, 'Yes');
  assert.equal(out.coAlarmTestSatisfactory, 'Yes');
  assert.equal(out.coAlarmInDate, 'Yes');
  assert.equal(out.faults, 'None found');
  assert.equal(out.rectificationWork, 'Replaced seal');
});

test('CP12-only final checks stay blank', () => {
  const out = finalChecksToCp12({ tightnessTestPerformed: 'Yes' });
  assert.equal(out.visualInspection, '');
  assert.equal(out.equipotentialBonding, '');
});

// ─── Telling the engineer what is left ──────────────────────────

test('the gaps are reported per appliance, so the form can point at them', () => {
  const converted = serviceRecordToCp12({ appliances: [appliance] });
  const gaps = unansweredAfterConversion(converted);

  assert.equal(gaps.length, 1);
  assert.equal(gaps[0].appliance, 'Kitchen');
  assert.ok(gaps[0].fields.includes("Landlord's appliance"));
  assert.ok(gaps[0].fields.includes('Flue termination satisfactory'));
});

test('nothing is reported once the engineer has answered', () => {
  const converted = serviceRecordToCp12({ appliances: [appliance] });
  for (const a of converted.appliances) {
    a.landlordsAppliance = 'Yes';
    a.satisfactoryTermination = 'Yes';
    a.flueVisualCondition = 'Yes';
    a.applianceVisualCheck = 'Yes';
  }
  assert.deepEqual(unansweredAfterConversion(converted), []);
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
