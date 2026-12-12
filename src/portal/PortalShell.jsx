import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useOutletContext } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import PortalWordmark from './PortalWordmark';
import { resolveLogoUrl } from './lib/companyLogo';

/**
 * The portal frame.
 *
 * Laid out for a laptop on purpose. The phone app is a stack of screens you
 * push and pop, which is right for one thumb on a doorstep; on a desktop that
 * same shape wastes most of the window and hides everything behind a tap. A
 * fixed sidebar means every section is one click away and always visible, and
 * the content column gets the full width for the wide tables and the month
 * grid that are the reason to use the web version at all.
 */

const SECTIONS = [
  { to: '/app', label: 'Diary', end: true },
  { to: '/app/jobs', label: 'Jobs' },
  { to: '/app/documents', label: 'Certificates' },
  { to: '/app/invoices', label: 'Invoices & quotes' },
  { to: '/app/customers', label: 'Customers' },
  { to: '/app/settings', label: 'Settings' },
];

export default function PortalShell() {
  const context = useOutletContext();
  const [company, setCompany] = useState(null);
  const [companyLogo, setCompanyLogo] = useState(null);
  const [navOpen, setNavOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const profile = context?.profile ?? null;

  useEffect(() => {
    if (!profile?.company_id) return;
    let cancelled = false;
    supabase
      .from('companies')
      .select('name, logo_url')
      .eq('id', profile.company_id)
      .maybeSingle()
      .then(async ({ data }) => {
        if (cancelled) return;
        setCompany(data?.name ?? null);
        const url = await resolveLogoUrl(data?.logo_url);
        if (!cancelled) setCompanyLogo(url);
      });
    return () => { cancelled = true; };
  }, [profile?.company_id]);

  // Close the account menu when the next click lands outside it.
  useEffect(() => {
    if (!menuOpen) return;
    function onDown(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) setMenuOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  return (
    <div className="gp-portal">
      <div className="lg:grid lg:grid-cols-[244px_1fr]">
        {/* Narrow screens get a bar; the sidebar takes over from lg up. The
            portal is built for desktop, but it must not be unusable if
            somebody opens it on a tablet. */}
        <div
          className="lg:hidden flex items-center justify-between px-4 py-3"
          style={{ borderBottom: '1px solid var(--gp-divider)' }}
        >
          <PortalWordmark size="compact" />
          <button
            className="gp-btn gp-btn-ghost"
            style={{ padding: '6px 12px', fontSize: 14 }}
            onClick={() => setNavOpen(o => !o)}
            aria-expanded={navOpen}
          >
            {navOpen ? 'Close' : 'Menu'}
          </button>
        </div>

        <aside
          className={`${navOpen ? 'block' : 'hidden'} lg:block`}
          style={{ borderRight: '1px solid var(--gp-divider)' }}
        >
          <div className="p-4 lg:sticky lg:top-0 lg:h-screen flex flex-col">
            <div className="hidden lg:block px-2 mb-6">
              <PortalWordmark />
            </div>

            <nav className="space-y-1">
              {SECTIONS.map(section => (
                <NavLink
                  key={section.to}
                  to={section.to}
                  end={section.end}
                  style={({ isActive }) => ({
                    display: 'block',
                    borderRadius: 10,
                    padding: '8px 12px',
                    // Active state is a filled surface, not just a colour, so
                    // it survives both themes and colour-blind readers.
                    background: isActive ? 'var(--gp-elevated)' : 'transparent',
                    color: isActive ? 'var(--gp-title)' : 'var(--gp-muted)',
                    fontWeight: isActive ? 600 : 500,
                    textDecoration: 'none',
                  })}
                >
                  <span className="block text-sm">{section.label}</span>
                </NavLink>
              ))}
            </nav>


          </div>
        </aside>

        <main className="min-w-0">
          {/* The top bar a work tool is expected to have: whose account this
              is, on the right, where every other portal puts it. It used to
              sit at the bottom of the sidebar, which is where a product puts
              things it considers incidental. */}
          <header
            className="hidden lg:flex items-center justify-end gap-3 px-6 py-3"
            style={{ borderBottom: '1px solid var(--gp-divider)' }}
          >
            {(companyLogo || company) && (
              <div className="flex items-center gap-2 mr-1">
                {companyLogo && (
                  <img
                    src={companyLogo}
                    alt=""
                    style={{ height: 24, maxWidth: 80, objectFit: 'contain' }}
                  />
                )}
                {company && (
                  <span className="text-sm gp-title truncate" style={{ fontWeight: 600, maxWidth: 220 }}>
                    {company}
                  </span>
                )}
              </div>
            )}

            <div style={{ position: 'relative' }} ref={menuRef}>
              <button
                onClick={() => setMenuOpen(o => !o)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                title={profile?.display_name ?? 'Account'}
                className="gp-avatar"
              >
                {initialsOf(profile?.display_name)}
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="gp-card"
                  style={{
                    position: 'absolute', right: 0, top: 'calc(100% + 8px)',
                    minWidth: 220, padding: 6, zIndex: 40,
                  }}
                >
                  <div className="px-3 py-2">
                    <p className="text-sm gp-title truncate" style={{ fontWeight: 600 }}>
                      {profile?.display_name || 'Your account'}
                    </p>
                    {company && <p className="text-xs gp-muted truncate">{company}</p>}
                  </div>
                  <div style={{ borderTop: '1px solid var(--gp-divider)', margin: '4px 0' }} />
                  <NavLink to="/app/settings" className="gp-menu-item" onClick={() => setMenuOpen(false)}>
                    Settings
                  </NavLink>
                  <NavLink to="/app/team" className="gp-menu-item" onClick={() => setMenuOpen(false)}>
                    Team &amp; billing
                  </NavLink>
                  <div style={{ borderTop: '1px solid var(--gp-divider)', margin: '4px 0' }} />
                  <button
                    className="gp-menu-item"
                    onClick={() => supabase.auth.signOut().then(() => location.assign('/app/sign-in'))}
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </header>

          <Outlet context={{ profile }} />
        </main>
      </div>
    </div>
  );
}

/** Initials for the avatar, falling back to a single letter. */
function initialsOf(name) {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
