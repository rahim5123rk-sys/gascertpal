import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { computeDocumentTotals, documentLabel, formatMoney, isGasForm } from '../lib/documents';
import { buildDocumentHtml } from '../appTemplate/invoiceHtml.ts';
import EmailDocumentModal from '../EmailDocumentModal';
import CustomerPicker from '../CustomerPicker';
import NewCustomerModal from '../NewCustomerModal';
import { resolveLogoUrl } from '../lib/companyLogo';

/**
 * Raise an invoice or a quote, built for a keyboard.
 *
 * This is the one place the web should be plainly better than the phone. On a
 * phone every line item is a sequence of taps and a numeric keypad; here you
 * type a description, Tab to quantity, Tab to price, press Enter, and you are
 * on the next line without touching the mouse. That is the whole point.
 *
 * The payload matches the app's exactly, including subtotal and total, so a
 * document raised here is indistinguishable from one raised on the phone — the
 * app can open and edit it, and the PDF comes out the same.
 */

const BLANK_LINE = { description: '', quantity: 1, unitPrice: 0, vatPercent: 0 };

export default function CreateDocument() {
  const { kind, id: editId } = useParams();
  const isEditing = !!editId;
  // When editing, the kind comes from the row rather than the URL.
  const [loadedType, setLoadedType] = useState(null);
  const isQuote = (loadedType ?? kind) === 'quote';
  const { profile } = useOutletContext() ?? {};
  const navigate = useNavigate();

  const [customers, setCustomers] = useState([]);
  const [customerId, setCustomerId] = useState('');
  const [reference, setReference] = useState('');
  const [issueDate, setIssueDate] = useState(() => formatHumanDate(new Date()));
  const [dueDate, setDueDate] = useState('');
  const [items, setItems] = useState([{ ...BLANK_LINE }]);
  const [discountPercent, setDiscountPercent] = useState('0');
  const [notes, setNotes] = useState('');
  // Bank details, defaulted from the company's saved invoiceNotes exactly as
  // the app does, and editable per document.
  const [paymentInfo, setPaymentInfo] = useState('');
  const [companySettings, setCompanySettings] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);
  const [loadingDoc, setLoadingDoc] = useState(isEditing);
  const [originalStatus, setOriginalStatus] = useState(null);
  // The company's own details and logo: the preview and the email both render
  // the document as the customer will receive it, which means branded.
  const [company, setCompany] = useState(null);
  const [logoUrl, setLogoUrl] = useState(null);
  const [previewing, setPreviewing] = useState(false);
  const [emailAfterSave, setEmailAfterSave] = useState(false);
  const [addingCustomer, setAddingCustomer] = useState(false);
  // Carried through an edit untouched. The web form cannot set either, so
  // writing its own value would destroy whatever the app put there.
  const [existingJobId, setExistingJobId] = useState(null);
  const [existingJobAddress, setExistingJobAddress] = useState(undefined);
  // The app loads this from the row and writes it back. Hardcoding false here
  // silently switched Xero sync off for any invoice edited on the web.
  const [syncToXero, setSyncToXero] = useState(false);
  // A gas form must never be loaded into this screen; see the guard below.
  const [wrongKind, setWrongKind] = useState(null);

  const descRefs = useRef([]);

  useEffect(() => {
    if (!editId) return;
    let cancelled = false;
    (async () => {
      setLoadingDoc(true);
      try {
        const { data, error: qErr } = await supabase
          .from('documents')
          .select('id, type, reference, status, issue_date, date, expiry_date, items, discount_percent, notes, payment_info, customer_id, job_id, job_address, sync_to_xero')
          .eq('id', editId)
          .maybeSingle();
        if (qErr) throw qErr;
        if (!data) throw new Error('That document could not be found.');
        if (cancelled) return;

        // A certificate keeps its whole locked payload in payment_info, and
        // this screen would load that into the payment-instructions box and
        // write it back mangled with type overwritten to "invoice" —
        // destroying the certificate. The Edit buttons never offer it, but the
        // route is reachable by a typed or stale URL, so refuse here.
        if (isGasForm(data)) {
          setWrongKind(data);
          setLoadingDoc(false);
          return;
        }

        setLoadedType(data.type);
        setSyncToXero(!!data.sync_to_xero);
        setExistingJobId(data.job_id ?? null);
        setExistingJobAddress(data.job_address ?? null);
        setReference(data.reference ?? '');
        setOriginalStatus(data.status ?? null);
        setIssueDate(data.issue_date || data.date || formatHumanDate(new Date()));
        setDueDate(data.expiry_date || '');
        setItems(Array.isArray(data.items) && data.items.length
          ? data.items.map(i => ({
            description: i.description ?? '',
            quantity: i.quantity ?? 1,
            unitPrice: i.unitPrice ?? 0,
            vatPercent: i.vatPercent ?? 0,
          }))
          : [{ ...BLANK_LINE }]);
        setDiscountPercent(String(data.discount_percent ?? 0));
        setNotes(data.notes ?? '');
        // payment_info holds the instructions text for billing documents.
        setPaymentInfo(data.payment_info ?? '');
        setCustomerId(data.customer_id ?? '');
      } catch (e) {
        if (!cancelled) setError(e?.message ?? 'Could not load the document');
      } finally {
        if (!cancelled) setLoadingDoc(false);
      }
    })();
    return () => { cancelled = true; };
  }, [editId]);

  // A preview reference without reserving it. The real one is reserved at save
  // time, exactly as the app does — reserving on page load would burn a number
  // every time someone opened the form and wandered off.
  useEffect(() => {
    // An existing document keeps its own reference.
    if (!profile?.company_id || isEditing) return;
    let cancelled = false;
    (async () => {
      const rpc = isQuote ? 'get_next_quote_reference' : 'get_next_invoice_reference';
      const { data } = await supabase.rpc(rpc, { reserve: false, p_company_id: profile.company_id });
      if (!cancelled && typeof data === 'string') setReference(data);
    })();
    return () => { cancelled = true; };
  }, [profile?.company_id, isQuote, isEditing]);

  useEffect(() => {
    if (!profile?.company_id) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from('customers')
        .select('id, name, company_name, email, phone, address_line_1, address_line_2, city, region, postal_code, address')
        .eq('company_id', profile.company_id)
        .order('name', { ascending: true })
        .limit(2000);
      if (!cancelled) setCustomers(data ?? []);
    })();
    return () => { cancelled = true; };
  }, [profile?.company_id]);

  useEffect(() => {
    if (!profile?.company_id) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from('companies')
        .select('name, email, phone, address, logo_url, settings')
        .eq('id', profile.company_id)
        .maybeSingle();
      if (cancelled) return;
      const settings = data?.settings ?? {};
      setCompanySettings(settings);
      setCompany(data ?? null);
      // Only as a default for a new document — never over what is stored.
      if (settings.invoiceNotes && !isEditing) setPaymentInfo(settings.invoiceNotes);
      const url = await resolveLogoUrl(data?.logo_url);
      if (!cancelled) setLogoUrl(url);
    })();
    return () => { cancelled = true; };
  }, [profile?.company_id]);

  const customer = useMemo(
    () => customers.find(c => c.id === customerId) ?? null,
    [customers, customerId],
  );

  const totals = useMemo(
    () => computeDocumentTotals({ items, discountPercent }),
    [items, discountPercent],
  );

  /** The document as it stands, in the app's own template. */
  const previewHtml = useMemo(() => {
    const numeric = items
      .filter(i => String(i.description).trim())
      .map(i => ({
        description: String(i.description),
        quantity: toNumber(i.quantity),
        unitPrice: toNumber(i.unitPrice),
        vatPercent: toNumber(i.vatPercent),
      }));
    const settings = companySettings ?? {};
    const userDetails = settings.userDetailsById?.[profile?.id] ?? {};
    try {
      return buildDocumentHtml(
        {
          type: isQuote ? 'quote' : 'invoice',
          number: parseInt(String(reference).replace(/\D/g, ''), 10) || 1,
          reference,
          date: issueDate,
          expiryDate: dueDate || issueDate,
          status: isQuote ? 'Sent' : 'Unpaid',
          customerName: customer?.name ?? '',
          customerCompany: customer?.company_name ?? undefined,
          customerAddress1: customer?.address_line_1 ?? '',
          customerAddress2: customer?.address_line_2 ?? undefined,
          customerCity: customer?.city ?? '',
          customerPostcode: customer?.postal_code ?? '',
          customerEmail: customer?.email ?? undefined,
          customerPhone: customer?.phone ?? undefined,
          jobAddress1: customer?.address_line_1 ?? '',
          jobAddress2: customer?.address_line_2 ?? undefined,
          jobCity: customer?.city ?? '',
          jobPostcode: customer?.postal_code ?? '',
          items: numeric,
          discountPercent: toNumber(discountPercent),
          partialPayment: 0,
          notes: notes || undefined,
          paymentInfo: paymentInfo || undefined,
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
      console.error('[CreateDocument] preview failed', e);
      return '';
    }
  }, [items, discountPercent, notes, paymentInfo, customer, company, companySettings,
      logoUrl, reference, issueDate, dueDate, isQuote, profile?.id]);

  const updateItem = useCallback((index, field, value) => {
    setItems(list => list.map((item, i) => {
      if (i !== index) return item;
      if (field === 'description') return { ...item, description: value };
      // Kept as the raw string while typing: coercing on every keystroke makes
      // "10." impossible to type, and clearing a field jump to 0.
      return { ...item, [field]: value };
    }));
  }, []);

  const addLine = useCallback((focusIt = true) => {
    setItems(list => [...list, { ...BLANK_LINE }]);
    if (focusIt) {
      // After the row exists. requestAnimationFrame rather than a timeout so
      // it lands on the next paint rather than an arbitrary delay.
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const next = descRefs.current[descRefs.current.length - 1];
          next?.focus();
        });
      });
    }
  }, []);

  const removeLine = useCallback((index) => {
    setItems(list => (list.length === 1 ? [{ ...BLANK_LINE }] : list.filter((_, i) => i !== index)));
  }, []);

  /** Enter anywhere on the last line adds another; Enter elsewhere moves down. */
  function handleLineKeyDown(event, index) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (index === items.length - 1) addLine();
    else descRefs.current[index + 1]?.focus();
  }

  const canSave = !!customerId
    && items.some(i => String(i.description).trim())
    && !saving;

  async function save(status, thenEmail = false) {
    if (!profile?.company_id) return;
    setSaving(true);
    setError(null);
    try {
      // Reserve the real reference now, for a new document only. If it fails,
      // fall back to the preview rather than losing the document — a duplicate
      // number is recoverable, a lost invoice is not.
      let finalRef = reference;
      if (!isEditing) {
        try {
          const rpc = isQuote ? 'get_next_quote_reference' : 'get_next_invoice_reference';
          const { data } = await supabase.rpc(rpc, { reserve: true, p_company_id: profile.company_id });
          if (typeof data === 'string') finalRef = data;
        } catch { /* keep the preview */ }
      }

      const snapshot = buildSnapshot(customer);
      const numeric = items
        .filter(i => String(i.description).trim())
        .map(i => ({
          description: String(i.description),
          quantity: toNumber(i.quantity),
          unitPrice: toNumber(i.unitPrice),
          vatPercent: toNumber(i.vatPercent),
        }));

      const computed = computeDocumentTotals({ items: numeric, discountPercent });

      const payload = {
        company_id: profile.company_id,
        user_id: profile.id,
        type: isQuote ? 'quote' : 'invoice',
        number: parseInt(String(finalRef).replace(/\D/g, ''), 10) || 1,
        reference: finalRef,
        expiry_date: dueDate || null,
        issue_date: issueDate || null,
        // An existing document keeps the status it had unless this save is
        // explicitly setting one — marking an invoice Unpaid again because
        // someone fixed a typo would undo a payment record.
        status: isEditing ? (status ?? originalStatus) : status,
        customer_id: customerId || null,
        customer_snapshot: snapshot,
        // An invoice raised from a job or a certificate carries that link.
        // Hardcoding null here silently detached it the first time anyone
        // fixed a typo on the web.
        job_id: isEditing ? existingJobId : null,
        // Likewise the property. The web form has no site-address fields, so
        // on a new document it mirrors the billing address and says so with
        // the flag — the shape buildJobAddressPayload produces when "same as
        // billing" is ticked. On an edit it must keep what is already there,
        // or a web edit would overwrite a real property address with the
        // landlord's.
        job_address: isEditing && existingJobAddress !== undefined
          ? existingJobAddress
          : {
            same_as_billing: true,
            address_line_1: customer?.address_line_1 ?? null,
            address_line_2: customer?.address_line_2 ?? null,
            city: customer?.city ?? null,
            postcode: customer?.postal_code ?? null,
          },
        items: numeric,
        subtotal: computed.subtotal,
        discount_percent: toNumber(discountPercent),
        // The VAT-inclusive grand total, matching what the PDF shows.
        total: computed.grandTotal,
        notes: notes || null,
        payment_info: paymentInfo || null,
        // Preserved rather than reset: an invoice set to sync in the app
        // must keep syncing after a web edit.
        sync_to_xero: isEditing ? syncToXero : false,
      };

      const write = isEditing
        ? supabase.from('documents').update(payload).eq('id', editId).select('id, reference').single()
        : supabase.from('documents').insert(payload).select('id, reference').single();

      const { data, error: insErr } = await write;
      if (insErr) throw insErr;

      setSaved(data);
      if (thenEmail) setEmailAfterSave(true);
    } catch (e) {
      setError(/fetch|network/i.test(e?.message ?? '')
        ? "Couldn't reach the server, so nothing was saved. Check your connection and try again."
        : e?.message ?? 'Could not save');
    } finally {
      setSaving(false);
    }
  }

  const emailModal = emailAfterSave && saved ? (
    <EmailDocumentModal
      doc={{
        id: saved.id,
        type: isQuote ? 'quote' : 'invoice',
        reference: saved.reference,
        issue_date: issueDate,
        expiry_date: dueDate || null,
        notes,
        customer_snapshot: buildSnapshot(customer),
        job_address: null,
      }}
      company={company}
      logoUrl={logoUrl}
      total={totals.grandTotal}
      onClose={() => setEmailAfterSave(false)}
    />
  ) : null;

  if (wrongKind) {
    return (
      <div className="p-6 max-w-[640px] mx-auto">
        <div className="gp-card p-6">
          <h1 className="gp-h1">{documentLabel(wrongKind)} can’t be edited here</h1>
          <p className="text-sm gp-muted mt-2">
            Certificates are filled in on the app, where the form and the
            signature live. Nothing has been changed.
          </p>
          <div className="flex flex-wrap gap-2 mt-5">
            <button
              className="gp-btn gp-btn-primary"
              onClick={() => navigate(`/app/documents/${wrongKind.id}`)}
            >
              View it instead
            </button>
            <button className="gp-btn gp-btn-ghost" onClick={() => navigate('/app/documents')}>
              Back to certificates
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (saved) {
    return (
      <div className="p-6 max-w-[700px] mx-auto">
        {emailModal}
        <div className="gp-card p-6">
          <h1 className="gp-h1">{isQuote ? 'Quote' : 'Invoice'} {saved.reference} saved</h1>
          <p className="text-sm gp-title mt-2" role="status">
            {isQuote ? 'Quote' : 'Invoice'} {saved.reference} — {formatMoney(totals.grandTotal)}.
          </p>
          <div className="flex flex-wrap gap-2 mt-5">
            <button
              className="gp-btn gp-btn-primary"
              onClick={() => navigate(`/app/documents/${saved.id}`)}
            >
              Open it
            </button>
            <button className="gp-btn gp-btn-ghost" onClick={() => setEmailAfterSave(true)}>
              Send to customer
            </button>
            <button className="gp-btn gp-btn-ghost" onClick={() => navigate('/app/invoices')}>
              Back to the list
            </button>
            <button
              className="gp-btn gp-btn-ghost"
              onClick={() => {
                setSaved(null);
                setItems([{ ...BLANK_LINE }]);
                setCustomerId('');
                setNotes('');
                setDiscountPercent('0');
              }}
            >
              Raise another
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-[1200px] mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="gp-h1">
            {isEditing ? `Edit ${reference || (isQuote ? 'quote' : 'invoice')}` : `New ${isQuote ? 'quote' : 'invoice'}`}
          </h1>
          <p className="text-sm gp-muted mt-0.5">
            {isEditing
              ? (loadingDoc ? 'Loading…' : originalStatus ?? '')
              : (reference ? `Will be ${reference}` : 'Reserving a reference…')}
          </p>
        </div>
        <button className="gp-btn gp-btn-ghost" onClick={() => navigate('/app/invoices')}>
          Cancel
        </button>
      </div>

      {error && (
        <div className="gp-card p-3 mb-4 text-sm" style={{ color: 'var(--gp-danger)' }}>{error}</div>
      )}

      {previewing && (
        <PreviewModal html={previewHtml} onClose={() => setPreviewing(false)} />
      )}

      {addingCustomer && (
        <NewCustomerModal
          companyId={profile?.company_id}
          onClose={() => setAddingCustomer(false)}
          onCreated={created => {
            // Added to the list and selected, so the document carries on from
            // where it was rather than making you find the new name yourself.
            setCustomers(list => [...list, created].sort(
              (a, b) => String(a.name ?? '').localeCompare(String(b.name ?? '')),
            ));
            setCustomerId(created.id);
            setAddingCustomer(false);
          }}
        />
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_320px] items-start">
        <div className="space-y-4">
          <div className="gp-card p-5">
            <CustomerPicker
              customers={customers}
              value={customerId}
              onChange={setCustomerId}
              onAddNew={() => setAddingCustomer(true)}
            />

            <div className="grid gap-3 sm:grid-cols-2 mt-4">
              <div>
                <label htmlFor="doc-issue" className="gp-label block mb-1.5">Issue date</label>
                <input
                  id="doc-issue"
                  className="gp-input"
                  value={issueDate}
                  onChange={e => setIssueDate(e.target.value)}
                  placeholder="1 August 2026"
                />
              </div>
              <div>
                <label htmlFor="doc-due" className="gp-label block mb-1.5">
                  {isQuote ? 'Valid until' : 'Due date'}
                </label>
                <input
                  id="doc-due"
                  className="gp-input"
                  value={dueDate}
                  onChange={e => setDueDate(e.target.value)}
                  placeholder="Optional"
                />
              </div>
            </div>
          </div>

          <div className="gp-card overflow-hidden">
            <div className="flex items-center justify-between" style={{ padding: '14px 14px 8px' }}>
              <h2 className="gp-title" style={{ fontWeight: 600 }}>Line items</h2>
              <span className="text-xs gp-muted">
                Tab between fields · Enter for a new line
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="gp-table">
                <thead>
                  <tr>
                    <th style={{ width: '46%' }}>Description</th>
                    <th style={{ width: 90, textAlign: 'right' }}>Qty</th>
                    <th style={{ width: 120, textAlign: 'right' }}>Unit price</th>
                    <th style={{ width: 90, textAlign: 'right' }}>VAT %</th>
                    <th style={{ width: 110, textAlign: 'right' }}>Line total</th>
                    <th style={{ width: 40 }} aria-label="Remove" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, index) => {
                    const lineTotal = toNumber(item.quantity) * toNumber(item.unitPrice);
                    return (
                      <tr key={index}>
                        <td>
                          <input
                            ref={el => { descRefs.current[index] = el; }}
                            className="gp-input"
                            name={`line-${index + 1}-description`}
                            style={{ borderColor: 'transparent', padding: '6px 8px' }}
                            value={item.description}
                            onChange={e => updateItem(index, 'description', e.target.value)}
                            onKeyDown={e => handleLineKeyDown(e, index)}
                            placeholder={index === 0 ? 'Boiler service, parts, labour…' : ''}
                            aria-label={`Line ${index + 1} description`}
                          />
                        </td>
                        <td>
                          <NumberCell
                            value={item.quantity}
                            onChange={v => updateItem(index, 'quantity', v)}
                            onKeyDown={e => handleLineKeyDown(e, index)}
                            label={`Line ${index + 1} quantity`}
                            name={`line-${index + 1}-quantity`}
                          />
                        </td>
                        <td>
                          <NumberCell
                            value={item.unitPrice}
                            onChange={v => updateItem(index, 'unitPrice', v)}
                            onKeyDown={e => handleLineKeyDown(e, index)}
                            label={`Line ${index + 1} unit price`}
                            name={`line-${index + 1}-unit-price`}
                          />
                        </td>
                        <td>
                          <NumberCell
                            value={item.vatPercent}
                            onChange={v => updateItem(index, 'vatPercent', v)}
                            onKeyDown={e => handleLineKeyDown(e, index)}
                            label={`Line ${index + 1} VAT percent`}
                            name={`line-${index + 1}-vat-percent`}
                          />
                        </td>
                        <td className="gp-num" style={{ textAlign: 'right' }}>
                          {formatMoney(Math.round(lineTotal * 100) / 100)}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            onClick={() => removeLine(index)}
                            className="gp-muted"
                            style={{ cursor: 'pointer', fontSize: 16, lineHeight: 1 }}
                            aria-label={`Remove line ${index + 1}`}
                            title="Remove line"
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div style={{ padding: 12 }}>
              <button className="gp-btn gp-btn-ghost" onClick={() => addLine()}>
                Add line
              </button>
            </div>
          </div>

          <div className="gp-card p-5">
            <label htmlFor="doc-notes" className="gp-label block mb-1.5">Notes</label>
            <textarea
              id="doc-notes"
              className="gp-input"
              rows={3}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Anything the customer should see on the document"
            />
          </div>

          <div className="gp-card p-5">
            <label htmlFor="doc-payment" className="gp-label block mb-1.5">
              {isQuote ? 'Scope & exclusions' : 'Payment instructions'}
            </label>
            <textarea
              id="doc-payment"
              className="gp-input"
              rows={4}
              value={paymentInfo}
              onChange={e => setPaymentInfo(e.target.value)}
              placeholder={isQuote
                ? 'What is and is not included'
                : 'Account name, sort code, account number…'}
            />
          </div>
        </div>

        <div className="gp-card p-5 lg:sticky lg:top-6">
          <h2 className="gp-title" style={{ fontWeight: 600 }}>Totals</h2>

          <div className="mt-3">
            <label htmlFor="doc-discount" className="gp-label block mb-1.5">Discount %</label>
            <input
              id="doc-discount"
              className="gp-input"
              value={discountPercent}
              onChange={e => setDiscountPercent(e.target.value)}
            />
          </div>

          <dl className="mt-4 space-y-2 text-sm">
            <Row label="Subtotal" value={formatMoney(totals.subtotal)} />
            {totals.discountAmount > 0 && (
              <Row label="Discount" value={`−${formatMoney(totals.discountAmount)}`} />
            )}
            {totals.vat > 0 && <Row label="VAT" value={formatMoney(totals.vat)} />}
            <div style={{ borderTop: '1px solid var(--gp-divider)', paddingTop: 10 }}>
              <Row
                label={isQuote ? 'Total estimate' : 'Amount due'}
                value={formatMoney(totals.grandTotal)}
                strong
              />
            </div>
          </dl>

          <div className="mt-5 space-y-2">
            <button
              className="gp-btn gp-btn-primary w-full"
              disabled={!canSave}
              onClick={() => save(isQuote ? 'Sent' : 'Unpaid')}
            >
              {saving
                ? 'Saving…'
                : isEditing
                  ? 'Save changes'
                  : `Save ${isQuote ? 'quote' : 'invoice'}`}
            </button>
            <button
              className="gp-btn gp-btn-ghost w-full"
              disabled={!canSave}
              onClick={() => save(isQuote ? 'Sent' : 'Unpaid', true)}
            >
              Save &amp; send email
            </button>
            <div className="flex gap-2">
              <button
                className="gp-btn gp-btn-ghost"
                style={{ flex: 1 }}
                disabled={!previewHtml}
                onClick={() => setPreviewing(true)}
              >
                Preview
              </button>
              <button
                className="gp-btn gp-btn-ghost"
                style={{ flex: 1 }}
                disabled={!canSave}
                onClick={() => save(isEditing ? null : 'Draft')}
              >
                {isEditing ? 'Save only' : 'Draft'}
              </button>
            </div>
          </div>

          {!customerId && (
            <p className="text-xs gp-muted mt-3">Choose a customer to save.</p>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * A numeric cell that keeps what you typed.
 *
 * Bound to the raw string rather than a coerced number: coercing on every
 * keystroke makes "10." impossible to type and turns a cleared field into 0,
 * which then reads as a deliberate zero on the invoice.
 */
function NumberCell({ value, onChange, onKeyDown, label, name }) {
  return (
    <input
      className="gp-input gp-num"
      name={name}
      style={{ borderColor: 'transparent', padding: '6px 8px', textAlign: 'right' }}
      value={value}
      onChange={e => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      onFocus={e => e.target.select()}
      inputMode="decimal"
      aria-label={label}
    />
  );
}

/** The document, full size, with the print action on it. */
function PreviewModal({ html, onClose }) {
  const frame = useRef(null);
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col"
      style={{ background: 'rgba(15,23,42,.6)' }}
      onClick={onClose}
    >
      <div
        className="gp-card m-4 flex-1 flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between p-3"
          style={{ borderBottom: '1px solid var(--gp-divider)' }}
        >
          <span className="gp-title" style={{ fontWeight: 600 }}>Preview</span>
          <div className="flex items-center gap-2">
            <button
              className="gp-btn gp-btn-ghost"
              onClick={() => {
                const win = frame.current?.contentWindow;
                if (win) { win.focus(); win.print(); }
              }}
            >
              Print / Save as PDF
            </button>
            <button className="gp-btn gp-btn-primary" onClick={onClose}>Close</button>
          </div>
        </div>
        <iframe
          ref={frame}
          title="Preview"
          srcDoc={html}
          style={{ flex: 1, width: '100%', border: 0, background: '#fff' }}
        />
      </div>
    </div>
  );
}

function Row({ label, value, strong }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className={strong ? 'gp-title' : 'gp-muted'} style={{ fontWeight: strong ? 700 : 400 }}>
        {label}
      </dt>
      <dd
        className="gp-num gp-title"
        style={{ fontWeight: strong ? 700 : 600, fontSize: strong ? 18 : 14 }}
      >
        {value}
      </dd>
    </div>
  );
}

function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const parsed = parseFloat(String(value ?? '').trim());
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatHumanDate(date) {
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** The customer_snapshot shape the app writes, so the app can edit this later. */
function buildSnapshot(customer) {
  if (!customer) return null;
  const combined = [
    customer.address_line_1, customer.address_line_2,
    customer.city, customer.region, customer.postal_code,
  ].filter(Boolean).join(', ');

  return {
    name: (customer.name || customer.company_name || '').trim(),
    company_name: (customer.company_name || '').trim(),
    address_line_1: (customer.address_line_1 || '').trim(),
    address_line_2: (customer.address_line_2 || '').trim(),
    city: (customer.city || '').trim(),
    region: (customer.region || '').trim(),
    postal_code: (customer.postal_code || '').trim().toUpperCase(),
    phone: (customer.phone || '').trim(),
    email: (customer.email || '').trim(),
    site_contact_name: '',
    site_contact_email: '',
    // Billing mirrors, as the app writes them — these are what the app's load
    // path prefers when restoring the landlord's address.
    billing_address_line_1: (customer.address_line_1 || '').trim(),
    billing_address_line_2: (customer.address_line_2 || '').trim(),
    billing_city: (customer.city || '').trim(),
    billing_postal_code: (customer.postal_code || '').trim().toUpperCase(),
    address: combined || customer.address || 'No address provided',
  };
}
