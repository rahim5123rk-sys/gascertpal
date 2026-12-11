import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { statusLabel, statusTone, statusesFor } from './lib/statuses';

/**
 * Change a status without opening the editor.
 *
 * Marking an invoice paid is the most frequent thing anyone does to a saved
 * document, and it was the one thing the web could not do: the status lived
 * behind the full edit form, which reserves nothing, re-saves every field and
 * asks you to think about line items when all you wanted was to tick it off.
 *
 * Written as a <select> on purpose. It is the control every phone and desktop
 * already knows how to render, it needs no popover layer, and it reads as
 * changeable — a styled pill that happens to be tappable does not.
 *
 * Updates optimistically and rolls back on failure. A status that silently
 * fails to save is worse than one that visibly snaps back, because the next
 * thing the engineer does is chase a customer who has already paid.
 */
export default function StatusPicker({
  table,            // 'documents' | 'jobs'
  id,
  value,
  kind,             // 'invoice' | 'quote' for documents; omitted for jobs
  options,          // overrides kind, for jobs
  onChanged,
  compact = false,
}) {
  const [current, setCurrent] = useState(value ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const choices = options ?? statusesFor(kind);

  // Certificates have no status workflow in the app, so there is nothing to
  // offer — show what it is and leave it alone.
  if (choices.length === 0) {
    return <span className="gp-pill">{statusLabel(current, kind)}</span>;
  }

  async function change(next) {
    if (next === current) return;
    const previous = current;

    setCurrent(next);
    setSaving(true);
    setError(null);

    const { error: updateError } = await supabase
      .from(table)
      .update({ status: next })
      .eq('id', id);

    setSaving(false);

    if (updateError) {
      setCurrent(previous);
      setError(updateError.message);
      return;
    }

    onChanged?.(next);
  }

  const tone = statusTone(current);

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <select
        className="gp-input gp-status-select"
        data-tone={tone}
        value={current}
        disabled={saving}
        aria-label="Status"
        onChange={e => change(e.target.value)}
        style={compact
          ? { padding: '4px 26px 4px 9px', fontSize: 12.5, width: 'auto', fontWeight: 600 }
          : { padding: '7px 30px 7px 11px', width: 'auto', fontWeight: 600 }}
      >
        {/* A value already in the row that is not in the list stays
            selectable, so opening the control cannot silently change it. */}
        {!choices.some(o => o.value === current) && current && (
          <option value={current}>{statusLabel(current, kind)}</option>
        )}
        {choices.map(option => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
      {saving && <span className="gp-muted" style={{ fontSize: 11 }}>saving…</span>}
      {error && (
        <span style={{ fontSize: 11, color: 'var(--gp-danger)' }} role="status">
          didn’t save
        </span>
      )}
    </span>
  );
}
