import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import {
  computeDocumentTotals,
  documentKind,
  documentLabel,
  formatMoney,
  isGasForm,
} from '../lib/documents';
import { resolveLogoUrl } from '../lib/companyLogo';
import EmailDocumentModal from '../EmailDocumentModal';
import { buildDocumentHtml } from '../appTemplate/invoiceHtml.ts';
import { buildGasFormHtml, hasGasTemplate } from '../appTemplate/gasRegistry';
import StatusPicker from '../StatusPicker';

/**
 * Open a saved document and read it — or print it.
 *
 * Printing is how the web produces a PDF. The browser's own print-to-PDF is
 * free, server-side rendering is not available on this plan, and a second
 * drawing implementation would be a second thing to keep in step with the
 * app's template. So the layout below is a faithful rendering of the app's
 * invoice HTML, with a print stylesheet that drops the portal chrome.
 *
 * Invoices and quotes render in full. Gas certificates render from the locked
 * payload stored on the row — readable and printable, though the definitive
 * certificate PDF still comes from the app, which has the exact typeset
 * template for each of the seven form types.
 */

const SELECT =
  'id, type, status, reference, number, created_at, updated_at, date, issue_date, expiry_date, '
  + 'customer_snapshot, job_address, items, discount_percent, total, subtotal, notes, payment_info, company_id';

