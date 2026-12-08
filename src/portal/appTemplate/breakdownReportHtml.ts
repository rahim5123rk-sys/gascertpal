// ============================================================
// ⚠ PORTED COPY — DO NOT EDIT BY HAND
//   Source: trade-flow-app/src/services/breakdownReportPdfGenerator.ts
//
// The buildHtml template, lifted unchanged so a certificate rendered on the
// web is the same document the app prints. Three mechanical changes only:
//
//   1. the ./pdf/shared import pulls just the pure helpers, from gasShared —
//      the originals sit beside expo-print and Supabase Storage, which turn
//      HTML into a file and do not exist in a browser;
//   2. registerFormPdf and the generatePdf* wrappers are dropped: those are
//      the app's print and share plumbing, not the template;
//   3. buildHtml and the title helper are exported.
//
// When the app's template changes, re-copy and re-apply those three.
// ============================================================

import type { BreakdownReportAppliance, BreakdownReportFinalInfo } from './types/breakdownReport.ts';
import {
  combineNotes,
  type BaseLockedPayload,
} from './gasShared.ts';
import { buildSingleApplianceFormHtml } from './singleApplianceFormTemplate.ts';

export interface BreakdownReportPdfData {
  customerName: string;
  customerCompany?: string;
  customerAddress: string;
  customerEmail: string;
  customerPhone: string;
  propertyAddress: string;
  appliances: BreakdownReportAppliance[];
  finalInfo: BreakdownReportFinalInfo;
  reportDate: string;
  customerSignature: string;
  certRef: string;
}

export interface BreakdownReportLockedPayload extends BaseLockedPayload<'breakdown_report', BreakdownReportPdfData> { kind: 'breakdown_report'; version: 1; }


export function buildHtml(pdfData: BreakdownReportPdfData, company: any, engineer: any, gasSafeLogo = '', companyLogo = '') {
  const appliance = pdfData.appliances?.[0] || {} as Partial<BreakdownReportAppliance>;
  const finalInfo = pdfData.finalInfo || {} as Partial<BreakdownReportFinalInfo>;
  const repairNotes = combineNotes(
    appliance?.engineerNotes,
    appliance?.remedialActionTaken ? `Work Carried Out: ${appliance.remedialActionTaken}` : '',
  );
  const diagnosisOutcome = combineNotes(
    finalInfo.repairOutcome,
    finalInfo.faultFound ? `Fault Found: ${finalInfo.faultFound}` : '',
    finalInfo.furtherWorkRequired ? `Further Work Required: ${finalInfo.furtherWorkRequired}` : '',
  );
  return buildSingleApplianceFormHtml({
    title: 'Breakdown / Repair Report',
    description: 'Record of diagnostic work, repair actions and final outcome for a single appliance visit.',
    accentColor: '#D97706',
    ref: pdfData.certRef,
    company,
    engineer,
    gasSafeLogoBase64: gasSafeLogo,
    companyLogoSrc: companyLogo,
    customerName: pdfData.customerName,
    customerCompany: pdfData.customerCompany,
    customerAddress: pdfData.customerAddress,
    customerEmail: pdfData.customerEmail,
    customerPhone: pdfData.customerPhone,
    propertyAddress: pdfData.propertyAddress,
    primaryDateLabel: 'Report Date',
    primaryDate: pdfData.reportDate,
    applianceHeading: 'Appliance Details',
    applianceSummary: [
      {label: 'Appliance Type', value: appliance?.category || ''},
      {label: 'Location', value: appliance?.location || ''},
      {label: 'Make / Model', value: [appliance?.make || '', appliance?.model || ''].filter(Boolean).join(' ')},
      {label: 'Serial Number', value: appliance?.serialNumber || ''},
      {label: 'GC Number', value: appliance?.gcNumber || ''},
      {label: 'Condition', value: appliance?.applianceCondition || ''},
    ],
    applianceSections: [
      {title: 'Fault Details', rows: [
        {label: 'Fault Symptoms', value: appliance?.faultSymptoms || ''},
        {label: 'Fault Code', value: appliance?.faultCode || ''},
        {label: 'Diagnostic Checks', value: appliance?.diagnosticChecks || ''},
        {label: 'Gas Soundness', value: appliance?.gasSoundness || ''},
        {label: 'Electrical Supply Safe', value: appliance?.electricalSupplySafe || ''},
        {label: 'Water Pressure', value: appliance?.waterPressure || ''},
        {label: 'Operating Pressure', value: appliance?.operatingPressure || ''},
        {label: 'Burner Pressure', value: appliance?.burnerPressure || ''},
      ]},
      {title: 'Repair Actions', rows: [
        {label: 'Parts Required', value: appliance?.partsRequired || ''},
        {label: 'Parts Fitted', value: appliance?.partsFitted || ''},
        {label: 'Temporary Repair Made', value: appliance?.temporaryRepairMade || ''},
        {label: 'Repair Notes', value: repairNotes},
      ]},
    ],
    finalSections: [{title: 'Final Outcome', rows: [
      {label: 'Diagnosis / Outcome', value: diagnosisOutcome},
      {label: 'Appliance Left Operational', value: finalInfo.applianceLeftOperational},
      {label: 'Customer Advised', value: finalInfo.customerAdvised},
    ]}],
    customerSignature: pdfData.customerSignature,
    footerNote: 'This report records the breakdown diagnostics and repair outcome for the appliance listed above.',
  });
}

export function title(payload: BreakdownReportLockedPayload) { return `Breakdown Report - ${payload.pdfData.customerName || 'Customer'}`; }
export async function buildBreakdownReportLockedPayload(data: BreakdownReportPdfData, companyId: string, userId: string): Promise<BreakdownReportLockedPayload> { const {company, engineer} = await getCompanyAndEngineer(companyId, userId); return {kind: 'breakdown_report', version: 1, savedAt: new Date().toISOString(), pdfData: data, company, engineer}; }
