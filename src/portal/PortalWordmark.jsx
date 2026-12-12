/**
 * GasPilot for web.
 *
 * One component rather than markup repeated in the sidebar and the narrow-screen
 * bar, because a wordmark that exists twice drifts — which is exactly what
 * happened to the section headings on the gas forms.
 *
 * The composition is the point: the name in the display face at full weight,
 * and "for web" in Switzer 300 — a weight added to the font load for this,
 * since nothing lighter than 400 was being fetched. Thin, letter-spaced and
 * muted, it reads as an edition of the product rather than a second brand, and
 * it tells an engineer which GasPilot they are looking at without a sentence.
 */
export default function PortalWordmark({ size = 'full' }) {
  const compact = size === 'compact';

  return (
    <span className="flex items-baseline gap-2" style={{ lineHeight: 1 }}>
      <span className="flex items-center gap-2">
        <img
          src="/logowebsite.png"
          alt="GasPilot"
          className={compact ? 'h-6 w-auto object-contain' : 'h-7 w-auto object-contain'}
          style={{ alignSelf: 'center' }}
        />
        <span
          className="font-display font-bold tracking-tight"
          style={{ color: 'var(--gp-title)', fontSize: compact ? 19 : 21 }}
        >
          GasPilot
        </span>
      </span>

      <span
        style={{
          fontFamily: "'Switzer', system-ui, sans-serif",
          fontWeight: 300,
          fontSize: compact ? 11.5 : 12.5,
          letterSpacing: '0.14em',
          color: 'var(--gp-muted)',
          // Sits on the wordmark's baseline rather than its box, so the two
          // halves read as one lockup instead of two stacked things.
          position: 'relative',
          top: compact ? -1 : -1.5,
          whiteSpace: 'nowrap',
        }}
      >
        for&nbsp;web
      </span>
    </span>
  );
}
