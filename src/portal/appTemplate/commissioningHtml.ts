// ============================================================
// ⚠ PORTED COPY — DO NOT EDIT BY HAND
//   Source: trade-flow-app/src/services/commissioningPdfGenerator.ts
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

import type {
    CommissioningAppliance,
    CommissioningFinalInfo,
} from './types/commissioning.ts';
import {
  combineNotes,
  type BaseLockedPayload,
} from './gasShared.ts';
import { buildSingleApplianceFormHtml } from './singleApplianceFormTemplate.ts';

export interface CommissioningPdfData {
  customerName: string;
  customerCompany?: string;
  customerAddress: string;
  customerEmail: string;
  customerPhone: string;
  propertyAddress: string;
  appliances: CommissioningAppliance[];
  finalInfo: CommissioningFinalInfo;
  commissioningDate: string;
  nextServiceDate: string;
  customerSignature: string;
  certRef: string;
}

export interface CommissioningLockedPayload extends BaseLockedPayload<'commissioning', CommissioningPdfData> {
  kind: 'commissioning';
  version: 1;
}

export function buildHtml(pdfData: CommissioningPdfData, company: any, engineer: any, gasSafeLogo = '', companyLogo = '') {
  const appliance = pdfData.appliances?.[0] || {} as Partial<CommissioningAppliance>;
  const finalInfo = pdfData.finalInfo || {} as Partial<CommissioningFinalInfo>;
  const workNotes = combineNotes(
    appliance?.engineerNotes,
    appliance?.defectsFound ? `Defects Found: ${appliance.defectsFound}` : '',
    appliance?.remedialActionTaken ? `Remedial Action Taken: ${appliance.remedialActionTaken}` : '',
  );
  const outcomeNotes = combineNotes(
    finalInfo.commissioningOutcome,
    finalInfo.additionalWorkRequired ? `Further Work Required: ${finalInfo.additionalWorkRequired}` : '',
  );

  return buildSingleApplianceFormHtml({
    title: 'Commissioning Certificate',
    description: 'Record of appliance commissioning, set-up checks, readings and handover for a single gas appliance.',
    accentColor: '#7C3AED',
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
    primaryDateLabel: 'Commissioned On',
    primaryDate: pdfData.commissioningDate,
    secondaryDateLabel: 'Next Service Due',
    secondaryDate: pdfData.nextServiceDate,
    applianceHeading: 'Appliance Details',
    applianceSummary: [
      {label: 'Appliance Type', value: appliance?.category || ''},
      {label: 'Location', value: appliance?.location || ''},
      {label: 'Make / Model', value: [appliance?.make || '', appliance?.model || ''].filter(Boolean).join(' ')},
      {label: 'Serial Number', value: appliance?.serialNumber || ''},
      {label: 'GC Number', value: appliance?.gcNumber || ''},
      {label: 'Fuel / Flue', value: [appliance?.fuelType || '', appliance?.flueType || ''].filter(Boolean).join(' / ')},
    ],
    applianceSections: [
      {
        title: 'Readings & Analysis',
        rows: [
          {label: 'Inlet Working Pressure', value: appliance?.inletWorkingPressure || ''},
          {label: 'Burner Pressure', value: appliance?.burnerPressure || ''},
          {label: 'Gas Rate', value: appliance?.gasRate || ''},
          {label: 'Heat Input', value: appliance?.heatInput || ''},
          {label: 'Operating Pressure', value: appliance?.operatingPressure || ''},
          {label: 'Standing Pressure', value: appliance?.standingPressure || ''},
          {label: 'FGA Low', value: appliance ? `${appliance.fgaLow.co || '-'} / ${appliance.fgaLow.co2 || '-'} / ${appliance.fgaLow.ratio || '-'}` : ''},
          {label: 'FGA High', value: appliance ? `${appliance.fgaHigh.co || '-'} / ${appliance.fgaHigh.co2 || '-'} / ${appliance.fgaHigh.ratio || '-'}` : ''},
        ],
      },
      {
        title: 'Commissioning Checks',
        rows: [
          {label: 'Gas Soundness', value: appliance?.gasSoundness || ''},
          {label: 'Ventilation Adequate', value: appliance?.ventilationAdequate || ''},
          {label: 'Controls Operational', value: appliance?.controlsOperational || ''},
          {label: 'Safety Device Operation', value: appliance?.safetyDeviceOperation || ''},
          {label: 'Electrical Polarity Correct', value: appliance?.electricalPolarityCorrect || ''},
          {label: 'Earth Continuity', value: appliance?.earthContinuity || ''},
          {label: 'Flue Integrity', value: appliance?.flueIntegrity || ''},
          {label: 'Condensate Installed', value: appliance?.condensateInstalled || ''},
          {label: 'System Flushed', value: appliance?.systemFlushed || ''},
          {label: 'Inhibitor Added', value: appliance?.inhibitorAdded || ''},
          {label: 'System Balanced', value: appliance?.systemBalanced || ''},
          {label: 'Benchmark Completed', value: appliance?.benchmarkCompleted || ''},
          {label: 'Instructions Left', value: appliance?.manufacturerInstructionsLeft || ''},
          {label: 'User Demonstration', value: appliance?.userDemonstrationCompleted || ''},
        ],
      },
      {
        title: 'Outcome & Notes',
        rows: [
          {label: 'Appliance Condition', value: appliance?.applianceCondition || ''},
          {label: 'Work Notes', value: workNotes},
        ],
      },
    ],
    finalSections: [
      {
        title: 'Final Checks',
        rows: [
          {label: 'Tightness Test Performed', value: finalInfo.tightnessTestPerformed},
          {label: 'Emergency Control Accessible', value: finalInfo.emergencyControlAccessible},
          {label: 'Pipework Condition', value: finalInfo.pipeworkCondition},
          {label: 'Meter Installation Satisfactory', value: finalInfo.meterInstallationSatisfactory},
          {label: 'CO Alarm Fitted', value: finalInfo.coAlarmFitted},
          {label: 'Outcome / Further Work', value: outcomeNotes},
        ],
      },
    ],
    customerSignature: pdfData.customerSignature,
    footerNote: 'This certificate records the commissioning checks completed on the appliance listed above. Revisit manufacturer instructions and appliance settings before any future servicing or adjustment.',
  });
}

export function title(payload: CommissioningLockedPayload) {
  return `Commissioning - ${payload.pdfData.customerName || 'Customer'}`;
}

export async function buildCommissioningLockedPayload(
  data: CommissioningPdfData,
  companyId: string,
  userId: string,
): Promise<CommissioningLockedPayload> {
  const {company, engineer} = await getCompanyAndEngineer(companyId, userId);
  return {
    kind: 'commissioning',
    version: 1,
    savedAt: new Date().toISOString(),
    pdfData: data,
    company,
    engineer,
  };
}