export default function DocumentView() {
  const { id } = useParams();
  const { profile } = useOutletContext() ?? {};
  const navigate = useNavigate();
  const [doc, setDoc] = useState(null);
  const [company, setCompany] = useState(null);
  const [logoUrl, setLogoUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [emailing, setEmailing] = useState(false);
  const frameRef = useRef(null);
  // ~A4 until the frame reports its real content height.
  const [frameHeight, setFrameHeight] = useState(1120);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const { data, error: qErr } = await supabase
          .from('documents').select(SELECT).eq('id', id).maybeSingle();
        if (qErr) throw qErr;
        if (!data) throw new Error('That document could not be found.');
        if (cancelled) return;
        setDoc(data);

        const { data: co } = await supabase
          .from('companies')
          .select('name, email, phone, address, logo_url, settings')
          .eq('id', data.company_id)
          .maybeSingle();
        if (cancelled) return;
        setCompany(co ?? null);

        const url = await resolveLogoUrl(co?.logo_url);
        if (!cancelled) setLogoUrl(url);
      } catch (e) {
        if (!cancelled) {
          setError(/fetch|network/i.test(e?.message ?? '')
            ? "Couldn't reach the server. Check your connection and try again."
            : e?.message ?? 'Could not load the document');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  const gasForm = doc ? isGasForm(doc) : false;

  const payload = useMemo(() => {
    if (!doc?.payment_info) return null;
    try {
      const parsed = JSON.parse(doc.payment_info);
      return parsed?.pdfData ? parsed : null;
    } catch {
      return null;
    }
  }, [doc]);

  const totals = useMemo(
    () => computeDocumentTotals({ items: doc?.items, discountPercent: doc?.discount_percent }),
    [doc],
  );

  /**
   * The app's template takes a flat DocumentData, not a database row, so the
   * row is mapped into exactly that shape — same field names, same fallbacks
   * the app uses when a value is absent.
   */
  const invoiceHtml = useMemo(() => {
    if (!doc || isGasForm(doc)) return '';
    const snap = doc.customer_snapshot ?? {};
    const job = doc.job_address ?? {};
    const settings = company?.settings ?? {};
    const userDetails = settings.userDetailsById?.[profile?.id] ?? {};

    try {
      return buildDocumentHtml(
        {
          type: doc.type === 'quote' ? 'quote' : 'invoice',
          number: Number(doc.number) || 1,
          reference: doc.reference ?? undefined,
          date: doc.issue_date || doc.date || '',
          expiryDate: doc.expiry_date || doc.issue_date || doc.date || '',
          status: doc.status ?? '',
          customerName: snap.name ?? '',
          customerCompany: snap.company_name ?? undefined,
          customerAddress1: snap.address_line_1 ?? '',
          customerAddress2: snap.address_line_2 ?? undefined,
          customerCity: snap.city ?? '',
          customerPostcode: snap.postal_code ?? '',
          customerEmail: snap.email ?? undefined,
          customerPhone: snap.phone ?? undefined,
          jobAddress1: job.address_line_1 ?? snap.address_line_1 ?? '',
          jobAddress2: job.address_line_2 ?? undefined,
          jobCity: job.city ?? snap.city ?? '',
          jobPostcode: job.postcode ?? snap.postal_code ?? '',
          items: Array.isArray(doc.items) ? doc.items : [],
          discountPercent: Number(doc.discount_percent) || 0,
          partialPayment: 0,
          notes: doc.notes ?? undefined,
          // Bank details. For invoices the payment_info column holds the
          // instructions text; for gas forms the same column holds the locked
          // payload JSON, which is why this branch only runs for billing
          // documents. Without it the template falls back to "Please update
          // bank details in Settings" and the customer has nothing to pay into.
          paymentInfo: doc.payment_info ?? undefined,
        },
        {
          name: company?.name || 'Your Company',
          email: company?.email || '',
          phone: company?.phone || '',
          address: company?.address || '',
          logoUrl: logoUrl || undefined,
          signatureBase64: settings.signatureBase64 || null,
          invoiceTerms: settings.invoiceTerms || '',
          quoteTerms: settings.quoteTerms || '',
          gasSafeNumber: userDetails.gasSafeRegisterNumber || '',
          gasLicenceNumber: userDetails.gasLicenceNumber || '',
        },
      );
    } catch (e) {
      console.error('[DocumentView] template failed', e);
      return '';
    }
  }, [doc, company, logoUrl, profile?.id]);

  /**
   * The same treatment for certificates: the app's own template, built from
   * the locked payload stored on the row.
   *
   * company and engineer are assembled exactly as getCompanyAndEngineer does
   * in the app, so the templates receive what they expect.
   */
  /** A service record is the only form a certificate can be carried over from. */
  const gasKind = gasForm ? (payload?.kind ?? documentKind(doc)) : null;
  const isServiceRecord = gasKind === 'service_record';
  /** Only the two forms the web screen knows the questions for. */
  const canEditOnWeb = !gasForm || gasKind === 'cp12' || gasKind === 'service_record';

  const gasHtml = useMemo(() => {
    if (!doc || !isGasForm(doc) || !payload?.pdfData) return null;
    const kind = payload.kind ?? documentKind(doc);
    if (!hasGasTemplate(kind)) return null;

    const settings = company?.settings ?? {};
    const userDetails = settings.userDetailsById?.[profile?.id] ?? {};

    return buildGasFormHtml({
      kind,
      pdfData: payload.pdfData,
      company: {
        name: company?.name || '',
        email: company?.email || '',
        phone: company?.phone || '',
        address: company?.address || '',
        logoUrl: logoUrl || '',
        signatureBase64: settings.signatureBase64 || '',
      },
      engineer: {
        name: profile?.display_name || '',
        gasSafeNumber: userDetails.gasSafeRegisterNumber || '',
        gasLicenceNumber: userDetails.gasLicenceNumber || '',
      },
      companyLogo: logoUrl || '',
    });
  }, [doc, payload, company, logoUrl, profile]);

  /** Size the iframe to its content so the page scrolls, not the frame. */
  const fitFrame = useCallback(() => {
    const el = frameRef.current;
    const body = el?.contentDocument?.body;
    if (!body) return;
    setFrameHeight(Math.max(body.scrollHeight + 32, 400));
  }, []);

  /**
   * Print the iframe, not the page.
   *
   * Printing the page would carry the portal's chrome and its stylesheet into
   * the output. Printing the frame's own window gives exactly the document the
   * app's template produced — which is the point of rendering it this way.
   */
  const printDocument = useCallback(() => {
    const frame = frameRef.current?.contentWindow;
    if (frame) {
      frame.focus();
      frame.print();
    } else {
      window.print();
    }
  }, []);

  if (loading) return <div className="p-6"><p className="gp-muted text-sm">Loading…</p></div>;

  if (error) {
    return (
      <div className="p-6 max-w-[700px] mx-auto">
        <div className="gp-card p-5">
          <p className="text-sm" style={{ color: 'var(--gp-danger)' }}>{error}</p>
          <button className="gp-btn gp-btn-ghost mt-4" onClick={() => navigate(-1)}>Back</button>
        </div>
      </div>
    );
  }

  const settings = company?.settings ?? {};
  const userDetails = settings.userDetailsById?.[profile?.id] ?? {};
  const docDate = doc.issue_date || doc.date || fmtDate(doc.created_at);

  return (
    <div className="p-6 max-w-[1000px] mx-auto">
      {/* Chrome — hidden when printing, so the sheet holds only the document. */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <Link
            to={gasForm ? '/app/documents' : '/app/invoices'}
            className="text-sm"
            style={{ color: 'var(--gp-accent)' }}
          >
            ← Back to {gasForm ? 'certificates' : 'invoices'}
          </Link>
          <h1 className="gp-h1 mt-1">{documentLabel(doc)} {doc.reference ?? ''}</h1>
        </div>
        <div className="flex items-center gap-2">
          {/* The natural place to settle an invoice: you are looking at it. */}
          {gasForm ? (
            <span className="gp-pill">{doc.status ?? '—'}</span>
          ) : (
            <StatusPicker
              table="documents"
              id={doc.id}
              value={doc.status}
              kind={doc.type}
              onChanged={next => setDoc(current => ({...current, status: next}))}
            />
          )}
          {canEditOnWeb && (
            <button
              className="gp-btn gp-btn-ghost"
              onClick={() => navigate(gasForm ? `/app/gas/${doc.id}/edit` : `/app/edit/${doc.id}`)}
            >
              Edit
            </button>
          )}

          {/* The fifteen-services-that-should-have-been-certificates case.
              Everything measured at the property carries across; the questions
              a service record never asked arrive blank for answering. */}
          {isServiceRecord && (
            <button
              className="gp-btn gp-btn-ghost"
              onClick={() => navigate(`/app/new/cp12?from=${doc.id}`)}
            >
              Create gas certificate from this
            </button>
          )}
          <button className="gp-btn gp-btn-ghost" onClick={() => setEmailing(true)}>
            Send to customer
          </button>
          <button
            className="gp-btn gp-btn-primary"
            onClick={gasForm && !gasHtml ? () => window.print() : printDocument}
          >
            Print / Save as PDF
          </button>
        </div>
      </div>

      {gasForm && !gasHtml ? (
        /* No template for this kind, or the payload would not render. The
           readable field view is a far better outcome than an error page in
           front of a gas record. */
        <div className="gp-card print-sheet" style={{ padding: 32 }}>
          <GasFormHeader doc={doc} company={company} logoUrl={logoUrl} settings={settings} profileId={profile?.id} />
          <GasFormBody payload={payload} />
          {doc.notes && (
            <div className="mt-7">
              <p className="gp-label">Notes</p>
              <p className="text-sm gp-title mt-1" style={{ whiteSpace: 'pre-wrap' }}>{doc.notes}</p>
            </div>
          )}
        </div>
      ) : (
        /* The app's own template, rendered in an iframe.
           srcDoc rather than innerHTML because the template ships a complete
           document with its own <style> — injecting that into the portal would
           let the two stylesheets fight, and the whole point is that this looks
           exactly like the app's output and nothing else. */
        <iframe
          ref={frameRef}
          title="Document"
          srcDoc={gasForm ? gasHtml : invoiceHtml}
          style={{
            width: '100%',
            height: frameHeight,
            border: '1px solid var(--gp-divider)',
            borderRadius: 14,
            background: '#fff',
          }}
          onLoad={fitFrame}
        />
      )}


      {emailing && (
        <EmailDocumentModal
          doc={doc}
          company={company}
          logoUrl={logoUrl}
          total={gasForm ? null : totals.grandTotal}
          onClose={() => setEmailing(false)}
        />
      )}

      {/* Printing drops the portal entirely and leaves the sheet. */}
      <style>{`
        @media print {
          .no-print { display: none !important; }
          aside { display: none !important; }
          .gp-portal { background: #fff !important; }
          .print-sheet {
            border: 0 !important;
            box-shadow: none !important;
            padding: 0 !important;
            max-width: 100% !important;
          }
          @page { margin: 16mm; }
        }
      `}</style>
    </div>
  );
}

/**
 * Header for a gas certificate.
 *
 * Invoices and quotes use the app's own template verbatim; the seven gas form
 * generators are a larger port, so certificates still render here. This gives
 * them the same company block the app's PDFs lead with, so the two are at
 * least recognisably the same product.
 */
function GasFormHeader({ doc, company, logoUrl, settings, profileId }) {
  const userDetails = settings?.userDetailsById?.[profileId] ?? {};
  const docDate = doc.issue_date || doc.date || fmtDate(doc.created_at);

  return (
    <>
      <div className="flex flex-wrap justify-between gap-6">
        <div style={{ flex: 1, minWidth: 220 }}>
          {logoUrl
            ? <img src={logoUrl} alt="" style={{ maxHeight: 56, maxWidth: 200, objectFit: 'contain' }} />
            : <p className="gp-title" style={{ fontSize: 20, fontWeight: 800 }}>{company?.name ?? 'Your Company'}</p>}
          <div className="text-xs gp-muted mt-2" style={{ lineHeight: 1.6 }}>
            {company?.address && <div>{String(company.address).replace(/\n/g, ', ')}</div>}
            {company?.phone && <div>{company.phone}</div>}
            {company?.email && <div>{company.email}</div>}
            {userDetails.gasSafeRegisterNumber && (
              <div className="mt-1">
                <span className="gp-title" style={{ fontWeight: 600 }}>Gas Safe Reg: </span>
                {userDetails.gasSafeRegisterNumber}
              </div>
            )}
            {userDetails.gasLicenceNumber && (
              <div>
                <span className="gp-title" style={{ fontWeight: 600 }}>Licence No: </span>
                {userDetails.gasLicenceNumber}
              </div>
            )}
          </div>
        </div>

        <div style={{ textAlign: 'right', minWidth: 200 }}>
          <p className="gp-title" style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em' }}>
            {documentLabel(doc).toUpperCase()}
          </p>
          <dl className="text-xs mt-2" style={{ lineHeight: 1.8 }}>
            <MetaRow label="Number" value={`#${String(doc.number ?? '').padStart(4, '0')}`} />
            <MetaRow label="Issued" value={docDate} />
            {doc.expiry_date && <MetaRow label="Next due" value={doc.expiry_date} />}
            {doc.reference && <MetaRow label="Reference" value={doc.reference} />}
          </dl>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 mt-7">
        <AddressBox title="Landlord / Client" snap={doc.customer_snapshot} />
        <AddressBox title="Property" addr={doc.job_address} fallback={doc.customer_snapshot} />
      </div>
    </>
  );
}

function GasFormBody({ payload }) {
  if (!payload?.pdfData) {
    return (
      <p className="gp-muted text-sm mt-7">
        This certificate has no stored form data, so there is nothing to show
        beyond the details above. Older records can be like this.
      </p>
    );
  }

  const { appliances, ...rest } = payload.pdfData;

  return (
    <div className="mt-7 space-y-6">
      {Array.isArray(appliances) && appliances.length > 0 && (
        <div>
          <p className="gp-label">Appliances ({appliances.length})</p>
          <div className="space-y-3 mt-2">
            {appliances.map((appliance, i) => (
              <div
                key={i}
                style={{ border: '1px solid var(--gp-divider)', borderRadius: 10, padding: 12 }}
              >
                <p className="gp-title" style={{ fontWeight: 700 }}>
                  {[appliance.make, appliance.model].filter(Boolean).join(' ') || `Appliance ${i + 1}`}
                  {appliance.location ? ` — ${appliance.location}` : ''}
                </p>
                <Fields source={appliance} skip={['make', 'model', 'location']} />
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <p className="gp-label">Record</p>
        <Fields source={rest} />
      </div>
    </div>
  );
}

/**
 * Render whatever the payload holds.
 *
 * Deliberately generic: there are seven gas form types with different shapes,
 * and a hand-built layout for each would be seven things to keep in step with
 * the app. Keys are humanised and empty values dropped, so the result reads as
 * a record rather than a JSON dump.
 */
function Fields({ source, skip = [] }) {
  const entries = Object.entries(source ?? {})
    .filter(([key, value]) => {
      if (skip.includes(key)) return false;
      if (value === null || value === undefined || value === '') return false;
      // Signatures are long base64 strings; nested objects need their own pass.
      if (typeof value === 'string' && value.startsWith('data:')) return false;
      return typeof value !== 'object';
    });

  const nested = Object.entries(source ?? {})
    .filter(([, value]) => value && typeof value === 'object' && !Array.isArray(value));

  if (entries.length === 0 && nested.length === 0) {
    return <p className="text-sm gp-muted mt-1">Nothing recorded.</p>;
  }

  return (
    <>
      <dl className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2 mt-2 text-sm">
        {entries.map(([key, value]) => (
          <div key={key} className="flex justify-between gap-3">
            <dt className="gp-muted">{humanise(key)}</dt>
            <dd className="gp-title" style={{ textAlign: 'right' }}>{String(value)}</dd>
          </div>
        ))}
      </dl>
      {nested.map(([key, value]) => (
        <div key={key} className="mt-3">
          <p className="gp-label">{humanise(key)}</p>
          <Fields source={value} />
        </div>
      ))}
    </>
  );
}

function AddressBox({ title, snap, addr, fallback }) {
  const source = addr ?? snap ?? {};
  const base = fallback ?? {};
  const lines = [
    source.address_line_1 || base.address_line_1,
    source.address_line_2 || base.address_line_2,
    source.city || base.city,
    source.postcode || source.postal_code || base.postal_code,
  ].filter(Boolean);

  return (
    <div style={{ border: '1px solid var(--gp-divider)', borderRadius: 10, padding: 12 }}>
      <p className="gp-label">{title}</p>
      {snap?.name && <p className="gp-title mt-1" style={{ fontWeight: 700 }}>{snap.name}</p>}
      {snap?.company_name && <p className="text-sm gp-muted">{snap.company_name}</p>}
      {lines.length > 0
        ? <p className="text-sm gp-muted mt-0.5">{lines.join(', ')}</p>
        : <p className="text-sm gp-muted mt-0.5">No address recorded</p>}
      {snap?.phone && <p className="text-sm gp-muted">{snap.phone}</p>}
      {snap?.email && <p className="text-sm gp-muted">{snap.email}</p>}
    </div>
  );
}

function MetaRow({ label, value }) {
  return (
    <div className="flex justify-end gap-3">
      <dt className="gp-muted">{label}:</dt>
      <dd className="gp-title" style={{ fontWeight: 600 }}>{value}</dd>
    </div>
  );
}

function TotalRow({ label, value, strong }) {
  return (
    <div className="flex justify-between gap-3" style={{ padding: '3px 0' }}>
      <dt className={strong ? 'gp-title' : 'gp-muted'} style={{ fontWeight: strong ? 700 : 400 }}>
        {label}
      </dt>
      <dd className="gp-num gp-title" style={{ fontWeight: strong ? 700 : 600, fontSize: strong ? 17 : 14 }}>
        {value}
      </dd>
    </div>
  );
}

/** Descriptions can carry rich-text markup from the app's editor. */
function stripMarkup(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function humanise(key) {
  return String(key)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/^./, c => c.toUpperCase());
}

function fmtDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}
