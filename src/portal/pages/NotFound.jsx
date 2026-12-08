import { Link, useLocation } from 'react-router-dom';

/**
 * What a wrong URL inside the portal shows.
 *
 * Previously it showed nothing. React Router renders null when no route
 * matches, so a mistyped or guessed address produced a completely empty page —
 * no message, no error, nothing in the DOM to read. A person assumes the site
 * is broken; something driving the browser from outside has no way to tell the
 * difference between "this address is wrong" and "this app is dead".
 *
 * So this page names the address that failed and lists every real destination
 * as a link. A wrong guess becomes a directory instead of a dead end.
 */
const DESTINATIONS = [
  { to: '/app', label: 'Diary', note: 'Month view, drag to reschedule' },
  { to: '/app/jobs', label: 'Jobs', note: 'Every job, searchable' },
  { to: '/app/jobs/new', label: 'Book a job', note: 'Title, customer, date' },
  { to: '/app/invoices', label: 'Invoices & quotes', note: 'All billing documents' },
  { to: '/app/new/invoice', label: 'New invoice', note: 'Raise and send an invoice' },
  { to: '/app/new/quote', label: 'New quote', note: 'Raise and send a quote' },
  { to: '/app/documents', label: 'Certificates', note: 'Gas safety records and forms' },
  { to: '/app/customers', label: 'Customers', note: 'Addresses and contact details' },
  { to: '/app/team', label: 'Team & billing', note: 'Workers, seats and your plan' },
];

export default function NotFound() {
  const location = useLocation();

  return (
    <div className="p-6 max-w-[800px] mx-auto">
      <h1 className="gp-h1">That page doesn't exist</h1>
      <p className="text-sm gp-muted mt-1.5" role="status">
        Nothing in GasPilot lives at{' '}
        <code style={{ fontFamily: 'ui-monospace, monospace' }}>{location.pathname}</code>.
        Everything the portal can do is below.
      </p>

      <div className="gp-card mt-5 overflow-hidden">
        {DESTINATIONS.map((item, index) => (
          <Link
            key={item.to}
            to={item.to}
            className="flex items-baseline justify-between gap-4 px-4 py-3"
            style={{
              textDecoration: 'none',
              borderTop: index === 0 ? 'none' : '1px solid var(--gp-divider)',
            }}
          >
            <span className="gp-title text-sm" style={{ fontWeight: 600 }}>{item.label}</span>
            <span className="text-xs gp-muted" style={{ textAlign: 'right' }}>{item.note}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
