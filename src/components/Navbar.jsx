import { useState, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'

export default function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const location = useLocation()
  const isHome = location.pathname === '/'
  // null = not yet known, so neither a Sign in button nor an avatar flashes
  // before we know which is right.
  const [session, setSession] = useState(null)
  const [checked, setChecked] = useState(false)
  const [initials, setInitials] = useState('')

  useEffect(() => {
    let cancelled = false
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return
      setSession(data.session ?? null)
      setChecked(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s)
      setChecked(true)
    })
    return () => { cancelled = true; sub?.subscription?.unsubscribe?.() }
  }, [])

  // Initials from the profile's display name, falling back to the email, so
  // the avatar is recognisably theirs rather than a generic glyph.
  useEffect(() => {
    if (!session?.user) { setInitials(''); return }
    let cancelled = false
    supabase
      .from('profiles')
      .select('display_name')
      .eq('id', session.user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return
        const source = data?.display_name || session.user.email || ''
        const parts = String(source).trim().split(/[\s@._-]+/).filter(Boolean)
        const letters = parts.length >= 2
          ? parts[0][0] + parts[1][0]
          : (parts[0] ?? '?').slice(0, 2)
        setInitials(letters.toUpperCase())
      })
    return () => { cancelled = true }
  }, [session?.user?.id])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <nav className={`sticky top-0 left-0 right-0 z-100 transition-all duration-300 ${
      scrolled
        ? 'bg-[var(--bg-base)]/90 backdrop-blur-xl border-b border-[var(--border)]'
        : 'bg-transparent'
    }`}>
      <div className="max-w-5xl mx-auto px-6 sm:px-8">
        <div className="flex items-center justify-between h-16 sm:h-20">

          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 group shrink-0">
            <img src="/logowebsite.png" alt="GasPilot" className="h-7 w-auto object-contain" />
            <span className="font-display text-[22px] font-bold text-[var(--fg)] tracking-tight">
              GasPilot
            </span>
          </Link>

          {/* Desktop */}
          <div className="hidden md:flex items-center gap-6">
            <Link to="/features" className="text-[var(--fg-muted)] hover:text-[var(--fg)] text-[13px] font-medium transition-colors">Features</Link>
            <Link to="/about" className="text-[var(--fg-muted)] hover:text-[var(--fg)] text-[13px] font-medium transition-colors">About</Link>
            {!checked ? (
              // Reserve the space so the row does not jump when it resolves.
              <span className="w-8 h-8" aria-hidden="true" />
            ) : session ? (
              <Link
                to="/app"
                title="Open GasPilot"
                aria-label="Open GasPilot"
                className="w-8 h-8 rounded-full border border-[var(--border)] bg-[var(--bg-surface)] flex items-center justify-center text-[11px] font-semibold text-[var(--fg)] hover:border-[var(--border-hover)] transition-colors"
              >
                {initials || (
                  <svg aria-hidden="true" className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16 20v-1a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v1" />
                    <circle cx="10" cy="7" r="3" />
                  </svg>
                )}
              </Link>
            ) : null}

            {/* The web app, named as its own thing beside the download.
                "Sign in" said nothing about what you would be signing in to —
                an engineer had no way of knowing GasPilot runs in a browser at
                all, which is the one fact this button exists to carry. The
                thin accented "for web" matches the portal's own wordmark —
                which it only could once the site had an accent to match. It
                was grey while the marketing palette was monochrome. */}
            <Link
              to="/app"
              className="rounded-full border border-[var(--border)] px-4 py-1.5 text-[13px] text-[var(--fg)] hover:border-[var(--border-hover)] hover:bg-[var(--bg-surface)] transition-colors whitespace-nowrap"
            >
              <span className="font-semibold">GasPilot</span>
              <span
                className="ml-1.5 font-light tracking-[0.12em] text-[11px] text-[var(--accent)]"
                style={{ fontFamily: "'Switzer', system-ui, sans-serif" }}
              >
                for&nbsp;web
              </span>
            </Link>

            <a href={isHome ? '#download' : '/#download'} className="btn-primary btn-sm">
              Download
            </a>
          </div>

          {/* Mobile */}
          <button
            className="md:hidden p-2 rounded-lg text-[var(--fg-muted)] hover:text-[var(--fg)] transition-colors"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle menu"
          >
            <svg aria-hidden="true" className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
              {menuOpen
                ? <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                : <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />}
            </svg>
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      <div className={`md:hidden overflow-hidden transition-all duration-300 ${menuOpen ? 'max-h-64 opacity-100' : 'max-h-0 opacity-0'}`}>
        <div className="bg-[var(--bg-surface)] border-t border-[var(--border)] px-6 py-4 flex flex-col gap-3">
          <Link to="/" className="text-[var(--fg-muted)] hover:text-[var(--fg)] text-sm font-medium" onClick={() => setMenuOpen(false)}>Home</Link>
          <Link to="/features" className="text-[var(--fg-muted)] hover:text-[var(--fg)] text-sm font-medium" onClick={() => setMenuOpen(false)}>Features</Link>
          <Link to="/about" className="text-[var(--fg-muted)] hover:text-[var(--fg)] text-sm font-medium" onClick={() => setMenuOpen(false)}>About</Link>
          <Link
            to="/app"
            className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--fg)] text-center"
            onClick={() => setMenuOpen(false)}
          >
            {session ? 'Open GasPilot for web' : 'GasPilot for web'}
          </Link>
          <a href={isHome ? '#download' : '/#download'} className="btn-primary btn-sm w-full text-center" onClick={() => setMenuOpen(false)}>
            Download
          </a>
        </div>
      </div>
    </nav>
  )
}
