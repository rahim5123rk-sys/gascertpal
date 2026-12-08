import { supabase } from '../../lib/supabase';
import { documentLabel, formatMoney, siteAddressLine } from './documents';

/**
 * Email a document to a customer from the web.
 *
 * The send-email function takes `to`, `subject` and `html`, with `pdfBase64`
 * optional — so the portal can send without an attachment, which is what makes
 * this possible at all. There is no PDF to attach: the browser's print dialog
 * produces one for the engineer, not for the server.
 *
 * So the email carries the document's details in its body rather than as a
 * file. For an invoice that is arguably what the customer needs anyway — the
 * amount, the reference and what it is for, readable without opening an
 * attachment on a phone. The engineer can still send the PDF itself from the
 * app when a customer wants one.
 *
 * ⚠ The template below mirrors buildBrandedEmail in
 *   trade-flow-app/src/services/email.ts. It is a copy for the same reason the
 *   totals are: separate repositories. Keep the two recognisably alike.
 */

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function row(label, value) {
  if (!value) return '';
  return `
    <tr>
      <td style="padding:6px 0;color:#64748B;font-size:13px;">${esc(label)}</td>
      <td style="padding:6px 0;color:#0F172A;font-size:13px;font-weight:600;text-align:right;">${esc(value)}</td>
    </tr>`;
}

export function buildDocumentEmailHtml({ doc, company, logoUrl, total, message }) {
  const label = documentLabel(doc);
  const isInvoice = doc?.type === 'invoice';
  const property = siteAddressLine(doc);

  const header = logoUrl
    ? `<img src="${esc(logoUrl)}" alt="${esc(company?.name ?? '')}" style="max-height:52px;max-width:200px;object-fit:contain;" />`
    : `<div style="font-size:20px;font-weight:800;color:#0F172A;">${esc(company?.name ?? 'GasPilot')}</div>`;

  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#F6F8FB;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:24px;">
    <div style="background:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;padding:24px;">
      <div style="margin-bottom:18px;">${header}</div>

      <h1 style="margin:0 0 6px;font-size:19px;color:#0F172A;">${esc(label)}${doc?.reference ? ` ${esc(doc.reference)}` : ''}</h1>
      <p style="margin:0 0 18px;font-size:14px;color:#475569;line-height:1.6;">
        ${message ? esc(message) : `Please find the details of your ${esc(label.toLowerCase())} below.`}
      </p>

      <table style="width:100%;border-collapse:collapse;border-top:1px solid #E2E8F0;">
        ${row('Reference', doc?.reference)}
        ${row('Property', property)}
        ${row(isInvoice ? 'Invoice date' : 'Date', doc?.issue_date || doc?.date)}
        ${row(isInvoice ? 'Due date' : 'Valid until', doc?.expiry_date)}
        ${total != null ? `
          <tr>
            <td style="padding:12px 0 0;border-top:1px solid #E2E8F0;color:#0F172A;font-size:15px;font-weight:700;">
              ${isInvoice ? 'Amount due' : 'Total'}
            </td>
            <td style="padding:12px 0 0;border-top:1px solid #E2E8F0;color:#0F172A;font-size:18px;font-weight:800;text-align:right;">
              ${esc(formatMoney(total))}
            </td>
          </tr>` : ''}
      </table>

      ${doc?.notes ? `
        <div style="margin-top:18px;padding-top:14px;border-top:1px solid #E2E8F0;">
          <div style="font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#64748B;">Notes</div>
          <div style="margin-top:4px;font-size:13px;color:#334155;white-space:pre-wrap;">${esc(doc.notes)}</div>
        </div>` : ''}

      <div style="margin-top:22px;padding-top:14px;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B;line-height:1.6;">
        ${company?.name ? `<div style="color:#0F172A;font-weight:600;">${esc(company.name)}</div>` : ''}
        ${company?.phone ? `<div>${esc(company.phone)}</div>` : ''}
        ${company?.email ? `<div>${esc(company.email)}</div>` : ''}
      </div>
    </div>

    <p style="text-align:center;margin:14px 0 0;font-size:11px;color:#94A3B8;">
      Sent with GasPilot
    </p>
  </div>
</body></html>`;
}

/**
 * Send it. Returns nothing on success and throws with a readable message
 * otherwise, so callers can surface the reason rather than "failed".
 */
export async function sendDocumentEmail({ to, subject, html, documentId, fromName, bcc }) {
  const recipients = (Array.isArray(to) ? to : [to])
    .map(address => String(address ?? '').trim())
    .filter(address => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address));

  if (recipients.length === 0) throw new Error('No valid email address to send to.');
  if (!subject?.trim()) throw new Error('The email needs a subject.');

  const { data, error } = await supabase.functions.invoke('send-email', {
    body: {
      to: recipients,
      subject: subject.trim(),
      html,
      documentId,
      fromName,
      bcc,
    },
  });

  if (error) throw new Error(error.message ?? 'Could not send the email.');
  if (data?.error) throw new Error(data.error);
  return data;
}
