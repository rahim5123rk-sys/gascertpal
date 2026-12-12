import { useEffect, useRef, useState } from 'react';

/**
 * A hint behind a question mark, rather than a line of explanatory text under
 * every single field. A form that explains itself at every row reads as though
 * it does not trust the labels — and nine of those paragraphs stacked down a
 * settings page is noise, not help. The mark is there for the one field
 * somebody is actually unsure about.
 */
function HintMark({ hint }) {
  const [open, setOpen] = useState(false);
  if (!hint) return null;

  return (
    <span style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        type="button"
        className="gp-hint-mark"
        aria-label={open ? 'Hide explanation' : 'What is this?'}
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
      >
        ?
      </button>
      {open && (
        <span
          role="note"
          className="gp-card"
          style={{
            position: 'absolute', left: '50%', top: 'calc(100% + 6px)',
            transform: 'translateX(-50%)',
            width: 210, padding: '8px 10px', zIndex: 30,
            fontSize: 12.5, lineHeight: 1.45, fontWeight: 400,
            color: 'var(--gp-body)', letterSpacing: 0, textTransform: 'none',
          }}
        >
          {hint}
        </span>
      )}
    </span>
  );
}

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
          <p className="gp-title text-sm flex items-center gap-1.5" style={{ fontWeight: 600 }}>
            {label}
            <HintMark hint={hint} />
          </p>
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
      <p className="gp-label flex items-center gap-1.5" style={{ marginBottom: 2 }}>
        {label}
        <HintMark hint={hint} />
      </p>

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
      )}
    </div>
  );
}
