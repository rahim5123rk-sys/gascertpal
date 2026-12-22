import SEO, { JsonLd } from '../components/SEO'
import { APP_STORE_URL, SITE } from '../lib/site'
import Hero from '../components/Hero'
import Features from '../components/Features'
import Screenshots from '../components/Screenshots'
import HowItWorks from '../components/HowItWorks'
import Reviews from '../components/Reviews'
import Download from '../components/Download'
import FAQ from '../components/FAQ'
import CTA from '../components/CTA'

// No aggregateRating: Google requires it to match real, visible ratings.
const appSchema = {
  '@type': 'SoftwareApplication',
  name: 'GasPilot',
  operatingSystem: 'iOS',
  applicationCategory: 'BusinessApplication',
  description: 'App for Gas Safe registered engineers. Create gas safety records, send invoices and quotes, and manage jobs and customers.',
  url: `${SITE}/`,
  downloadUrl: APP_STORE_URL,
  screenshot: `${SITE}/screens/dashboard.webp`,
  offers: [
    { '@type': 'Offer', name: 'Starter', price: '0', priceCurrency: 'GBP' },
    { '@type': 'Offer', name: 'Pro monthly', price: '20.00', priceCurrency: 'GBP' },
    { '@type': 'Offer', name: 'Pro annual', price: '179.99', priceCurrency: 'GBP' },
  ],
}

export default function Home() {
  return (
    <>
      <SEO
        title="GasPilot | Gas Safety Certificate App for Gas Engineers UK"
        description="Create gas safety certificates on your phone, send invoices and quotes, and manage jobs. Built for Gas Safe engineers. Free Starter plan on iPhone."
        path="/"
      />
      <JsonLd data={{ '@type': 'WebSite', name: 'GasPilot', url: `${SITE}/` }} />
      <JsonLd data={appSchema} />
      <Hero />
      <Features />
      <Screenshots />
      <HowItWorks />
      <Reviews />
      <Download />
      <FAQ />
      <CTA />
    </>
  )
}
