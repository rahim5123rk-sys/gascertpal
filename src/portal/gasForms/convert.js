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

  // These two asked the same question in the same words.
  if (appliance.spillageTest) next.spillageTest = appliance.spillageTest;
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

  // Deliberately NOT carried across, because the service record never asked:
  //   landlordsAppliance, satisfactoryTermination, flueVisualCondition,
  //   applianceVisualCheck, smokePelletFlueTest
  return next;
}

/** The parts of the final checks a service record genuinely answered. */
export function finalChecksToCp12(finalInfo) {
  const checks = { ...EMPTY_FINAL_CHECKS };
  if (!finalInfo) return checks;

  if (finalInfo.tightnessTestPerformed) checks.tightnessTest = finalInfo.tightnessTestPerformed;
  if (finalInfo.emergencyControlAccessible) checks.ecvAccessible = finalInfo.emergencyControlAccessible;
  if (finalInfo.coAlarmFitted) checks.coAlarmFitted = finalInfo.coAlarmFitted;
  if (finalInfo.coAlarmTested) checks.coAlarmTestSatisfactory = finalInfo.coAlarmTested;
  if (finalInfo.coAlarmInDate) checks.coAlarmInDate = finalInfo.coAlarmInDate;

  if (finalInfo.overallFaults) checks.faults = finalInfo.overallFaults;
  if (finalInfo.additionalWork) checks.rectificationWork = finalInfo.additionalWork;

  // Deliberately NOT mapped: visualInspection and equipotentialBonding are
  // CP12 questions with no equivalent on a service record, and
  // gasMeterCondition / pipeworkCondition / ventilationSatisfactory are
  // service-record questions with no CP12 field. Carrying either across would
  // be putting words in the engineer's mouth.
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
    finalChecks: finalChecksToCp12(data.finalInfo),

    inspectionDate: toDateInput(today),
    nextDueDate: toDateInput(addYears(today, 1)),
    renewalReminderEnabled: data.renewalReminderEnabled ?? true,

    // Never carried. A signature is consent to one document.
    customerSignature: '',
    certRef: '',
  };
}

/** Which fields a conversion left for the engineer, so the form can say so. */
export function unansweredAfterConversion(cp12Data) {
  const missing = [];
  for (const appliance of cp12Data?.appliances ?? []) {
    const blanks = [
      ['landlordsAppliance', "Landlord's appliance"],
      ['satisfactoryTermination', 'Flue termination satisfactory'],
      ['flueVisualCondition', 'Flue visual condition'],
      ['applianceVisualCheck', 'Appliance visual check'],
    ].filter(([key]) => !appliance[key]).map(([, label]) => label);

    if (blanks.length) missing.push({ appliance: appliance.location || 'Appliance', fields: blanks });
  }
  return missing;
}

function addYears(date, years) {
  const d = new Date(date);
  d.setFullYear(d.getFullYear() + years);
  return d;
}

function toDateInput(date) {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
