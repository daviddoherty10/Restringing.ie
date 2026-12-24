import AdminReviews from './features/reviews/AdminReviews'
import AdminApplications from './features/admin/Applications'
import { AdminAccess } from './features/admin/admin-navigation'
import './App.css'
import './Workshop.css'
import AccountProfile from './features/auth/AccountProfile'
import SignIn from './features/auth/SignIn'
import LegalPage from './features/legal/LegalPage'
import HomePage from './features/home/HomePage'
import BookingConfirmationPage from './features/compliance/BookingConfirmationPage'
import FinancialPage from './features/compliance/FinancialPage'
import CasesPage from './features/compliance/CasesPage'
import TraderPage from './features/compliance/TraderPage'
import PrivacyPage from './features/compliance/PrivacyPage'
import LegalAdministration from './features/compliance/LegalAdministration'
import SiteHeader from './components/layout/SiteHeader'
import SearchPage from './features/stringers/SearchPage'
import ForStringersPage from './features/stringers/ForStringersPage'
import ProfilePage from './features/stringers/ProfilePage'
import BookingPreview from './features/bookings/BookingPreview'
import Orders from './features/orders/Orders'
import Notifications from './features/tracking/Notifications'
import Management from './features/management/Management'
import Catalogue from './features/admin/Catalogue'

function App() {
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

  return <HomePage />
}

export default App
