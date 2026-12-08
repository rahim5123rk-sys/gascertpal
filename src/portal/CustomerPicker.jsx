import { useEffect, useMemo, useRef, useState } from 'react';
import { matchesSearch } from './lib/documents';

/**
 * Pick a customer by typing their name.
 *
 * This replaced a <select> whose option values were UUIDs. That is awkward for
 * a person — you cannot type ahead in a long list — and close to unusable for
 * anything driving the page from outside, which has a name like "Mrs Patel"
 * and no idea what her id is.
 *
 * So: a text input that filters as you type, with the id held behind it. Typing
 * a name that matches exactly one customer selects them without a click, which
 * is what makes the field operable by something that can type but cannot
 * reliably click a floating list.
 *
 * The input keeps a stable id and label, and the selected customer's name stays
 * visible in the field rather than being replaced by a code, so the current
 * state is readable from the page.
 */
export default function CustomerPicker({
  customers,
  value,            // selected customer id
  onChange,         // (customerId) => void
  onAddNew,
  inputId = 'doc-customer',
}) {
  const selected = useMemo(
    () => customers.find(c => c.id === value) ?? null,
    [customers, value],
  );

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const wrapRef = useRef(null);

  // The field shows the selected name until you start typing over it.
  const display = open ? query : (selected ? labelFor(selected) : '');

  const matches = useMemo(() => {
    if (!query.trim()) return customers.slice(0, 50);
    return customers.filter(c => matchesSearch(
      [c.name, c.company_name, c.city, c.postal_code, c.email, c.phone],
      query,
    )).slice(0, 50);
  }, [customers, query]);

  // Close when focus leaves the control entirely.
  useEffect(() => {
    function onDocDown(event) {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false);
    }
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, []);

  /**
   * Typing a name that identifies exactly one customer selects them, so the
   * field can be filled without choosing from the list at all. An ambiguous
   * name selects nothing — picking one of several would invoice the wrong
   * person, which is not recoverable.
   */
  function handleType(text) {
    setQuery(text);
    setOpen(true);
    setHighlight(0);

    const term = text.trim().toLowerCase();
    if (!term) { onChange(''); return; }

    const exact = customers.filter(c =>
      String(c.name ?? '').toLowerCase() === term
      || String(c.company_name ?? '').toLowerCase() === term);
    if (exact.length === 1) { onChange(exact[0].id); return; }

    const partial = customers.filter(c => matchesSearch(
      [c.name, c.company_name], text,
    ));
    if (partial.length === 1) { onChange(partial[0].id); return; }

    onChange('');
  }

  function choose(customer) {
    onChange(customer.id);
    setQuery('');
    setOpen(false);
  }

  function onKeyDown(event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setHighlight(h => Math.min(h + 1, matches.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlight(h => Math.max(h - 1, 0));
    } else if (event.key === 'Enter' && open && matches[highlight]) {
      event.preventDefault();
      choose(matches[highlight]);
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <div className="flex items-center justify-between mb-1.5">
        <label htmlFor={inputId} className="gp-label">Customer</label>
        {onAddNew && (
          <button
            type="button"
            onClick={onAddNew}
            className="text-xs"
            style={{ color: 'var(--gp-accent)', cursor: 'pointer' }}
          >
            + New customer
          </button>
        )}
      </div>

      <input
        id={inputId}
        name="customer"
        className="gp-input"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${inputId}-list`}
        aria-autocomplete="list"
        autoComplete="off"
        placeholder="Type a customer's name"
        value={display}
        onChange={e => handleType(e.target.value)}
        onFocus={() => { setQuery(''); setOpen(true); }}
        onKeyDown={onKeyDown}
      />

      {/* The resolved selection, as text, so the field's state is readable
          rather than implied by a hidden value. */}
      {selected && !open && (
        <p className="text-sm gp-muted mt-1" data-selected-customer={selected.id}>
          {[selected.address_line_1, selected.city, selected.postal_code]
            .filter(Boolean).join(', ') || 'No address on file'}
        </p>
      )}

      {open && (
        <ul
          id={`${inputId}-list`}
          role="listbox"
          className="gp-card"
          style={{
            position: 'absolute', zIndex: 20, left: 0, right: 0, marginTop: 4,
            maxHeight: 260, overflowY: 'auto', padding: 4,
          }}
        >
          {matches.length === 0 && (
            <li className="gp-muted text-sm" style={{ padding: '8px 10px' }}>
              No customer matches that.
            </li>
          )}
          {matches.map((customer, i) => (
            <li key={customer.id} role="option" aria-selected={i === highlight}>
              <button
                type="button"
                onClick={() => choose(customer)}
                onMouseEnter={() => setHighlight(i)}
                style={{
                  display: 'block', width: '100%', textAlign: 'left',
                  padding: '8px 10px', borderRadius: 8, cursor: 'pointer',
                  background: i === highlight ? 'var(--gp-elevated)' : 'transparent',
                }}
              >
                <span className="block text-sm gp-title" style={{ fontWeight: 600 }}>
                  {labelFor(customer)}
                </span>
                <span className="block text-xs gp-muted">
                  {[customer.city, customer.postal_code].filter(Boolean).join(' · ') || '—'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function labelFor(customer) {
  return customer.name || customer.company_name || '(unnamed)';
}
