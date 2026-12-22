/**
 * Turning a service record into a gas safety certificate.
 *
 * The case this exists for: fifteen properties serviced, then the landlord
 * says what they actually needed was CP12s. Everything the engineer measured
 * at the property is already recorded — appliance, location, make, model,
 * flue, operating pressure, the FGA readings, the spillage test — and typing
 * it all a second time is both an hour of work and fifteen chances to mistype
 * a GC number.
 *
 * What it will NOT do is invent a reading. A CP12 asks several questions a
 * service record never asked — whether the appliance is the landlord's,
 * whether the flue termination is satisfactory, the equipotential bonding —
 * and those come across blank for the engineer to answer. A certificate is a
 * legal document about somebody's safety; a field nobody checked must look
 * like a field nobody checked.
 */

import { EMPTY_APPLIANCE, EMPTY_FINAL_CHECKS } from '../appTemplate/types/cp12.ts';
import { plusTwelveMonths, storedToday, toStoredDate } from './dates.js';

/** Fields that mean the same thing on both forms and carry straight over. */
const DIRECT_APPLIANCE_FIELDS = [
  'location',
  'make',
  'model',
  'serialNumber',
  'gcNumber',
  'flueType',
  'operatingPressure',
  'fgaLow',
  'fgaHigh',
];

/**
 * One serviced appliance as a CP12 appliance.
 *
 * `type` on a CP12 is the free-text appliance type; a service record records
 * it as a category plus a boiler type, so "Boiler" and "Combi" become
 * "Combi Boiler" where both are known.
 */
export function applianceToCp12(appliance) {
  const next = { ...EMPTY_APPLIANCE, id: appliance?.id ?? String(Date.now()) };
  if (!appliance) return next;

  for (const field of DIRECT_APPLIANCE_FIELDS) {
    const value = appliance[field];
    if (value && typeof value === 'object') next[field] = { ...value };
    else if (value) next[field] = value;
  }

  const category = (appliance.category || '').trim();
  const boiler = (appliance.boilerType || '').trim();
  next.type = category === 'Boiler' && boiler ? `${boiler} Boiler` : category;

  // Heat input is a bare number on both, but the service record has no unit
  // field — it is always kW there, and kW/h is the CP12 default.
  if (appliance.heatInput) next.heatInput = appliance.heatInput;

  // These asked the same question in the same words. The service record's
  // flue flow test is the smoke pellet test by another name.
  if (appliance.spillageTest) next.spillageTest = appliance.spillageTest;
  if (appliance.flueFlowTest) next.smokePelletFlueTest = appliance.flueFlowTest;
  if (appliance.ventilationAdequate) next.adequateVentilation = appliance.ventilationAdequate;

  // "Safety device operation: Pass" is the same finding as "safety devices
  // satisfactory: Yes". Anything else — a fail, or unanswered — is left for
  // the engineer rather than guessed at.
  if (appliance.safetyDeviceOperation === 'Pass') next.safetyDevices = 'Yes';
  else if (appliance.safetyDeviceOperation === 'Fail') next.safetyDevices = 'No';

  // It was serviced; that is the whole point of the document it came from.
  next.applianceServiced = 'Yes';
  next.inspected = 'Yes';

  // The service record's overall verdict on the appliance.
  if (appliance.applianceCondition === 'Safe') next.applianceSafeToUse = 'Yes';
  else if (appliance.applianceCondition === 'Unsafe') next.applianceSafeToUse = 'No';

  applyBoilerDefaults(next);

  // Deliberately NOT carried across, because the service record never asked:
  //   landlordsAppliance, satisfactoryTermination, flueVisualCondition,
  //   applianceVisualCheck
  return next;
}

/** Whether a CP12 appliance is a boiler, going on its free-text type. */
export function isBoiler(appliance) {
  return /boiler/i.test(appliance?.type ?? '');
}

/**
 * A boiler's spillage and smoke pellet tests default to N/A.
 *
 * Both are open-flue tests. A room-sealed boiler has nothing to spill into the
 * room, so the honest answer is "not applicable" rather than a blank an
 * engineer has to clear every single time. Only ever applied to a blank field,
 * so a real Pass or Fail — from the service record or typed here — always
 * wins, and it is never applied to a hob, cooker or fire where the test does
 * mean something.
 */
export function applyBoilerDefaults(appliance) {
  if (!isBoiler(appliance)) return appliance;
  if (!appliance.spillageTest) appliance.spillageTest = 'N/A';
  if (!appliance.smokePelletFlueTest) appliance.smokePelletFlueTest = 'N/A';
  return appliance;
}

/** Installation checks a CP12 has no tickbox for. A "No" is a fault. */
const INSTALLATION_CHECKS = [
  ['gasMeterCondition', 'Gas meter in good condition'],
  ['pipeworkCondition', 'Pipework condition satisfactory'],
  ['ventilationSatisfactory', 'Ventilation satisfactory'],
];

