import { useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  CustomerFieldError,
  EDITABLE_FIELDS,
  buildCustomerPatch,
  isUnchanged,
} from './lib/customers';

/**
 * One field, edited in place.
 *
 * Deliberately field-at-a-time rather than an edit form. Correcting a
 * misspelled postcode should not mean opening a dialog, re-submitting nine
 * fields and wondering which of them you have just overwritten — which is the
 * mistake the invoice editor made and had to be fixed twice.
 *
 * Saves on Enter or on blur, cancels on Escape. A blank required field is
 * refused in place with the reason, and the old value comes back.
 */
export default function EditableField({ field, customer, onSaved }) {
  const spec = EDITABLE_FIELDS[field];
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);

  const stored = customer?.[field] ?? '';

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  function start() {
    setDraft(String(stored ?? ''));
    setError(null);
    setEditing(true);
  }

  function cancel() {
    setEditing(false);
    setError(null);
  }

  async function commit() {
    if (saving) return;

    if (isUnchanged(field, draft, customer)) {
      setEditing(false);
      return;
    }

    let patch;
    try {
      patch = buildCustomerPatch(field, draft, customer);
    } catch (e) {
      // Stay in the field so the value is not lost while the reason is read.
      setError(e instanceof CustomerFieldError ? e.message : 'That value cannot be saved.');
      return;
    }

    setSaving(true);
    const { error: updateError } = await supabase
      .from('customers')
      .update(patch)
      .eq('id', customer.id);
    setSaving(false);

    if (updateError) {
      setError(
        updateError.code === '23505'
          ? 'Another customer already has that name.'
          : "That didn't save. Check your connection and try again.",
      );
      return;
    }

    setEditing(false);
    // The patch, not just the field: an address part also rewrites the
    // combined `address` string, and the caller's copy has to match the row.
    onSaved?.(patch);
  }

  if (!spec) return null;

  return (
    <div>
      <p className="gp-label" style={{ marginBottom: 2 }}>{spec.label}</p>

      {editing ? (
        <>
          <input
            ref={inputRef}
            className="gp-input"
            type={spec.type ?? 'text'}
            value={draft}
            disabled={saving}
            aria-label={spec.label}
            style={spec.uppercase ? { textTransform: 'uppercase' } : undefined}
            onChange={e => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={e => {
              if (e.key === 'Enter') { e.preventDefault(); commit(); }
              if (e.key === 'Escape') { e.preventDefault(); cancel(); }
            }}
          />
          {saving && <p className="text-xs gp-muted mt-1">Saving…</p>}
          {error && (
            <p className="text-xs mt-1" style={{ color: 'var(--gp-danger)' }} role="status">
              {error}
            </p>
          )}
        </>
      ) : (
        <button
          type="button"
          onClick={start}
          className="gp-editable"
          title={`Edit ${spec.label.toLowerCase()}`}
        >
          {stored
            ? <span className="gp-title">{stored}</span>
            : <span className="gp-muted">Add {spec.label.toLowerCase()}</span>}
        </button>
      )}
    </div>
  );
}
