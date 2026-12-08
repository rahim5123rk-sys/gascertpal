import { useEffect, useState } from 'react';
import { NavLink, Outlet, useOutletContext } from 'react-router-dom';
import { supabase } from '../lib/supabase';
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
  { to: '/app', label: 'Diary', hint: 'Month view of scheduled work', end: true },
  { to: '/app/jobs', label: 'Jobs', hint: 'Everything on the books' },
  { to: '/app/documents', label: 'Certificates', hint: 'Gas records and reports' },
  { to: '/app/invoices', label: 'Invoices & quotes', hint: 'Raise and send' },
  { to: '/app/customers', label: 'Customers', hint: 'Your address book' },
  { to: '/app/team', label: 'Team & billing', hint: 'Worker seats and invoices' },
];

export default function PortalShell() {
  const context = useOutletContext();
  const [company, setCompany] = useState(null);
  const [companyLogo, setCompanyLogo] = useState(null);
  const [navOpen, setNavOpen] = useState(false);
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
          <img src="/logowebsite.png" alt="GasPilot" style={{ height: 24, width: 'auto', objectFit: 'contain' }} />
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
              <img
                src="/logowebsite.png"
                alt="GasPilot"
                style={{ height: 26, width: 'auto', objectFit: 'contain' }}
              />
              {/* The engineer's own branding, under ours. Their logo is what
                  goes on the documents their customers see, so showing it here
                  makes the portal feel like their business rather than ours. */}
              {(companyLogo || company) && (
                <div
                  className="flex items-center gap-2 mt-3 pt-3"
                  style={{ borderTop: '1px solid var(--gp-divider)' }}
                >
                  {companyLogo && (
                    <img
                      src={companyLogo}
                      alt=""
                      style={{ height: 22, maxWidth: 70, objectFit: 'contain' }}
                    />
                  )}
                  {company && (
                    <p className="text-xs gp-muted truncate" title={company}>{company}</p>
                  )}
                </div>
              )}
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
                    padding: '9px 12px',
                    // Active state is a filled surface, not just a colour, so
                    // it survives both themes and colour-blind readers.
                    background: isActive ? 'var(--gp-elevated)' : 'transparent',
                    color: isActive ? 'var(--gp-title)' : 'var(--gp-muted)',
                    fontWeight: isActive ? 600 : 500,
                    textDecoration: 'none',
                  })}
                >
                  <span className="block text-sm">{section.label}</span>
                  <span className="block text-[11px] gp-muted mt-0.5 leading-tight">
                    {section.hint}
                  </span>
                </NavLink>
              ))}
            </nav>

            <div
              className="mt-auto pt-5"
              style={{ borderTop: '1px solid var(--gp-divider)' }}
            >
              {profile?.display_name && (
                <p className="px-3 text-xs gp-muted truncate">{profile.display_name}</p>
              )}
              <button
                className="mt-1 w-full text-left rounded-lg px-3 py-2 text-sm gp-muted"
                onClick={() => supabase.auth.signOut().then(() => location.assign('/app/sign-in'))}
              >
                Sign out
              </button>
            </div>
          </div>
        </aside>

        <main className="min-w-0">
          <Outlet context={{ profile }} />
        </main>
      </div>
    </div>
  );
}