/** Free text on one line: the certificate collapses line breaks when printed. */
const oneLine = (value) => String(value)
  .split(/\r?\n/).map(line => line.trim()).filter(Boolean).join('; ');

/**
 * Everything the engineer wrote down, gathered where the certificate can hold it.
 *
 * A service record records defects, remedial action, recommended work, parts
 * and notes PER APPLIANCE. A CP12 has no per-appliance free text at all — it
 * has three boxes for the whole certificate. So the appliance text is folded
 * into those three, each line named by the appliance it came from.
 *
 * This is the fix for the worst bug in the first cut: copying a record with
 * defects produced a certificate with the defects box empty, while the banner
 * said everything had come across. Losing a recorded defect off a gas safety
 * certificate is the single most damaging thing this feature could do.
 *
 * Recommended work goes with the faults, labelled. The other two boxes are
 * headed "carried out", and would certify work nobody has done.
 */
export function gatherNarrative(pdfData) {
  const appliances = Array.isArray(pdfData?.appliances) ? pdfData.appliances : [];
  const final = pdfData?.finalInfo ?? {};

  const faults = [];
  const rectification = [];
  const carriedOut = [];

  const named = (appliance, index, value) => {
    const where = (appliance.location || '').trim()
      || (appliance.category || '').trim()
      || `Appliance ${index + 1}`;
    return `${where}: ${oneLine(value)}`;
  };

  appliances.forEach((appliance, index) => {
    if (appliance.defectsFound) faults.push(named(appliance, index, appliance.defectsFound));
    if (appliance.remedialActionTaken) {
      rectification.push(named(appliance, index, appliance.remedialActionTaken));
    }
    if (appliance.recommendedWork) {
      faults.push(named(
        appliance, index, `Recommended, not carried out: ${appliance.recommendedWork}`,
      ));
    }
    if (appliance.partsReplaced) {
      carriedOut.push(named(appliance, index, `parts fitted — ${appliance.partsReplaced}`));
    }
    if (appliance.engineerNotes) carriedOut.push(named(appliance, index, appliance.engineerNotes));

    // Readings a service record takes that a CP12 has no column for. Kept as
    // a line of text rather than dropped, so the certificate still carries
    // what was measured.
    const readings = [
      ['burner pressure', appliance.burnerPressure],
      ['standing pressure', appliance.standingPressure],
      ['gas soundness', appliance.gasSoundness],
      ['fuel', appliance.fuelType],
    ].filter(([, v]) => v).map(([label, v]) => `${label} ${v}`);
    if (readings.length) carriedOut.push(named(appliance, index, readings.join(', ')));
  });

  // The installation-wide findings go in first, ahead of the per-appliance
  // detail. The service record prints additionalWork as "Additional Work
  // Recommended", so it keeps that meaning here.
  const installation = INSTALLATION_CHECKS
    .filter(([key]) => final[key] === 'No')
    .map(([, label]) => `${label}: No`);
  if (final.overallFaults) installation.unshift(oneLine(final.overallFaults));
  if (final.additionalWork) {
    installation.push(`Additional work recommended: ${oneLine(final.additionalWork)}`);
  }
  faults.unshift(...installation);

  return {
    faults: faults.join('; '),
    rectificationWork: rectification.join('; '),
    workCarriedOut: carriedOut.join('; '),
  };
}

/** The parts of the final checks a service record genuinely answered. */
export function finalChecksToCp12(finalInfo, pdfData) {
  const checks = { ...EMPTY_FINAL_CHECKS };
  if (!finalInfo && !pdfData) return checks;
  const info = finalInfo ?? {};

  if (info.emergencyControlAccessible) checks.ecvAccessible = info.emergencyControlAccessible;
  if (info.coAlarmFitted) checks.coAlarmFitted = info.coAlarmFitted;
  if (info.coAlarmTested) checks.coAlarmTestSatisfactory = info.coAlarmTested;
  if (info.coAlarmInDate) checks.coAlarmInDate = info.coAlarmInDate;

  // An unrecorded tightness test stays blank, as every other unanswered
  // question does. It is then listed in the blanks, where the engineer can
  // answer it or leave it.
  if (info.tightnessTestPerformed) checks.tightnessTest = info.tightnessTestPerformed;

  const narrative = gatherNarrative(pdfData ?? { finalInfo: info });
  checks.faults = narrative.faults;
  checks.rectificationWork = narrative.rectificationWork;
  checks.workCarriedOut = narrative.workCarriedOut;

  // Deliberately NOT mapped: visualInspection and equipotentialBonding are
  // CP12 questions with no equivalent on a service record, and
  // gasMeterCondition / pipeworkCondition / ventilationSatisfactory are
  // service-record questions with no CP12 field — a "No" is written into the
  // faults above rather than being guessed into a tickbox.
  return checks;
}

/**
 * A whole service record payload as the starting point for a CP12.
 *
 * Returns the `pdfData` shape a CP12 expects. Dates are deliberately not
 * carried: the inspection date is the date of the inspection being certified,
 * and reusing the service date would backdate a certificate issued today.
 */
