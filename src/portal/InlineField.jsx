import { useEffect, useRef, useState } from 'react';

/**
 * One value, edited in place.
 *
 * Presentational: it owns the interaction and nothing else. The caller decides
 * what a save means, which is why the same component serves a customer's
 * postcode and a company's payment terms despite those living in a column and
 * a jsonb blob respectively.
 *
 * Saves on Enter or on blur, cancels on Escape. A refused value stays in the
 * field with the reason under it, rather than vanishing and leaving the person
 * to retype it.
 */
export default function InlineField({
  label,
  value,
  hint,
  type = 'text',
  multiline = false,
  uppercase = false,
  boolean = false,
  placeholder,
  onSave,              // async (value) => void; throws to refuse
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  async function commit(next) {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(next);
      setEditing(false);
    } catch (e) {
      setError(e?.message || "That didn't save.");
    } finally {
      setSaving(false);
    }
  }

  // ── A toggle has no edit mode; the switch IS the control ──
  if (boolean) {
    return (
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="gp-title text-sm" style={{ fontWeight: 600 }}>{label}</p>
          {hint && <p className="text-xs gp-muted mt-0.5">{hint}</p>}
          {error && (
            <p className="text-xs mt-0.5" style={{ color: 'var(--gp-danger)' }} role="status">
              {error}
            </p>
          )}
        </div>
        <label className="gp-switch" aria-label={label}>
          <input
            type="checkbox"
            checked={value === true}
            disabled={saving}
            onChange={e => commit(e.target.checked)}
          />
          <span aria-hidden="true" />
        </label>
      </div>
    );
  }

  const display = value === '' || value === null || value === undefined ? '' : String(value);

  return (
    <div>
      <p className="gp-label" style={{ marginBottom: 2 }}>{label}</p>

      {editing ? (
        <>
          {multiline ? (
            <textarea
              ref={inputRef}
              className="gp-input"
              rows={4}
              value={draft}
              disabled={saving}
              aria-label={label}
              onChange={e => setDraft(e.target.value)}
              onBlur={() => commit(draft)}
              onKeyDown={e => {
                // Enter makes a new line in a textarea; Escape still cancels.
                if (e.key === 'Escape') { e.preventDefault(); setEditing(false); setError(null); }
              }}
            />
          ) : (
            <input
              ref={inputRef}
              className="gp-input"
              type={type}
              value={draft}
              disabled={saving}
              aria-label={label}
              style={uppercase ? { textTransform: 'uppercase' } : undefined}
              onChange={e => setDraft(e.target.value)}
              onBlur={() => commit(draft)}
              onKeyDown={e => {
                if (e.key === 'Enter') { e.preventDefault(); commit(draft); }
                if (e.key === 'Escape') { e.preventDefault(); setEditing(false); setError(null); }
              }}
            />
          )}
          {multiline && !saving && (
            <p className="text-xs gp-muted mt-1">Click away to save, Escape to cancel.</p>
          )}
          {saving && <p className="text-xs gp-muted mt-1">Saving…</p>}
          {error && (
            <p className="text-xs mt-1" style={{ color: 'var(--gp-danger)' }} role="status">
              {error}
            </p>
          )}
        </>
      ) : (
        <>
          <button
            type="button"
            className="gp-editable"
            title={`Edit ${label.toLowerCase()}`}
            onClick={() => { setDraft(display); setError(null); setEditing(true); }}
          >
            {display
              ? <span className="gp-title" style={{ whiteSpace: 'pre-wrap' }}>{display}</span>
              : <span className="gp-muted">{placeholder ?? `Add ${label.toLowerCase()}`}</span>}
          </button>
          {hint && <p className="text-xs gp-muted mt-0.5">{hint}</p>}
        </>
      )}
    </div>
  );
}
