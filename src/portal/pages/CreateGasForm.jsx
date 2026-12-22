import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { buildGasFormHtml, hasGasTemplate } from '../appTemplate/gasRegistry.js';
import { resolveLogoUrl } from '../lib/companyLogo';
import { Fields, Section, TextField } from '../gasForms/Fields.jsx';
import {
  CP12_APPLIANCE_SECTIONS, CP12_FINAL_SECTIONS, CP12_RECEIPT_FIELDS,
  SERVICE_APPLIANCE_IDENTIFICATION, SERVICE_APPLIANCE_READINGS,
  SERVICE_APPLIANCE_OUTCOME, SERVICE_FINAL_SECTIONS,
  componentChecksFor, safetyTestsFor,
} from '../gasForms/schema.js';
import {
  ALL_GAS_KINDS, FORM_KINDS, isEditableKind,
  emptyPayloadFor, emptyCp12Appliance, emptyServiceAppliance,
} from '../gasForms/defaults.js';
import {
  applyBoilerDefaults, serviceRecordToCp12, unansweredAfterConversion,
} from '../gasForms/convert.js';
import {
  joinAddress, joinStreetOnly, splitAddress, splitStreetOnly,
} from '../gasForms/address.js';
import SiteAddressPicker from '../gasForms/SiteAddressPicker.jsx';
import { plusTwelveMonths, toDateInputValue, toStoredDate } from '../gasForms/dates.js';
import { rememberSiteAddress } from '../gasForms/siteAddressesApi.js';
import {
  buildGasDocumentRow, buildGasDocumentUpdate, buildLockedPayload,
  customerSnapshotFrom, expiryDateFrom,
} from '../gasForms/save.js';

/**
 * Write a gas safety certificate or a service record on a laptop.
 *
 * The fields, their labels and their order come from schema.js, which is
 * copied from the app's own screens — a certificate written here has to be
 * indistinguishable from one written on a phone, because the same landlord
 * reads both and the same inspector may ask for either.
 *
 * Two things the app can do that a browser cannot, and which are therefore
 * absent rather than broken: scanning a serial number with the camera, and
 * reading an FGA off a TPI analyser over Bluetooth. Both are typed here.
 *
 * The case that prompted it: fifteen properties serviced, then the landlord
 * says they needed CP12s. ?from=<id> loads a finished service record and
 * carries everything measured at the property across — see convert.js for
 * what deliberately does not come with it.
 */