export function serviceRecordToCp12(pdfData, { today = new Date() } = {}) {
  const data = pdfData ?? {};
  const appliances = Array.isArray(data.appliances) ? data.appliances : [];
  // The app stores dd/mm/yyyy, which new Date() reads as American and
  // rejects — so this used to fall through to today on every single copy.
  const inspection = toStoredDate(data.serviceDate) || storedToday(today);

  return {
    // The customer on a service record is whoever is paying; on a CP12 that
    // is the landlord. Same person, different word on the certificate.
    landlordName: data.customerName ?? '',
    landlordCompany: data.customerCompany ?? '',
    landlordAddress: data.customerAddress ?? '',
    landlordCity: '',
    landlordPostcode: '',
    landlordEmail: data.customerEmail ?? '',
    landlordPhone: data.customerPhone ?? '',

    // A service record has no tenant section at all.
    tenantName: '',
    tenantEmail: '',
    tenantPhone: '',

    propertyAddress: data.propertyAddress ?? '',

    appliances: appliances.map(applianceToCp12),
    finalChecks: finalChecksToCp12(data.finalInfo, data),

    // The inspection happened on the day the service happened — that is the
    // visit being certified. Stamping today's date on it would certify a
    // visit that did not take place, and quietly move the renewal with it.
    inspectionDate: inspection,
    nextDueDate: plusTwelveMonths(inspection),
    renewalReminderEnabled: data.renewalReminderEnabled ?? true,

    // Never carried. A signature is consent to one document, and a handover
    // the engineer has not yet made is not ours to assert.
    receivedByName: '',
    receivedByDate: '',
    customerSignature: '',
    certRef: '',
  };
}

/**
 * Every blank on the certificate, named.
 *
 * The first version listed four fields it knew about and said nothing of the
 * rest, so a blank smoke pellet test or an unanswered bonding check was
 * invisible — worse than no banner, because the banner implied it was
 * complete.
 *
 * This is INFORMATION, never a gate. An engineer leaves fields blank on
 * purpose, and a certificate with deliberate blanks must still preview, save
 * and send. Nothing here returns a validation error; it returns a list.
 */

const APPLIANCE_LABELS = {
  location: 'Location', make: 'Make', model: 'Model', type: 'Type',
  serialNumber: 'Serial number', gcNumber: 'GC number', flueType: 'Flue type',
  operatingPressure: 'Operating pressure', heatInput: 'Heat input',
  safetyDevices: 'Safety devices', spillageTest: 'Spillage test',
  smokePelletFlueTest: 'Smoke pellet flue test',
  satisfactoryTermination: 'Satisfactory termination',
  flueVisualCondition: 'Flue visual condition',
  adequateVentilation: 'Adequate ventilation',
  landlordsAppliance: "Landlord's appliance",
  inspected: 'Inspected', applianceVisualCheck: 'Appliance visual check',
  applianceServiced: 'Appliance serviced', applianceSafeToUse: 'Appliance safe to use',
};

const FINAL_LABELS = {
  visualInspection: 'Satisfactory visual inspection',
  ecvAccessible: 'ECV accessible',
  tightnessTest: 'Tightness test',
  equipotentialBonding: 'Equipotential bonding',
  coAlarmFitted: 'CO alarm fitted',
  coAlarmTestSatisfactory: 'CO alarm test satisfactory',
  coAlarmTestDate: 'CO alarm test date',
  coAlarmExpiryDate: 'CO alarm expiry date',
  coAlarmInDate: 'CO alarm within date',
  smokeAlarmFitted: 'Smoke alarm fitted',
  smokeAlarmTested: 'Smoke alarm tested',
};

/** Free text is blank far more often than not, and that is unremarkable. */
const NOT_WORTH_MENTIONING = new Set(['faults', 'rectificationWork', 'workCarriedOut']);

/** The FGA readings, which are blank on plenty of legitimate certificates. */
const OPTIONAL_APPLIANCE_FIELDS = new Set(['fgaLow', 'fgaHigh', 'heatInputUnit']);

export function unansweredAfterConversion(cp12Data) {
  const groups = [];

  (cp12Data?.appliances ?? []).forEach((appliance, index) => {
    const blanks = Object.keys(APPLIANCE_LABELS)
      .filter(key => !OPTIONAL_APPLIANCE_FIELDS.has(key))
      .filter(key => !String(appliance[key] ?? '').trim())
      .map(key => APPLIANCE_LABELS[key]);

    if (blanks.length) {
      groups.push({
        appliance: appliance.location || appliance.type || `Appliance ${index + 1}`,
        fields: blanks,
      });
    }
  });

  const finalBlanks = Object.keys(FINAL_LABELS)
    .filter(key => !NOT_WORTH_MENTIONING.has(key))
    .filter(key => !String(cp12Data?.finalChecks?.[key] ?? '').trim())
    .map(key => FINAL_LABELS[key]);

  if (finalBlanks.length) groups.push({ appliance: 'Final checks', fields: finalBlanks });

  return groups;
}
