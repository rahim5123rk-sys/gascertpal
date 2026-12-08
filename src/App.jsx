import { Routes, Route } from 'react-router-dom'
import { lazy, Suspense } from 'react'
import Layout from './components/Layout'
import './App.css'
import './portal/portal.css'

// Lazy loaded page components
const Home = lazy(() => import('./pages/Home'))
const About = lazy(() => import('./pages/About'))
const Privacy = lazy(() => import('./pages/Privacy'))
const Terms = lazy(() => import('./pages/Terms'))
const FeaturesPage = lazy(() => import('./pages/Features'))
const Legal = lazy(() => import('./pages/Legal'))
const Team = lazy(() => import('./pages/Team'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const XeroConnected = lazy(() => import('./pages/XeroConnected'))

// Portal — the Pro web app. Lazy so a marketing visitor never downloads it.
const PortalSignIn = lazy(() => import('./portal/SignIn'))
const RequireAuth = lazy(() => import('./portal/RequireAuth'))
const PortalShell = lazy(() => import('./portal/PortalShell'))
const PortalJobs = lazy(() => import('./portal/pages/Jobs'))
const ComingSoon = lazy(() => import('./portal/pages/ComingSoon'))

// Simple loading indicator for suspense fallback
const PageLoader = () => (
  <div className="flex justify-center items-center min-h-[50vh]">
    <div className="w-8 h-8 border-4 border-[#1d1d1f] border-t-white rounded-full animate-spin"></div>
  </div>
)

function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/features" element={<FeaturesPage />} />
          <Route path="/legal" element={<Legal />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/team" element={<Team />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/xero-connected" element={<XeroConnected />} />
        </Route>

        {/* Portal, outside <Layout>: it carries its own shell, and the
            marketing navbar and footer have no place in a work tool. */}
        <Route path="/app/sign-in" element={<PortalSignIn />} />
        <Route path="/app" element={<RequireAuth />}>
          <Route element={<PortalShell />}>
            <Route
              index
              element={
                <ComingSoon
                  title="Diary"
                  blurb="A month grid of your scheduled work — the view a laptop is actually better at than a phone, where you can see a whole month at once instead of scrolling a list."
                  nextUp={[
                    'Month grid with jobs on their scheduled day',
                    'Drag a job to reschedule it',
                    'Week and day views for a busy run',
                  ]}
                />
              }
            />
            <Route path="jobs" element={<PortalJobs />} />
            <Route
              path="documents"
              element={
                <ComingSoon
                  title="Certificates"
                  blurb="View and re-send every gas record, service record and report you have issued. Filling in the forms stays in the app, where you are standing next to the appliance."
                  nextUp={[
                    'Searchable list of all certificates',
                    'Open and print any document',
                    'Re-send to a customer',
                  ]}
                />
              }
            />
            <Route
              path="invoices"
              element={
                <ComingSoon
                  title="Invoices & quotes"
                  blurb="Raise invoices and quotes with a keyboard: tab between quantity and price, Enter for a new line. The arithmetic is shared with the app, so a web invoice and a phone invoice total identically."
                  nextUp={[
                    'Keyboard-first line-item entry',
                    'Print or save as PDF from the same template the app uses',
                    'Send to a customer',
                  ]}
                />
              }
            />
            <Route
              path="customers"
              element={
                <ComingSoon
                  title="Customers"
                  blurb="Your address book, with every job and document for each customer in one place."
                  nextUp={[
                    'Searchable customer list',
                    'Everything you have raised for a customer',
                  ]}
                />
              }
            />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  )
}

export default App
