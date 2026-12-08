/**
 * Maps a stored gas form payload to the template that renders it.
 *
 * The app does this with registerFormPdf side effects at module load, which is
 * fine there — every generator is imported for its own sake. Here the mapping
 * is explicit, because a side-effect registry that silently has no entry for a
 * kind would render a blank certificate rather than say so.
 */

import { buildHtml as cp12 } from './cp12Html.ts';
import { buildHtml as serviceRecord } from './serviceRecordHtml.ts';
import { buildHtml as commissioning } from './commissioningHtml.ts';
import { buildHtml as decommissioning } from './decommissioningHtml.ts';
import { buildHtml as warningNotice } from './warningNoticeHtml.ts';
import { buildHtml as breakdownReport } from './breakdownReportHtml.ts';
import { buildHtml as installationCert } from './installationCertHtml.ts';

const BUILDERS = {
  cp12,
  service_record: serviceRecord,
  commissioning,
  decommissioning,
  warning_notice: warningNotice,
  breakdown_report: breakdownReport,
  installation_cert: installationCert,
};

export function hasGasTemplate(kind) {
  return Object.prototype.hasOwnProperty.call(BUILDERS, kind);
}

/**
 * Render a stored payload.
 *
 * Signature follows the app's registry exactly:
 *   buildHtml(pdfData, company, engineer, gasSafeLogo, companyLogo)
 *
 * gasSafeLogo is the Gas Safe roundel, which the app loads from a bundled
 * asset through expo-asset. There is no equivalent here, so it is passed
 * empty — the templates treat it as optional and omit the image. That is the
 * one visible difference from the app's output, and the only one.
 *
 * Returns null rather than throwing when a kind has no template or the data is
 * malformed: the viewer falls back to its readable field view, which is far
 * better than an error page in front of a gas record.
 */
export function buildGasFormHtml({ kind, pdfData, company, engineer, companyLogo }) {
  const build = BUILDERS[kind];
  if (!build || !pdfData) return null;
  try {
    return build(pdfData, company, engineer, '', companyLogo || '');
  } catch (error) {
    console.error('[gasRegistry] template failed for', kind, error);
    return null;
  }
}
