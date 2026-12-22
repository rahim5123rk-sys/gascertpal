import { Routes, Route, Navigate } from 'react-router-dom'
import { lazy, Suspense } from 'react'
import Layout from './components/Layout'
import RouteBoundary from './components/RouteBoundary'
import './App.css'
import './portal/portal.css'

// Lazy loaded page components
const Home = lazy(() => import('./pages/Home'))
const About = lazy(() => import('./pages/About'))
const Privacy = lazy(() => import('./pages/Privacy'))
const Terms = lazy(() => import('./pages/Terms'))
const FeaturesPage = lazy(() => import('./pages/Features'))
const Legal = lazy(() => import('./pages/Legal'))
const Guides = lazy(() => import('./pages/guides/Guides'))
const GuideRecord = lazy(() => import('./pages/guides/LandlordGasSafetyRecord'))
const GuideRules = lazy(() => import('./pages/guides/LandlordGasSafetyRules'))
const Team = lazy(() => import('./pages/Team'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const XeroConnected = lazy(() => import('./pages/XeroConnected'))

// Portal — the Pro web app. Lazy so a marketing visitor never downloads it.
const PortalSignIn = lazy(() => import('./portal/SignIn'))
const RequireAuth = lazy(() => import('./portal/RequireAuth'))
const PortalShell = lazy(() => import('./portal/PortalShell'))
const PortalJobs = lazy(() => import('./portal/pages/Jobs'))
const PortalDiary = lazy(() => import('./portal/pages/Diary'))
const PortalDocuments = lazy(() => import('./portal/pages/DocumentList'))
const PortalCustomers = lazy(() => import('./portal/pages/Customers'))
const PortalCreate = lazy(() => import('./portal/pages/CreateDocument'))
const PortalGasForm = lazy(() => import('./portal/pages/CreateGasForm'))
const PortalView = lazy(() => import('./portal/pages/DocumentView'))
const PortalTeam = lazy(() => import('./portal/pages/Team'))
const PortalCreateJob = lazy(() => import('./portal/pages/CreateJob'))
const PortalNotFound = lazy(() => import('./portal/pages/NotFound'))
const PortalSettings = lazy(() => import('./portal/pages/Settings'))

// Simple loading indicator for suspense fallback
const PageLoader = () => (
  <div className="flex justify-center items-center min-h-[50vh]">
    <div className="w-8 h-8 border-4 border-[#1d1d1f] border-t-white rounded-full animate-spin"></div>
  </div>
)

function App() {
  return (
    <RouteBoundary>
      <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/features" element={<FeaturesPage />} />
          <Route path="/guides" element={<Guides />} />
          <Route path="/guides/landlord-gas-safety-record" element={<GuideRecord />} />
          <Route path="/guides/landlord-gas-safety-rules" element={<GuideRules />} />
          <Route path="/legal" element={<Legal />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/team" element={<Team />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/xero-connected" element={<XeroConnected />} />
        </Route>

        {/* Outside /app, an unknown address was blank too. Home is the honest
            destination for a marketing URL that no longer exists. */}
        <Route path="*" element={<Navigate to="/" replace />} />

        {/* Portal, outside <Layout>: it carries its own shell, and the
            marketing navbar and footer have no place in a work tool. */}
        <Route path="/app/sign-in" element={<PortalSignIn />} />
        <Route path="/app" element={<RequireAuth />}>
          <Route element={<PortalShell />}>
            <Route index element={<PortalDiary />} />
            <Route path="jobs" element={<PortalJobs />} />
            <Route path="documents" element={<PortalDocuments mode="gas" />} />
            <Route path="invoices" element={<PortalDocuments mode="billing" />} />
            <Route path="customers" element={<PortalCustomers />} />
            {/* The certificate routes sit above the generic ones: a static
                segment outranks a dynamic one in React Router, so new/cp12
                reaches the gas form rather than the invoice screen. */}
            <Route path="new/cp12" element={<PortalGasForm />} />
            <Route path="new/service-record" element={<PortalGasForm />} />
            <Route path="gas/:id/edit" element={<PortalGasForm />} />

            <Route path="new/:kind" element={<PortalCreate />} />
            <Route path="edit/:id" element={<PortalCreate />} />
            <Route path="documents/:id" element={<PortalView />} />
            <Route path="team" element={<PortalTeam />} />
            <Route path="settings" element={<PortalSettings />} />
            <Route path="jobs/new" element={<PortalCreateJob />} />
            <Route path="jobs/:id/edit" element={<PortalCreateJob />} />

            {/* Addresses a person — or something driving a browser — reaches
                for before finding the real one. Each is the URL you would
                guess from the sidebar label, so make them work rather than
                render an empty page. */}
            <Route path="invoices/new" element={<Navigate to="/app/new/invoice" replace />} />
            <Route path="invoices/create" element={<Navigate to="/app/new/invoice" replace />} />
            <Route path="invoice/new" element={<Navigate to="/app/new/invoice" replace />} />
            <Route path="quotes/new" element={<Navigate to="/app/new/quote" replace />} />
            <Route path="quote/new" element={<Navigate to="/app/new/quote" replace />} />
            <Route path="quotes" element={<Navigate to="/app/invoices" replace />} />
            <Route path="documents/new" element={<Navigate to="/app/new/invoice" replace />} />
            <Route path="certificates" element={<Navigate to="/app/documents" replace />} />
            <Route path="new-job" element={<Navigate to="/app/jobs/new" replace />} />
            <Route path="jobs/create" element={<Navigate to="/app/jobs/new" replace />} />
            <Route path="diary" element={<Navigate to="/app" replace />} />
            <Route path="calendar" element={<Navigate to="/app" replace />} />

            {/* Anything else inside the portal: say so, and list what exists. */}
            <Route path="*" element={<PortalNotFound />} />
          </Route>
        </Route>
      </Routes>
      </Suspense>
    </RouteBoundary>
  )
}

export default App
