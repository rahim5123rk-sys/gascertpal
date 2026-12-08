/**
 * An honest placeholder for the sections still being built.
 *
 * Deliberately not a fake empty state: showing an empty diary or an empty
 * invoice list would read as "you have no work", which is a lie about the
 * user's data rather than a statement about the software.
 */
export default function ComingSoon({ title, blurb, nextUp }) {
  return (
    <div className="p-6 max-w-[900px] mx-auto">
      <h1 className="gp-h1">{title}</h1>
      <div className="gp-card p-6 mt-4">
        <p className="text-sm" style={{ color: 'var(--gp-body)' }}>{blurb}</p>
        {nextUp && (
          <>
            <p className="gp-label mt-5 mb-2">Being built</p>
            <ul className="text-sm space-y-1.5" style={{ color: 'var(--gp-body)' }}>
              {nextUp.map(item => (
                <li key={item} className="flex gap-2">
                  <span className="gp-muted">·</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="text-sm gp-muted mt-5">
          Everything here is already in the app on your phone — this is about
          making it workable on a full-size screen, not about new data.
        </p>
      </div>
    </div>
  );
}
