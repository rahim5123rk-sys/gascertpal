import { Link } from 'react-router-dom'
import SEO from '../../components/SEO'

const guides = [
  {
    path: '/guides/landlord-gas-safety-record',
    title: 'What is a landlord gas safety record?',
    summary: 'What it must include, who gets a copy and how long to keep it.',
  },
  {
    path: '/guides/landlord-gas-safety-rules',
    title: 'Landlord gas safety rules',
    summary: 'When checks are due, how to renew early and what to do about access.',
  },
]

export default function Guides() {
  return (
    <div className="max-w-2xl mx-auto px-6 sm:px-8 pt-20 sm:pt-28 pb-24">
      <SEO
        title="Gas Safety Guides for Engineers and Landlords"
        description="Plain-English guides to landlord gas safety records and checks in Great Britain, with links to the regulations and HSE guidance."
        path="/guides"
        breadcrumbs={[{ name: 'Home', path: '/' }, { name: 'Guides', path: '/guides' }]}
      />
      <h1 className="text-3xl sm:text-4xl font-bold text-[var(--fg)] mb-10 leading-tight">
        Gas safety guides
      </h1>
      <div className="flex flex-col gap-4">
        {guides.map(guide => (
          <Link
            key={guide.path}
            to={guide.path}
            className="block rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-6 sm:p-8 hover:border-[var(--border-hover)] transition-colors"
          >
            <h2 className="text-xl font-bold text-[var(--fg)] mb-2">{guide.title}</h2>
            <p className="text-[var(--fg-muted)]">{guide.summary}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
