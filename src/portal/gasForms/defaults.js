/**
 * Empty payloads, built from the app's own defaults.
 *
 * Imported rather than retyped: EMPTY_APPLIANCE and friends are the single
 * place that says what a payload contains, and a second hand-written copy here
 * would drift the first time the app gains a field.
 */

import { EMPTY_APPLIANCE, EMPTY_FINAL_CHECKS } from '../appTemplate/types/cp12.ts';
import {
  EMPTY_SERVICE_APPLIANCE, EMPTY_SERVICE_FINAL_INFO,
} from '../appTemplate/types/serviceRecord.ts';

/**
 * The two forms this screen can write.
 *
 * `documentType` is the value that goes in documents.type, and it is the kind
 * itself — not a prettier synonym. The portal's own documentKind() matches on
 * that column against GAS_FORM_KINDS, so a certificate saved under any other
 * string stops being recognised as a gas form: it drops off the filtered list
 * and the app cannot find it either.
 *
 * The other five gas forms — commissioning, decommissioning, warning notice,
 * breakdown report, installation certificate — are deliberately absent. They
 * are single-appliance forms with their own field sets, and rendering one of
 * them through this screen would show the wrong questions and save a mangled
 * payload over a real certificate. CreateGasForm refuses them rather than
 * guessing; see the editable check below.
 */
export const FORM_KINDS = {
  cp12: {
    kind: 'cp12',
    label: 'Gas Safety Certificate',
    short: 'CP12',
    documentType: 'cp12',
  },
  service_record: {
    kind: 'service_record',
    label: 'Service Record',
    short: 'Service Record',
    documentType: 'service_record',
  },
};

/** Every gas form the app can produce, editable here or not. */
export const ALL_GAS_KINDS = {
  cp12: 'Gas Safety Certificate',
  service_record: 'Service Record',
  commissioning: 'Commissioning Certificate',
  decommissioning: 'Decommissioning Certificate',
  warning_notice: 'Warning Notice',
  breakdown_report: 'Breakdown Report',
  installation_cert: 'Installation Certificate',
};

/** Whether this screen knows the questions that form asks. */
export function isEditableKind(kind) {
  return Object.prototype.hasOwnProperty.call(FORM_KINDS, kind);
}

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export function emptyCp12Appliance() {
  return { ...structuredClone(EMPTY_APPLIANCE), id: newId() };
}

export function emptyServiceAppliance() {
  return { ...structuredClone(EMPTY_SERVICE_APPLIANCE), id: newId() };
}

function isoDate(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function inAYear(date) {
  const d = new Date(date);
  d.setFullYear(d.getFullYear() + 1);
  return d;
}

export function emptyCp12(today = new Date()) {
  return {
    landlordName: '', landlordCompany: '', landlordAddress: '',
    landlordCity: '', landlordPostcode: '', landlordEmail: '', landlordPhone: '',
    tenantName: '', tenantEmail: '', tenantPhone: '',
    propertyAddress: '',
    appliances: [emptyCp12Appliance()],
    finalChecks: structuredClone(EMPTY_FINAL_CHECKS),
    inspectionDate: isoDate(today),
    nextDueDate: isoDate(inAYear(today)),
    renewalReminderEnabled: true,
    // Deliberately blank. The old template printed the landlord's name and
    // today's date here, which asserts a handover that may not have happened.
    receivedByName: '',
    receivedByDate: '',
    customerSignature: '',
    certRef: '',
  };
}

export function emptyServiceRecord(today = new Date()) {
  return {
    customerName: '', customerCompany: '', customerAddress: '',
    customerEmail: '', customerPhone: '',
    propertyAddress: '',
    appliances: [emptyServiceAppliance()],
    finalInfo: structuredClone(EMPTY_SERVICE_FINAL_INFO),
    serviceDate: isoDate(today),
    nextInspectionDate: isoDate(inAYear(today)),
    renewalReminderEnabled: true,
    customerSignature: '',
    certRef: '',
  };
}

export function emptyPayloadFor(kind, today = new Date()) {
  return kind === 'cp12' ? emptyCp12(today) : emptyServiceRecord(today);
}
