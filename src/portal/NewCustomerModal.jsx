import { useState } from 'react';
import { supabase } from '../lib/supabase';

/**
 * Add a customer without leaving the invoice.
 *
 * The app lets you create a customer inside the document flow, because that is
 * when you discover they are not on file — you are stood in front of them. The
 * web had the same gap in reverse: you would get halfway through an invoice,
 * find the customer missing from the dropdown, and have to abandon the form.
 *
 * The insert matches the app's buildCustomerInsert, including the combined
 * `address` string the app writes alongside the parts, so a customer created
 * here is identical to one created on the phone.
 */
export default function NewCustomerModal({ companyId, onClose, onCreated }) {
  const [form, setForm] = useState({
    name: '',
    company_name: '',
    email: '',
    phone: '',
    address_line_1: '',
    address_line_2: '',
    city: '',
    region: '',
    postal_code: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const set = (key) => (event) => setForm(f => ({ ...f, [key]: event.target.value }));

  // A customer needs something to be called. Everything else can follow later.
  const valid = form.name.trim().length > 0 || form.company_name.trim().length > 0;

  async function save() {
    if (!companyId) return;
    setBusy(true);
    setError(null);
    try {
      const combined = [
        form.address_line_1, form.address_line_2,
        form.city, form.region, form.postal_code,
      ].map(p => p.trim()).filter(Boolean).join(', ');

      const payload = {
        company_id: companyId,
        name: form.name.trim() || form.company_name.trim(),
        company_name: form.company_name.trim() || null,
        // Null, not '': a partial unique index covers
        // (company, name, address_line_1) only WHERE address_line_1 IS NOT
        // NULL, and '' is not null — so a placeholder name like "Homeowner"
        // with no address could be saved exactly once per company.
        address_line_1: form.address_line_1.trim() || null,
        address_line_2: form.address_line_2.trim() || null,
        city: form.city.trim() || null,
        region: form.region.trim() || null,
        postal_code: form.postal_code.trim().toUpperCase(),
        address: combined || 'No address provided',
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
      };

      const { data, error: insErr } = await supabase
        .from('customers')
        .insert(payload)
        .select('id, name, company_name, email, phone, address_line_1, address_line_2, city, region, postal_code, address')
        .single();

      if (insErr) throw insErr;
      onCreated?.(data);
    } catch (e) {
      // The app's own wording for the one failure people actually hit.
      setError(e?.code === '23505'
        ? 'A customer with that name already exists.'
        : /fetch|network/i.test(e?.message ?? '')
          ? "Couldn't reach the server, so nothing was saved."
          : e?.message ?? 'Could not add the customer.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(15,23,42,.5)' }}
      onClick={onClose}
    >
      <div
        className="gp-card p-5 w-full max-w-lg"
        style={{ maxHeight: '90vh', overflowY: 'auto' }}
        onClick={e => e.stopPropagation()}
      >
        <h2 className="gp-h1" style={{ fontSize: 18 }}>New customer</h2>
        <p className="text-sm gp-muted mt-1">
          They will appear in the app straight away.
        </p>

        <div className="grid gap-3 sm:grid-cols-2 mt-4">
          <Field id="nc-name" label="Name" value={form.name} onChange={set('name')} autoFocus />
          <Field id="nc-company" label="Company" value={form.company_name} onChange={set('company_name')} />
          <Field id="nc-email" label="Email" value={form.email} onChange={set('email')} type="email" />
          <Field id="nc-phone" label="Phone" value={form.phone} onChange={set('phone')} />
        </div>

        <div className="mt-3 space-y-3">
          <Field id="nc-addr1" label="Address line 1" value={form.address_line_1} onChange={set('address_line_1')} />
          <Field id="nc-addr2" label="Address line 2" value={form.address_line_2} onChange={set('address_line_2')} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Field id="nc-city" label="City" value={form.city} onChange={set('city')} />
            <Field id="nc-region" label="County" value={form.region} onChange={set('region')} />
            <Field id="nc-postcode" label="Postcode" value={form.postal_code} onChange={set('postal_code')} />
          </div>
        </div>

        {error && (
          <p className="text-sm mt-3" style={{ color: 'var(--gp-danger)' }}>{error}</p>
        )}

        <div className="flex items-center justify-end gap-2 mt-5">
          <button className="gp-btn gp-btn-ghost" onClick={onClose}>Cancel</button>
          <button className="gp-btn gp-btn-primary" disabled={!valid || busy} onClick={save}>
            {busy ? 'Saving…' : 'Add customer'}
          </button>
        </div>
        {!valid && (
          <p className="text-xs gp-muted mt-2 text-right">A name or a company is needed.</p>
        )}
      </div>
    </div>
  );
}

function Field({ id, label, value, onChange, type = 'text', autoFocus }) {
  return (
    <div>
      <label htmlFor={id} className="gp-label block mb-1.5">{label}</label>
      <input
        id={id}
        type={type}
        className="gp-input"
        value={value}
        onChange={onChange}
        autoFocus={autoFocus}
        autoComplete="off"
      />
    </div>
  );
}
