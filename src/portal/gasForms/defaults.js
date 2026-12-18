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

export const FORM_KINDS = {
  cp12: {
    kind: 'cp12',
    label: 'Gas Safety Certificate',
    short: 'CP12',
    documentType: 'gas_safety_certificate',
  },
  service_record: {
    kind: 'service_record',
    label: 'Service Record',
    short: 'Service Record',
    documentType: 'service_record',
  },
};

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
