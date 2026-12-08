// ============================================================
// FILE: src/portal/appTemplate/gasShared.ts
//
// ⚠ EXTRACTED COPY — DO NOT EDIT BY HAND
//   Source: trade-flow-app/src/services/pdf/shared.ts
//
// Only the pure exports the seven gas form templates need. The source module
// cannot be copied whole: it also wraps expo-print, expo-sharing, expo-asset
// and Supabase Storage — the parts that turn HTML into a file and upload it,
// none of which exist in a browser. The HTML-building helpers below are
// lifted unchanged, so a certificate rendered on the web is the same document
// the app prints.
//
// When the app's shared PDF module changes, re-extract this file.
// ============================================================

import { escapeHtml } from './escapeHtml.ts';

export const esc = (v: unknown): string => escapeHtml(v);

export const combineNotes = (...parts: Array<string | null | undefined>) =>
  parts.map((part) => part?.trim()).filter(Boolean).join('\n\n');

// ─── Shared type contracts ──────────────────────────────────────

export interface CompanyInfo {
  name: string;
  email: string;
  phone: string;
  address: string;
  logoUrl: string;
  signatureBase64: string;
}

export interface CompanyInfo {
  name: string;
  email: string;
  phone: string;
  address: string;
  logoUrl: string;
  signatureBase64: string;
}

export interface EngineerInfo {
  name: string;
  gasSafeNumber: string;
  gasLicenceNumber: string;
}

export interface BaseLockedPayload<K extends string = string, D = unknown> {
  kind: K;
  version: number;
  savedAt: string;
  pdfData: D;
  company: CompanyInfo;
  engineer: EngineerInfo;
}

export const tickH = (val: string): string => {
  if (!val) return '';
  if (val === 'Yes' || val === 'Pass')
    return '<span style="color:#16a34a;font-weight:800;">✓</span>';
  if (val === 'No' || val === 'Fail')
    return '<span style="color:#dc2626;font-weight:800;">✗</span>';
  return '<span style="color:#6b7280;">N/A</span>';
};

export const checkInH = (val: string, col: 'Yes' | 'No' | 'N/A'): string => {
  if (!val) return '';
  if (col === 'Yes' && (val === 'Yes' || val === 'Pass'))
    return '<span style="color:#16a34a;font-weight:800;font-size:10pt;">✓</span>';
  if (col === 'No' && (val === 'No' || val === 'Fail'))
    return '<span style="color:#dc2626;font-weight:800;font-size:10pt;">✗</span>';
  if (col === 'N/A' && val === 'N/A')
    return '<span style="color:#9ca3af;font-weight:700;font-size:7pt;">N/A</span>';
  return '';
};

export function parseAddress(address: string): {
  line1: string;
  line2: string;
  city: string;
  postcode: string;
} {
  const parts = (address || '').split(',').map((s) => s.trim()).filter(Boolean);
  const line1 = parts[0] || address || '';
  let line2 = '';
  let city = '';
  let postcode = '';

  if (parts.length >= 4) {
    line2 = parts.slice(1, -2).join(', ');
    city = parts[parts.length - 2] || '';
    postcode = parts[parts.length - 1] || '';
  } else if (parts.length === 3) {
    city = parts[1] || '';
    postcode = parts[2] || '';
  } else if (parts.length === 2) {
    postcode = parts[1] || '';
  }

  return { line1, line2, city, postcode };
}