export default function CreateGasForm() {
  const { kind: kindParam, id: editId } = useParams();
  const [search] = useSearchParams();
  const convertFrom = search.get('from');
  const isEditing = !!editId;

  const { profile } = useOutletContext() ?? {};
  const navigate = useNavigate();

  const [kind, setKind] = useState(kindParam === 'service-record' ? 'service_record' : 'cp12');
  const config = FORM_KINDS[kind] ?? FORM_KINDS.cp12;

  const [data, setData] = useState(() => emptyPayloadFor(kind));
  const [reference, setReference] = useState('');
  const [company, setCompany] = useState(null);
  const [logoUrl, setLogoUrl] = useState('');
  const [loading, setLoading] = useState(isEditing || !!convertFrom);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [carriedOver, setCarriedOver] = useState(null);
  const [showPreview, setShowPreview] = useState(false);
  const [dirty, setDirty] = useState(false);
  /**
   * The address, in the four parts the app collects.
   *
   * The payload carries one joined string, so these are the editing surface
   * and every change writes the join straight back into it. Kept beside the
   * payload rather than inside it so the saved shape stays exactly what the
   * app writes and reads.
   */
  const [propertyParts, setPropertyParts] = useState(() => splitAddress(''));
  const [landlordParts, setLandlordParts] = useState(() => splitStreetOnly(''));
  /** Set once the engineer types a renewal date themselves; we stop moving it. */
  const [renewalOverridden, setRenewalOverridden] = useState(false);
  /** Measured off the rendered certificate rather than guessed at. */
  const [frameSize, setFrameSize] = useState({ width: 1140, height: 900 });

  const isCp12 = kind === 'cp12';

  // ── Company, logo, engineer ──
  useEffect(() => {
    if (!profile?.company_id) return;
    let cancelled = false;
    (async () => {
      const { data: row } = await supabase
        .from('companies')
        .select('id, name, email, phone, address, logo_url, settings')
        .eq('id', profile.company_id)
        .maybeSingle();
      if (cancelled || !row) return;
      setCompany(row);
      setLogoUrl(await resolveLogoUrl(row.logo_url));
    })();
    return () => { cancelled = true; };
  }, [profile?.company_id]);

  // ── A reference, reserved the same way the app reserves one ──
  useEffect(() => {
    if (!profile?.company_id || isEditing) return;
    let cancelled = false;
    (async () => {
      const { data: next } = await supabase.rpc('get_next_gas_cert_reference', {
        reserve: false, p_company_id: profile.company_id,
      });
      if (!cancelled && next) setReference(String(next));
    })();
    return () => { cancelled = true; };
  }, [profile?.company_id, isEditing]);

  /** Pull the four-part addresses back out of a payload's joined strings. */
  const setAddressPartsFrom = useCallback((loadedKind, pdfData) => {
    setPropertyParts(splitAddress(pdfData?.propertyAddress));
    setLandlordParts(loadedKind === 'cp12'
      ? splitStreetOnly(pdfData?.landlordAddress, pdfData?.landlordCity, pdfData?.landlordPostcode)
      : splitStreetOnly(pdfData?.customerAddress));
  }, []);

  /**
   * A saved property, chosen rather than retyped.
   *
   * Fills the four address boxes and the tenant in one go, which is the whole
   * reason the list exists — retyping a postcode is how a certificate ends up
   * on the wrong house.
   */

  // ── Load: an existing certificate, or a service record to convert ──
  useEffect(() => {
    const sourceId = editId || convertFrom;
    if (!sourceId) return;

    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const { data: row, error: qErr } = await supabase
          .from('documents')
          .select('id, type, reference, payment_info, customer_id, expiry_date')
          .eq('id', sourceId)
          .maybeSingle();
        if (qErr) throw qErr;
        if (!row) throw new Error('That document could not be found.');

        const payload = parsePayload(row.payment_info);
        if (!payload?.pdfData) {
          throw new Error('That document has no certificate data to read.');
        }
        if (cancelled) return;

        if (editId) {
          const loaded = payload.kind ?? 'cp12';
          // Rendering a commissioning certificate through the CP12 form would
          // show the wrong questions and save a mangled payload over a real
          // document. Refuse rather than guess.
          if (!isEditableKind(loaded)) {
            throw new Error(
              `${ALL_GAS_KINDS[loaded] ?? 'That certificate'} cannot be edited on the web yet — ` +
              'open it in the app. Only gas safety certificates and service records are editable here.',
            );
          }
          setKind(loaded);
          setData(payload.pdfData);
          setAddressPartsFrom(loaded, payload.pdfData);
          setReference(row.reference ?? '');
        } else {
          // Converting. Only a service record has anything to give a CP12.
          if (payload.kind !== 'service_record') {
            throw new Error('Only a service record can be carried over to a certificate.');
          }
          const converted = serviceRecordToCp12(payload.pdfData);
          setKind('cp12');
          setData(converted);
          setAddressPartsFrom('cp12', converted);
          setCarriedOver({
            from: row.reference ?? 'the service record',
            gaps: unansweredAfterConversion(converted),
          });
        }
      } catch (e) {
        if (!cancelled) setError(e?.message ?? 'Could not load that document.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [editId, convertFrom, setAddressPartsFrom]);

  const pickSavedProperty = useCallback((picked) => {
    setDirty(true);
    setPropertyParts({
      addressLine1: picked.addressLine1,
      addressLine2: picked.addressLine2,
      city: picked.city,
      postCode: picked.postCode,
    });
    setData(d => ({
      ...d,
      propertyAddress: joinAddress(picked),
      // A service record has no tenant section, so only a CP12 takes these.
      ...(isCp12 ? {
        tenantName: [picked.tenantTitle, picked.tenantName].filter(Boolean).join(' ').trim()
          || d.tenantName,
        tenantEmail: picked.tenantEmail || d.tenantEmail,
        tenantPhone: picked.tenantPhone || d.tenantPhone,
      } : {}),
    }));
  }, [isCp12]);

  const setPropertyPart = useCallback((key, value) => {
    setDirty(true);
    setPropertyParts(parts => {
      const next = { ...parts, [key]: value };
      setData(d => ({ ...d, propertyAddress: joinAddress(next) }));
      return next;
    });
  }, []);

  const setLandlordPart = useCallback((key, value) => {
    setDirty(true);
    setLandlordParts(parts => {
      const next = { ...parts, [key]: value };
      setData(d => (isCp12
        ? {
            ...d,
            landlordAddress: joinStreetOnly(next),
            landlordCity: next.city,
            landlordPostcode: next.postCode,
          }
        // A service record has no separate city or postcode, so the whole
        // thing goes into the one field the app writes.
        : { ...d, customerAddress: joinAddress(next) }));
      return next;
    });
  }, [isCp12]);

  // ── Editing the payload ──
  const setField = useCallback((key, value) => {
    setDirty(true);
    setData(d => ({ ...d, [key]: value }));
  }, []);

  /**
   * Moving the inspection date moves the renewal with it.
   *
   * Twelve months from the inspection is what the renewal means, so a
   * backdated certificate must not keep next year's date. Unless the engineer
   * has set the renewal themselves, in which case it is theirs and we leave
   * it alone.
   */
  const setInspectionDate = useCallback((value) => {
    setDirty(true);
    const stored = toStoredDate(value);
    setData(d => {
      const next = { ...d, [isCp12 ? 'inspectionDate' : 'serviceDate']: stored };
      if (!renewalOverridden) {
        const renewal = plusTwelveMonths(stored);
        if (renewal) next[isCp12 ? 'nextDueDate' : 'nextInspectionDate'] = renewal;
      }
      return next;
    });
  }, [isCp12, renewalOverridden]);

  const setRenewalDate = useCallback((value) => {
    setDirty(true);
    setRenewalOverridden(true);
    setField(isCp12 ? 'nextDueDate' : 'nextInspectionDate', toStoredDate(value));
  }, [isCp12, setField]);

  const setNested = useCallback((group) => (key, value) => {
    setDirty(true);
    setData(d => ({ ...d, [group]: { ...d[group], [key]: value } }));
  }, []);

  const setAppliance = useCallback((index) => (key, value) => {
    setDirty(true);
    setData(d => ({
      ...d,
      appliances: d.appliances.map((a, i) => {
        if (i !== index) return a;
        const next = { ...a, [key]: value };
        // Naming an appliance a boiler sets its two open-flue tests to N/A,
        // if they are still blank. Typed answers always win.
        if (isCp12 && key === 'type') applyBoilerDefaults(next);
        return next;
      }),
    }));
  }, [isCp12]);

  const addAppliance = useCallback(() => {
    setDirty(true);
    setData(d => ({
      ...d,
      appliances: [...d.appliances, isCp12 ? emptyCp12Appliance() : emptyServiceAppliance()],
    }));
  }, [isCp12]);

  const removeAppliance = useCallback((index) => {
    setDirty(true);
    setData(d => ({ ...d, appliances: d.appliances.filter((_, i) => i !== index) }));
  }, []);

  /**
   * What is still blank, recomputed on every keystroke.
   *
   * Information only. Blank fields are allowed — an engineer leaves them
   * blank on purpose — so nothing here gates the preview, the save or the
   * send. It exists so that a blank is never invisible.
   */
  const blanks = useMemo(
    () => (isCp12 ? unansweredAfterConversion(data) : []),
    [isCp12, data],
  );

  // The browser's own guard against closing the tab mid-certificate.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const cancel = useCallback(() => {
    if (dirty && !window.confirm('Discard this certificate? Nothing has been saved.')) return;
    navigate(-1);
  }, [dirty, navigate]);

  // ── The certificate itself, from the app's own template ──
  const previewHtml = useMemo(() => {
    if (!showPreview || !hasGasTemplate(kind)) return '';
    const settings = company?.settings ?? {};
    const userDetails = settings.userDetailsById?.[profile?.id] ?? {};
    return buildGasFormHtml({
      kind,
      pdfData: { ...data, certRef: reference || data.certRef },
      company: {
        name: company?.name || '', email: company?.email || '',
        phone: company?.phone || '', address: company?.address || '',
        logoUrl: logoUrl || '', signatureBase64: settings.signatureBase64 || '',
      },
      engineer: {
        name: profile?.display_name || '',
        gasSafeNumber: userDetails.gasSafeRegisterNumber || '',
        gasLicenceNumber: userDetails.gasLicenceNumber || '',
      },
      companyLogo: logoUrl || '',
    }) ?? '';
  }, [showPreview, kind, data, reference, company, logoUrl, profile]);

  // ── Save ──
  const save = useCallback(async (status = 'Sent') => {
    if (!profile?.company_id || !profile?.id) {
      setError('Your account is still loading. Try again in a moment.');
      return;
    }
    setSaving(true);
    setError('');

    try {
      const settings = company?.settings ?? {};
      const userDetails = settings.userDetailsById?.[profile.id] ?? {};

      let certRef = reference;
      if (!isEditing) {
        // Reserve for real this time, so two people saving at once cannot
        // take the same number.
        const { data: next } = await supabase.rpc('get_next_gas_cert_reference', {
          reserve: true, p_company_id: profile.company_id,
        });
        if (next) certRef = String(next);
      }

      const pdfData = { ...data, certRef };
      const payload = buildLockedPayload({
        kind,
        pdfData,
        company: {
          name: company?.name || '', email: company?.email || '',
          phone: company?.phone || '', address: company?.address || '',
          logoUrl: logoUrl || '', signatureBase64: settings.signatureBase64 || '',
        },
        engineer: {
          name: profile?.display_name || '',
          gasSafeNumber: userDetails.gasSafeRegisterNumber || '',
          gasLicenceNumber: userDetails.gasLicenceNumber || '',
        },
      });

      const expiry = expiryDateFrom(kind, pdfData);
      const snapshot = customerSnapshotFrom(kind, pdfData);

      const write = isEditing
        ? supabase.from('documents')
            .update(buildGasDocumentUpdate({
              payload, expiryDate: expiry, customerSnapshot: snapshot,
            }))
            .eq('id', editId).select('id').single()
        : supabase.from('documents')
            .insert(buildGasDocumentRow({
              status,
              kind,
              documentType: config.documentType,
              payload,
              companyId: profile.company_id,
              userId: profile.id,
              certRef,
              expiryDate: expiry,
              customerSnapshot: snapshot,
              label: config.label,
            }))
            .select('id').single();

      const { data: saved, error: wErr } = await write;
      if (wErr) throw wErr;

      // So the property is in the app's picker next time. A convenience that
      // must never fail the save, hence no await on its result mattering.
      await rememberSiteAddress(profile.company_id, {
        ...propertyParts,
        tenantName: pdfData.tenantName ?? '',
        tenantEmail: pdfData.tenantEmail ?? '',
        tenantPhone: pdfData.tenantPhone ?? '',
      });

      setDirty(false);
      navigate(`/app/documents/${saved.id}`);
    } catch (e) {
      setError(/fetch|network/i.test(e?.message ?? '')
        ? "Couldn't reach the server, so nothing was saved. Check your connection and try again."
        : e?.message ?? 'Could not save.');
    } finally {
      setSaving(false);
    }
  }, [profile, company, logoUrl, data, kind, reference, isEditing, editId, config,
      navigate, propertyParts]);

  if (loading) return <p className="gp-muted" style={{ padding: 24 }}>Loading…</p>;

  const appliances = data.appliances ?? [];

  return (
    <div style={{ maxWidth: 860, margin: '0 auto', paddingBottom: 60 }}>
      <header style={{ display: 'flex', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
        <h1 className="gp-h1" style={{ margin: 0 }}>
          {isEditing ? `Edit ${config.short}` : `New ${config.label}`}
        </h1>
        {reference && <span className="gp-muted gp-num">{reference}</span>}
      </header>

      {!isEditing && !convertFrom && (
        <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
          {Object.values(FORM_KINDS).map(k => (
            <button
              key={k.kind}
              type="button"
              className="gp-btn"
              aria-pressed={kind === k.kind}
              onClick={() => { setKind(k.kind); setData(emptyPayloadFor(k.kind)); }}
              style={kind === k.kind
                ? { background: 'var(--gp-accent)', color: '#fff', borderColor: 'var(--gp-accent)' }
                : undefined}
            >
              {k.label}
            </button>
          ))}
        </div>
      )}

      {carriedOver && (
        <div className="gp-card" style={{ marginTop: 16, borderLeft: '3px solid var(--gp-accent)' }}>
          <strong>Carried over from {carriedOver.from}.</strong>
          <p className="gp-muted" style={{ marginTop: 6 }}>
            Everything the service record recorded has come across, including any
            defects and remedial work. Recommended work and failed installation
            checks are listed under faults. The inspection date is the date of
            the service, and the renewal is twelve months after it.
          </p>
        </div>
      )}

      {isCp12 && blanks.length > 0 && (
        <details className="gp-card" style={{ marginTop: 16 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
            {blanks.reduce((n, g) => n + g.fields.length, 0)} field
            {blanks.reduce((n, g) => n + g.fields.length, 0) === 1 ? '' : 's'} still blank
          </summary>
          <p className="gp-muted" style={{ marginTop: 8 }}>
            Listed so nothing blank is invisible. Blanks are allowed — you can
            preview, save and send a certificate with any of these left empty.
          </p>
          <ul className="gp-muted" style={{ margin: '8px 0 0 18px' }}>
            {blanks.map(group => (
              <li key={group.appliance} style={{ marginBottom: 4 }}>
                <strong>{group.appliance}</strong> — {group.fields.join(', ')}
              </li>
            ))}
          </ul>
        </details>
      )}

      {error && (
        <div className="gp-card" style={{ marginTop: 16, borderLeft: '3px solid #dc2626' }}>
          {error}
        </div>
      )}

      {/* ── Who it is for ── */}
      <div className="gp-card" style={{ marginTop: 18 }}>
        <Section title={isCp12 ? 'Landlord' : 'Customer'}>
          <TextField label="Name" value={data[isCp12 ? 'landlordName' : 'customerName']}
                     onChange={v => setField(isCp12 ? 'landlordName' : 'customerName', v)} />
          <TextField label="Company" value={data[isCp12 ? 'landlordCompany' : 'customerCompany']}
                     onChange={v => setField(isCp12 ? 'landlordCompany' : 'customerCompany', v)} />
          {/* Four fields, as the app collects them, joined into the payload
              exactly as the app joins them. One box meant a certificate
              written here opened in the app with its address fields empty. */}
          <TextField label="Address Line 1" value={landlordParts.addressLine1}
                     placeholder="Where the landlord lives — not the property"
                     onChange={v => setLandlordPart('addressLine1', v)} />
          <TextField label="Address Line 2" value={landlordParts.addressLine2}
                     onChange={v => setLandlordPart('addressLine2', v)} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <TextField label="City / Town" value={landlordParts.city}
                       onChange={v => setLandlordPart('city', v)} />
            <TextField label="Postcode" value={landlordParts.postCode}
                       onChange={v => setLandlordPart('postCode', v)} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <TextField label="Email" type="email"
                       value={data[isCp12 ? 'landlordEmail' : 'customerEmail']}
                       onChange={v => setField(isCp12 ? 'landlordEmail' : 'customerEmail', v)} />
            <TextField label="Phone" value={data[isCp12 ? 'landlordPhone' : 'customerPhone']}
                       onChange={v => setField(isCp12 ? 'landlordPhone' : 'customerPhone', v)} />
          </div>
        </Section>

        {/* The property is its own field and always has been. A landlord in
            Leeds with a flat in Worcester is the ordinary case. */}
        <Section title="Property">
          <SiteAddressPicker companyId={profile?.company_id} onPick={pickSavedProperty} />
          <TextField label="Address Line 1" value={propertyParts.addressLine1}
                     placeholder="Where the appliances are"
                     onChange={v => setPropertyPart('addressLine1', v)} />
          <TextField label="Address Line 2" value={propertyParts.addressLine2}
                     onChange={v => setPropertyPart('addressLine2', v)} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <TextField label="City / Town" value={propertyParts.city}
                       onChange={v => setPropertyPart('city', v)} />
            <TextField label="Postcode" value={propertyParts.postCode}
                       onChange={v => setPropertyPart('postCode', v)} />
          </div>
        </Section>

        {isCp12 && (
          <Section title="Tenant">
            <TextField label="Name" value={data.tenantName}
                       onChange={v => setField('tenantName', v)} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <TextField label="Email" type="email" value={data.tenantEmail}
                         onChange={v => setField('tenantEmail', v)} />
              <TextField label="Phone" value={data.tenantPhone}
                         onChange={v => setField('tenantPhone', v)} />
            </div>
          </Section>
        )}
      </div>

      {/* ── Appliances ── */}
      {appliances.map((appliance, index) => (
        <div className="gp-card" style={{ marginTop: 18 }} key={appliance.id ?? index}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h2 className="gp-title" style={{ margin: 0, fontSize: 16 }}>
              Appliance {index + 1}
              {appliance.location ? ` — ${appliance.location}` : ''}
            </h2>
            {appliances.length > 1 && (
              <button type="button" className="gp-btn gp-btn-ghost"
                      onClick={() => removeAppliance(index)}>
                Remove
              </button>
            )}
          </div>

          {isCp12
            ? CP12_APPLIANCE_SECTIONS.map(section => (
                <Section key={section.title} title={section.title}>
                  <Fields fields={section.fields} values={appliance}
                          onChange={setAppliance(index)} />
                </Section>
              ))
            : (
              <>
                <Section title="Appliance Details">
                  <Fields fields={SERVICE_APPLIANCE_IDENTIFICATION} values={appliance}
                          onChange={setAppliance(index)} />
                </Section>
                <Section title="Readings">
                  <Fields fields={SERVICE_APPLIANCE_READINGS} values={appliance}
                          onChange={setAppliance(index)} />
                </Section>
                <Section title="FGA Readings">
                  <Fields
                    fields={[
                      { key: 'fgaLow', label: 'FGA Low', type: 'fga' },
                      { key: 'fgaHigh', label: 'FGA High', type: 'fga' },
                    ]}
                    values={appliance}
                    onChange={setAppliance(index)}
                  />
                </Section>
                <Section title="Components Inspected">
                  <Fields fields={componentChecksFor(appliance.category)} values={appliance}
                          onChange={setAppliance(index)} />
                </Section>
                <Section title="Safety Tests">
                  <Fields fields={safetyTestsFor(appliance.category)} values={appliance}
                          onChange={setAppliance(index)} />
                </Section>
                <Section title="Condition & Outcome">
                  <Fields fields={SERVICE_APPLIANCE_OUTCOME} values={appliance}
                          onChange={setAppliance(index)} />
                </Section>
              </>
            )}
        </div>
      ))}

      <button type="button" className="gp-btn" style={{ marginTop: 14 }} onClick={addAppliance}>
        + Add appliance
      </button>

      {/* ── Final checks ── */}
      <div className="gp-card" style={{ marginTop: 18 }}>
        <h2 className="gp-title" style={{ margin: 0, fontSize: 16 }}>Final Checks</h2>
        {(isCp12 ? CP12_FINAL_SECTIONS : SERVICE_FINAL_SECTIONS).map(section => (
          <Section key={section.title} title={section.title}>
            <Fields
              fields={section.fields}
              values={data[isCp12 ? 'finalChecks' : 'finalInfo'] ?? {}}
              onChange={setNested(isCp12 ? 'finalChecks' : 'finalInfo')}
            />
          </Section>
        ))}
      </div>

      {/* ── Dates ── */}
      <div className="gp-card" style={{ marginTop: 18 }}>
        <Section title="Dates">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <TextField
              label={isCp12 ? 'Inspection Date' : 'Service Date'}
              type="date"
              value={toDateInputValue(data[isCp12 ? 'inspectionDate' : 'serviceDate'])}
              onChange={setInspectionDate}
            />
            <TextField
              label={isCp12 ? 'Next Due Date' : 'Next Inspection Date'}
              type="date"
              value={toDateInputValue(data[isCp12 ? 'nextDueDate' : 'nextInspectionDate'])}
              onChange={setRenewalDate}
            />
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input
              type="checkbox"
              checked={!!data.renewalReminderEnabled}
              onChange={e => setField('renewalReminderEnabled', e.target.checked)}
            />
            <span>Send a renewal reminder before it expires</span>
          </label>
        </Section>

        {isCp12 && (
          <Section title="Received By">
            <p className="gp-muted" style={{ margin: 0, fontSize: 13 }}>
              Left blank unless you fill it in — the certificate is usually signed
              for on the day.
            </p>
            <Fields fields={CP12_RECEIPT_FIELDS} values={data} onChange={setField} />
          </Section>
        )}
      </div>

      {/* ── Preview and save ── */}
      <div style={{ display: 'flex', gap: 10, marginTop: 22, flexWrap: 'wrap' }}>
        <button type="button" className="gp-btn gp-btn-primary"
                onClick={() => save('Sent')} disabled={saving}>
          {saving ? 'Saving…' : isEditing ? 'Save changes' : `Save ${config.short}`}
        </button>
        {!isEditing && (
          <button type="button" className="gp-btn" onClick={() => save('Draft')} disabled={saving}>
            Save as draft
          </button>
        )}
        <button type="button" className="gp-btn" onClick={() => setShowPreview(v => !v)}>
          {showPreview ? 'Hide preview' : 'Preview certificate'}
        </button>
        <button type="button" className="gp-btn gp-btn-ghost" onClick={cancel}>
          Cancel
        </button>
      </div>

      {showPreview && previewHtml && (
        /* A CP12 is laid out for A4 landscape — 297mm, about 1123px — which
           is wider than this column and was clipped at the right edge with
           nothing to scroll, so the appliance columns could not be checked
           before sending. Guessing a width got it nearly right and still cut
           the last few millimetres off, so the frame is measured against what
           it actually rendered and the wrapper scrolls. */
        <div
          style={{
            marginTop: 18, overflowX: 'auto', WebkitOverflowScrolling: 'touch',
            border: '1px solid var(--gp-border)', borderRadius: 12, background: '#fff',
          }}
        >
          <iframe
            title="Certificate preview"
            srcDoc={previewHtml}
            onLoad={(e) => {
              const doc = e.currentTarget.contentDocument;
              if (!doc) return;
              const width = Math.max(
                doc.documentElement?.scrollWidth ?? 0,
                doc.body?.scrollWidth ?? 0,
                900,
              );
              const height = Math.max(
                doc.documentElement?.scrollHeight ?? 0,
                doc.body?.scrollHeight ?? 0,
                600,
              );
              setFrameSize(current => (
                current.width === width + 2 && current.height === height + 24
                  ? current
                  : { width: width + 2, height: height + 24 }
              ));
            }}
            style={{
              width: frameSize.width, height: frameSize.height,
              maxWidth: 'none', border: 0, display: 'block',
            }}
          />
        </div>
      )}

    </div>
  );
}

function parsePayload(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
