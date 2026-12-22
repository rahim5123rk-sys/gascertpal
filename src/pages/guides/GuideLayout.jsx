import { Link } from 'react-router-dom'
import SEO, { JsonLd } from '../../components/SEO'
import { APP_STORE_URL, SITE } from '../../lib/site'

export function Section({ title, children }) {
  return (
    <section className="mt-12">
      <h2 className="text-2xl font-bold text-[var(--fg)] mb-4">{title}</h2>
      <div className="space-y-4">{children}</div>
    </section>
  )
}

export function List({ items }) {
  return (
    <ul className="list-disc pl-5 space-y-2">
      {items.map(item => <li key={item}>{item}</li>)}
    </ul>
  )
}

const inlineLink = 'text-[var(--accent)] hover:underline'

export default function GuideLayout({ title, description, path, intro, sources, next, children }) {
  return (
    <article className="max-w-2xl mx-auto px-6 sm:px-8 pt-20 sm:pt-28 pb-24 text-[var(--fg-muted)] leading-relaxed">
      <SEO
        title={title}
        description={description}
        path={path}
        type="article"
        breadcrumbs={[
          { name: 'Home', path: '/' },
          { name: 'Guides', path: '/guides' },
          { name: title, path },
        ]}
      />
      <JsonLd data={{
        '@type': 'Article',
        headline: title,
        description,
        mainEntityOfPage: `${SITE}${path}`,
        author: { '@type': 'Organization', name: 'GasPilot', url: `${SITE}/` },
        publisher: { '@type': 'Organization', name: 'GasPilot', url: `${SITE}/` },
      }} />

      <Link to="/guides" className={`text-sm ${inlineLink}`}>Guides</Link>
      <h1 className="text-3xl sm:text-4xl font-bold text-[var(--fg)] mt-4 mb-6 leading-tight">{title}</h1>
      <p className="text-lg">{intro}</p>

      {children}

      <Section title="Sources">
        <ul className="list-disc pl-5 space-y-2">
          {sources.map(source => (
            <li key={source.url}><a href={source.url} className={inlineLink}>{source.name}</a></li>
          ))}
        </ul>
        <p className="text-sm">
          This guide is general information for Great Britain, not legal advice. Check the
          regulations or ask HSE if you are unsure.
        </p>
      </Section>

      <aside className="mt-14 rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-8">
        <h2 className="text-xl font-bold text-[var(--fg)] mb-2">For gas engineers</h2>
        <p className="mb-6">
          GasPilot lets you fill in a gas safety record on your phone and email it to the
          customer as a PDF. The Starter plan is free.
        </p>
        <a href={APP_STORE_URL} className="btn-primary">Get GasPilot on the App Store</a>
      </aside>

      <p className="mt-10">Next: <Link to={next.path} className={inlineLink}>{next.name}</Link></p>
    </article>
  )
}