export function getBaseCss(): string {
  return `
  @page { margin: 0; size: A4 landscape; }
  * { box-sizing: border-box; margin: 0; padding: 0; }

  html, body {
    width: 297mm;
    margin: 0; padding: 0;
  }

  body {
    font-family: 'Helvetica Neue', Arial, Helvetica, sans-serif;
    font-size: 7pt;
    line-height: 1.2;
    color: #111827;
    background: #fff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .page {
    width: 100%;
    padding: 3mm;
    display: flex;
    flex-direction: column;
  }

  /* ── Global table styles ── */
  table { width: 100%; border-collapse: collapse; page-break-inside: avoid; }
  td, th {
    border: 0.5px solid #d1d5db;
    padding: 2px 4px;
    vertical-align: middle;
    font-size: 6pt;
  }
  th {
    background: #334155;
    color: #fff;
    font-weight: 700;
    font-size: 5.5pt;
    text-transform: uppercase;
    letter-spacing: 0.2px;
    text-align: left;
  }
  td { background: #fff; }

  .label-cell {
    background: #f1f5f9;
    font-weight: 600;
    color: #1e293b;
    width: 32%;
    font-size: 5.5pt;
  }
  .value-cell {
    background: #fff;
    color: #111827;
    font-size: 6pt;
  }

  /* ── Section header bars ── */
  .shdr {
    background: linear-gradient(90deg, #334155 0%, #475569 100%);
    color: #fff;
    font-weight: 700;
    font-size: 6.5pt;
    text-align: center;
    text-transform: uppercase;
    padding: 3px 6px;
    letter-spacing: 0.5px;
  }

  /* ── Appliance table (CP12) ── */
  .at { table-layout: fixed; }
  .at th, .at td { font-size: 5pt; text-align: center; padding: 1px 2px; word-wrap: break-word; overflow-wrap: break-word; }
  .at th { font-size: 4.5pt; line-height: 1.1; background: #334155; }
  .at .grp { background: #1e293b; color: #fff; font-size: 5pt; font-weight: 700; }
  .at td { font-size: 5.5pt; }
  .at tbody td { height: 15px; }
  .at .rn { background: #e2e8f0 !important; font-weight: 700; color: #334155; width: 14px; }
  .at tr.empty td { height: 15px; }

  /* ── Checklist table ── */
  .cl td, .cl th { font-size: 6pt; text-align: center; }
  .cl .lbl { text-align: left; font-weight: 400; color: #374151; }
  .cl .cnum { width: 16px; text-align: center; background: #e2e8f0; font-weight: 700; color: #334155; font-size: 5.5pt; }
  .cl .yna { width: 26px; }

  /* ── Faults table ── */
  .flt th { font-size: 5.5pt; font-weight: 600; background: #f1f5f9; color: #1e293b; vertical-align: top; width: 18%; }
  .flt td { font-size: 6pt; background: #fff; min-height: 12px; vertical-align: top; }
  .flt tr.tall-row th, .flt tr.tall-row td { height: 22px; }

  /* ── Signature footer ── */
  .sig-img { height: 38px; max-width: 100%; display: block; margin: 0 auto; }
  .sig-hdr { background: #f1f5f9; color: #1e293b; font-size: 6pt; font-weight: 600; text-transform: uppercase; letter-spacing: 0.3px; }

  .next-due {
    background: #fefce8 !important;
    font-weight: 800;
    font-size: 9pt;
    text-align: center;
    color: #92400e;
    vertical-align: middle;
  }
  .next-due-label {
    font-size: 5pt;
    font-weight: 700;
    text-transform: uppercase;
    color: #78350f;
    display: block;
    margin-bottom: 2px;
  }
  .date-box-label {
    font-size: 5pt;
    font-weight: 700;
    text-transform: uppercase;
    color: #78350f;
    display: block;
    margin-bottom: 2px;
  }
  .certbox {
    background: #f1f5f9 !important;
    font-weight: 800;
    font-size: 8pt;
    text-align: center;
    color: #334155;
    vertical-align: middle;
  }
  .certbox-label {
    font-size: 5pt;
    font-weight: 700;
    text-transform: uppercase;
    color: #1e293b;
    display: block;
    margin-bottom: 2px;
  }

  /* ── Warning footer ── */
  .warn {
    border: 1px solid #fca5a5;
    background: #fff7f7;
    text-align: center;
    font-size: 5.5pt;
    font-weight: 600;
    color: #991b1b;
    padding: 3px 8px;
    line-height: 1.4;
    margin-top: -0.5px;
  }

  /* ── Utilities ── */
  .mt { margin-top: -1px; }
  `;
}
