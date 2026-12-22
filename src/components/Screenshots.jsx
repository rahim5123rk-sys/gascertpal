import { useState } from 'react'
import { useInView } from '../hooks/useInView'

const screens = [
  { src: '/screens/dashboard.webp', label: 'Dashboard', desc: 'Your schedule, quick actions and upcoming renewals - everything at a glance.' },
  { src: '/screens/calendar.webp', label: 'Calendar', desc: 'View your week, day or month. Track every job and never miss an appointment.' },
  { src: '/screens/forms.webp', label: 'Gas Forms', desc: 'Gas safety certificates, warning notices, service records and more in minutes.' },
  { src: '/screens/gas-cert.webp', label: 'Gas Certificate', desc: 'Professional landlord gas safety records with automatic renewal reminders.' },
  { src: '/screens/tools.webp', label: 'Tools', desc: 'Gas rate calculator, ventilation sizing, water hardness lookup and boiler manuals.' },
  { src: '/screens/jobs.webp', label: 'Jobs', desc: 'Manage your whole team\'s active and completed jobs from one screen.' },
]

export default function Screenshots() {
  const [active, setActive] = useState(0)
  const [ref, inView] = useInView()

  return (
    <section id="screenshots" className="py-28 sm:py-36 lg:py-44 border-t border-[var(--border)]">
      <div className="max-w-6xl mx-auto px-6 sm:px-8" ref={ref}>

        {/* Header */}
        <div className="text-center mb-16 sm:mb-20">
          <p className="text-[var(--fg-dim)] text-xs font-medium uppercase tracking-widest mb-5">App Preview</p>
          <h2 className={`text-3xl sm:text-[2.75rem] font-bold text-[var(--fg)] mb-6 leading-tight ${inView ? 'opacity-0 animate-fade-up' : 'opacity-0'}`}>
            See it in action
          </h2>
          <p className={`text-[var(--fg-muted)] max-w-lg mx-auto text-base sm:text-lg leading-relaxed ${inView ? 'opacity-0 animate-fade-up animation-delay-100' : 'opacity-0'}`}>
            If you can use WhatsApp, you can use GasPilot. No training, no manuals.
          </p>
        </div>

        <div className={`flex flex-col lg:flex-row items-center gap-16 lg:gap-20 ${inView ? 'opacity-0 animate-fade-up animation-delay-150' : 'opacity-0'}`}>

          {/* Phone mockup - bigger */}
          <div className="flex-shrink-0 w-64 sm:w-72 lg:w-80">
            <div className="relative">
              <div className="relative bg-[var(--bg-elevated)] rounded-[2.5rem] p-2.5 ring-1 ring-[var(--border)]">
                <div className="absolute top-5 left-1/2 -translate-x-1/2 w-20 h-5 bg-black rounded-full z-10" />
                <div className="rounded-[2rem] overflow-hidden bg-white">
                  <img
                    key={active}
                    src={screens[active].src}
                    alt={`GasPilot ${screens[active].label} screen`}
                    className="w-full h-auto block"
                    loading="lazy"
                    width="720"
                    height="1564"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Tab list - bigger text, more spacing */}
          <div className="flex-1 w-full">
            <div className="flex flex-col gap-3">
              {screens.map((s, i) => (
                <button
                  key={s.label}
                  onClick={() => setActive(i)}
                  className={`text-left px-6 py-5 rounded-2xl border transition-all duration-200 cursor-pointer ${
                    active === i
                      ? 'border-[var(--border-accent)] bg-[var(--bg-elevated)]'
                      : 'border-transparent hover:border-[var(--border)] hover:bg-[var(--bg-elevated)]'
                  }`}
                >
                  <p className={`text-base font-semibold mb-1.5 ${active === i ? 'text-[var(--fg)]' : 'text-[var(--fg-muted)]'}`}>
                    {s.label}
                  </p>
                  <p className={`text-sm leading-relaxed ${active === i ? 'text-[var(--fg-muted)]' : 'text-[var(--fg-dim)]'}`}>
                    {s.desc}
                  </p>
                </button>
              ))}
            </div>
          </div>

        </div>
      </div>
    </section>
  )
}
