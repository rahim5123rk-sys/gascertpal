/**
 * GasPilot for web.
 *
 * One component rather than markup repeated in the sidebar, the narrow-screen
 * bar and the sign-in page, because a wordmark that exists three times drifts —
 * which is exactly what happened to the gas forms' section headings.
 *
 * The alignment is the fiddly part. The first attempt nested the logo and the
 * name in their own centre-aligned box, so the outer baseline rule aligned
 * "for web" to the bottom of that box rather than to the name's own baseline,
 * and it sat visibly low. All three are now siblings of one baseline-aligned
 * row, with only the logo opted out to centre — so the two pieces of text
 * share a real baseline and need no nudging.
 */
export default function PortalWordmark({ size = 'full' }) {
  const compact = size === 'compact';

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'baseline',
        gap: 8,
        lineHeight: 1,
      }}
    >
      <img
        src="/logowebsite.png"
        alt="GasPilot"
        style={{
          height: compact ? 24 : 28,
          width: 'auto',
          objectFit: 'contain',
          // The only thing that should not sit on the baseline.
          alignSelf: 'center',
        }}
      />

      <span
        className="font-display font-bold tracking-tight"
        style={{ color: 'var(--gp-title)', fontSize: compact ? 19 : 21 }}
      >
        GasPilot
      </span>

      <span
        style={{
          fontFamily: "'Switzer', system-ui, sans-serif",
          fontWeight: 300,
          fontSize: compact ? 11.5 : 12.5,
          letterSpacing: '0.14em',
          color: 'var(--gp-accent)',
          whiteSpace: 'nowrap',
        }}
      >
        for&nbsp;web
      </span>
    </span>
  );
}
