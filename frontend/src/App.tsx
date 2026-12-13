import AdminReviews from './features/reviews/AdminReviews'
import AdminApplications from './features/admin/Applications'
import { AdminAccess } from './features/admin/admin-navigation'
import { useState, type FormEvent } from 'react'
import './App.css'
import './Workshop.css'
import AccountProfile from './features/auth/AccountProfile'
import SignIn from './features/auth/SignIn'
import LegalPage from './features/legal/LegalPage'
import { LegalLinks } from './components/layout/MarketplaceLayout'
import BookingConfirmationPage from './features/compliance/BookingConfirmationPage'
import FinancialPage from './features/compliance/FinancialPage'
import CasesPage from './features/compliance/CasesPage'
import TraderPage from './features/compliance/TraderPage'
import PrivacyPage from './features/compliance/PrivacyPage'
import LegalAdministration from './features/compliance/LegalAdministration'
import SiteHeader from './components/layout/SiteHeader'
import SearchPage, { Directory } from './features/stringers/SearchPage'
import ForStringersPage from './features/stringers/ForStringersPage'
import ProfilePage from './features/stringers/ProfilePage'
import BookingPreview from './features/bookings/BookingPreview'
import Orders from './features/orders/Orders'
import Notifications from './features/tracking/Notifications'
import Management from './features/management/Management'
import Catalogue from './features/admin/Catalogue'
import { BrandLogo } from './components/ui/BrandLogo'

const steps = [
  { number: '01', title: 'Find your stringer', description: 'Search for trusted racket stringers in your area.' },
  { number: '02', title: 'Choose your setup', description: 'Compare strings, prices and restringing services.' },
  { number: '03', title: 'Get back on court', description: 'Book your restring and follow your order.' },
]

function Arrow() {
  return <span aria-hidden="true">→</span>
}

function App() {
  const [location, setLocation] = useState('')
  const [searchMessage, setSearchMessage] = useState('')

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!location.trim()) { setSearchMessage('Enter a town, city or Eircode to start your search.'); return }
    window.location.assign('/search?location=' + encodeURIComponent(location.trim()))
  }

  const pathname = window.location.pathname.replace(/\/$/, '')
  if(pathname==='/manage/financial')return <FinancialPage/>
  if(pathname==='/admin/financial')return <AdminAccess><FinancialPage admin /></AdminAccess>
  if(pathname==='/report-content')return <CasesPage publicNotice/>
  if(pathname==='/account/complaints')return <CasesPage/>
  if(pathname==='/admin/complaints')return <AdminAccess><CasesPage admin /></AdminAccess>
  if(pathname==='/manage/trader')return <TraderPage/>
  if(pathname==='/admin/traders')return <AdminAccess><TraderPage admin /></AdminAccess>
  if(pathname==='/account/privacy')return <PrivacyPage/>
  if(pathname==='/admin/privacy')return <AdminAccess><PrivacyPage admin /></AdminAccess>
  if(pathname==='/admin/legal')return <AdminAccess><LegalAdministration /></AdminAccess>
  if (pathname === '/account/profile') return <AccountProfile />
  if (pathname === '/signin') return <SignIn />
  if (pathname === '/privacy' || pathname === '/terms' || pathname === '/cookies' || pathname === '/cancellations' || pathname === '/contact') return <LegalPage page={pathname.slice(1) as 'privacy' | 'terms' | 'cookies' | 'cancellations' | 'contact'} />
  if (pathname === '/search') return <SearchPage />
  if (pathname === '/for-stringers') return <ForStringersPage />
  if (pathname === '/notifications') return <Notifications />
  if (pathname === '/orders') return <Orders />
  const confirmationMatch=pathname.match(/^\/orders\/([0-9a-fA-F-]{36})\/confirmation$/);if(confirmationMatch)return <BookingConfirmationPage id={confirmationMatch[1]}/>
  const orderMatch = pathname.match(/^\/orders\/([0-9a-fA-F-]{36})$/)
  if (orderMatch) return <Orders id={orderMatch[1]} />
  if (pathname === '/admin/catalogue') return <AdminAccess><Catalogue /></AdminAccess>
  if (pathname === '/admin/reviews') return <AdminAccess><AdminReviews /></AdminAccess>
  if (pathname === '/admin') return <AdminAccess><AdminApplications /></AdminAccess>
  if (pathname === '/manage') return <Management />
  const bookingMatch = pathname.match(/^\/stringers\/([0-9a-fA-F-]{36})\/book$/)
  if (bookingMatch) return <BookingPreview id={bookingMatch[1]} />
  const profileMatch = pathname.match(/^\/stringers\/([0-9a-fA-F-]{36})$/)
  if (profileMatch) return <ProfilePage id={profileMatch[1]} />
  if (pathname !== '' && pathname !== '/') return <><SiteHeader /><main id="main-content" tabIndex={-1} className="not-found"><h1>Page not found</h1><p>We couldn't find that page.</p><a href="/">← Back to homepage</a></main></>

  return (
    <div className="workshop workshop-home">
      <SiteHeader />

      <main id="main-content" tabIndex={-1}>
        <section className="hero-section">
          <div className="container hero-layout">
            <div className="hero-copy">
              <h1>Find your local<br /><em>racket stringer.</em></h1>
              <p className="hero-lead">Compare strings, prices and turnaround for your next restring.</p>
            </div>
            <img className="workshop-photo" src="/stringing-workbench.webp" width="1200" height="900" alt="" fetchPriority="high" />
          </div>
        </section>

        <div className="workshop-search-band">
          <form className="container search-form" onSubmit={handleSearch}>
            <label className="search-label" htmlFor="location">Town or Eircode</label>
            <div className="search-controls">
              <input id="location" type="search" placeholder="Try Carrickmines or D18" value={location} onChange={(event) => setLocation(event.target.value)} />
              <button type="submit">Search <Arrow /></button>
            </div>
            {searchMessage && <p className="search-message" role="status">{searchMessage}</p>}
          </form>
        </div>

        <Directory embedded />

        <section id="how-it-works" className="section steps-section">
          <div className="container">
            <div className="section-heading">
              <div><h2>How it works</h2></div>
            </div>
            <div className="steps-grid">
              {steps.map((step) => <article className="step-card" key={step.number}><span className="step-number">{step.number}</span><h3>{step.title}</h3><p>{step.description}</p></article>)}
            </div>
          </div>
        </section>

        <section id="why-restring" className="feature-section">
          <div className="container feature-grid">
            <h2>Why restring?</h2>
            <div className="feature-content">
              <p>Fresh strings change how your racket feels. We’re making quality restringing easier to discover, compare and book — without the hassle.</p>
              <a className="text-link" href="/search">Explore the marketplace <Arrow /></a>
            </div>
          </div>
        </section>

        <section id="for-stringers" className="stringers-section">
          <div className="container stringers-inner">
            <h2>For stringers</h2>
            <div><p>List your services and prices so players can book a restring with you online.</p><a href="/for-stringers" className="button-light">See how it works for stringers</a></div>
          </div>
        </section>

      </main>

      <footer className="site-footer"><div className="container footer-inner"><BrandLogo /><span>© {new Date().getFullYear()} Restringing.ie</span><LegalLinks /></div></footer>
    </div>
  )
}

export default App
