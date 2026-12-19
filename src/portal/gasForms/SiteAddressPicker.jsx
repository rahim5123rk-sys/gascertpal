import { useEffect, useMemo, useState } from 'react';
import {
  filterSiteAddresses, formatSiteAddress, siteAddressToParts,
} from './siteAddresses.js';
import { fetchSiteAddresses } from './siteAddressesApi.js';

/**
 * Choose a property you have already been to.
 *
 * The same `site_addresses` table the app's picker reads, so a property saved
 * on the phone is here and one saved here is on the phone. Fills the four
 * address boxes and the tenant in one click, which is the whole point —
 * retyping a postcode is where a certificate ends up on the wrong house.
 *
 * It is a shortcut, never a requirement: the fields underneath stay editable
 * and a property that has never been visited is simply typed in.
 */
export default function SiteAddressPicker({ companyId, onPick }) {
  const [open, setOpen] = useState(false);
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [term, setTerm] = useState('');

  useEffect(() => {
    if (!open || !companyId) return undefined;
    let cancelled = false;

    // Both setStates are inside the async continuation, so neither runs
    // synchronously during the effect — that cascades renders.
    (async () => {
      const rows = await fetchSiteAddresses(companyId);
      if (cancelled) return;
      setAddresses(rows);
      setLoading(false);
    })();

    return () => { cancelled = true; };
  }, [open, companyId]);

  const shown = useMemo(() => filterSiteAddresses(addresses, term), [addresses, term]);

  if (!open) {
    return (
      <button
        type="button"
        className="gp-btn"
        onClick={() => { setTerm(''); setLoading(true); setOpen(true); }}
        style={{ alignSelf: 'flex-start' }}
      >
        Choose from saved properties
      </button>
    );
  }

  return (
    <div
      className="gp-card"
      style={{ padding: 12, borderStyle: 'dashed', display: 'grid', gap: 10 }}
    >
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input
          className="gp-input"
          autoFocus
          placeholder="Search street, town, postcode or tenant…"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          style={{ flex: 1 }}
        />
        <button type="button" className="gp-btn gp-btn-ghost" onClick={() => setOpen(false)}>
          Close
        </button>
      </div>

      {loading && <p className="gp-muted" style={{ margin: 0 }}>Loading…</p>}

      {!loading && shown.length === 0 && (
        <p className="gp-muted" style={{ margin: 0 }}>
          {addresses.length === 0
            ? 'No saved properties yet. The ones you certify will appear here.'
            : 'Nothing matches that.'}
        </p>
      )}

      {!loading && shown.length > 0 && (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: 280, overflowY: 'auto' }}>
          {shown.map((item) => (
            <li key={item.id ?? formatSiteAddress(item)}>
              <button
                type="button"
                onClick={() => { onPick(siteAddressToParts(item)); setOpen(false); }}
                style={{
                  display: 'block', width: '100%', textAlign: 'left',
                  padding: '9px 10px', border: 0, borderRadius: 8,
                  background: 'transparent', cursor: 'pointer', font: 'inherit',
                  color: 'inherit',
                }}
              >
                <span style={{ fontWeight: 600 }}>{formatSiteAddress(item)}</span>
                {item.tenant_name && (
                  <span className="gp-muted" style={{ display: 'block', fontSize: 13 }}>
                    {[item.tenant_title, item.tenant_name].filter(Boolean).join(' ')}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
