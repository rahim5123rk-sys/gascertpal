import { useMemo, useState } from 'react';
import { documentLabel, siteAddressLine } from './lib/documents';
import { buildDocumentEmailHtml, sendDocumentEmail } from './lib/sendDocumentEmail';

/**
 * Send a document to a customer.
 *
 * The recipient is pre-filled from the customer snapshot and editable, and
 * extra addresses can be added — a landlord and a tenant often both want it.
 * The subject leads with the property rather than the reference, for the same
 * reason the app's does: "Invoice INV-0012 for 12 Road Lane" means something
 * to someone with several properties, where a bare reference does not.
 */
export default function EmailDocumentModal({ doc, company, logoUrl, total, onClose }) {
  const label = documentLabel(doc);
  const property = siteAddressLine(doc);

  const [to, setTo] = useState(() => doc?.customer_snapshot?.email ?? '');
  const [extra, setExtra] = useState('');
  const [subject, setSubject] = useState(() => {
    const ref = doc?.reference ? ` ${doc.reference}` : '';
    const isBilling = doc?.type === 'invoice' || doc?.type === 'quote';
    const head = isBilling ? `${label}${ref}` : label;
    return property ? `${head} for ${property}` : head;
  });
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(false);

  const recipients = useMemo(() => (
    [to, ...extra.split(/[,;\s]+/)]
      .map(a => a.trim())
      .filter(a => a.length > 0)
  ), [to, extra]);

  const valid = recipients.some(a => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a));

  async function send() {
    setSending(true);
    setError(null);
    try {
      const html = buildDocumentEmailHtml({ doc, company, logoUrl, total, message });
      await sendDocumentEmail({
        to: recipients,
        subject,
        html,
        documentId: doc?.id,
        fromName: company?.name,
      });
      setSent(true);
    } catch (e) {
      setError(e?.message ?? 'Could not send the email.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print"
      style={{ background: 'rgba(15,23,42,.5)' }}
      onClick={onClose}
    >
      <div className="gp-card p-5 w-full max-w-lg" onClick={e => e.stopPropagation()}>
        {sent ? (
          <>
            <h2 className="gp-h1" style={{ fontSize: 18 }}>Sent</h2>
            <p className="text-sm gp-muted mt-2">
              {label} sent to {recipients.join(', ')}. Delivery shows on the
              document in the app.
            </p>
            <div className="flex justify-end mt-5">
              <button className="gp-btn gp-btn-primary" onClick={onClose}>Close</button>
            </div>
          </>
        ) : (
          <>
            <h2 className="gp-h1" style={{ fontSize: 18 }}>Send {label.toLowerCase()}</h2>

            <div className="space-y-3 mt-4">
              <div>
                <label htmlFor="email-to" className="gp-label block mb-1.5">To</label>
                <input
                  id="email-to"
                  className="gp-input"
                  value={to}
                  onChange={e => setTo(e.target.value)}
                  placeholder="customer@example.com"
                  autoComplete="off"
                />
                {!doc?.customer_snapshot?.email && (
                  <p className="text-xs gp-muted mt-1">
                    No email on this customer's record, so type one in.
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="email-extra" className="gp-label block mb-1.5">
                  Also send to <span style={{ fontWeight: 400 }}>(optional)</span>
                </label>
                <input
                  id="email-extra"
                  className="gp-input"
                  value={extra}
                  onChange={e => setExtra(e.target.value)}
                  placeholder="tenant@example.com, agent@example.com"
                  autoComplete="off"
                />
              </div>

              <div>
                <label htmlFor="email-subject" className="gp-label block mb-1.5">Subject</label>
                <input
                  id="email-subject"
                  className="gp-input"
                  value={subject}
                  onChange={e => setSubject(e.target.value)}
                />
              </div>

              <div>
                <label htmlFor="email-message" className="gp-label block mb-1.5">
                  Message <span style={{ fontWeight: 400 }}>(optional)</span>
                </label>
                <textarea
                  id="email-message"
                  className="gp-input"
                  rows={3}
                  value={message}
                  onChange={e => setMessage(e.target.value)}
                  placeholder="Anything you want to say above the details"
                />
              </div>
            </div>

            {/* Said plainly rather than letting them wonder where the PDF is. */}
            <p className="text-xs gp-muted mt-3">
              The details go in the email itself — reference, property, dates and
              the amount. To attach the PDF, open this document in the app and
              send it from there.
            </p>

            {error && (
              <p className="text-sm mt-3" style={{ color: 'var(--gp-danger)' }}>{error}</p>
            )}

            <div className="flex items-center justify-end gap-2 mt-5">
              <button className="gp-btn gp-btn-ghost" onClick={onClose}>Cancel</button>
              <button
                className="gp-btn gp-btn-primary"
                disabled={!valid || sending}
                onClick={send}
              >
                {sending ? 'Sending…' : 'Send'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
