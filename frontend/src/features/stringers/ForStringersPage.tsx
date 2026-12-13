import SiteHeader from '../../components/layout/SiteHeader'
import { MarketplaceFooter } from '../../components/layout/MarketplaceLayout'
import './ForStringersPage.css'

export default function ForStringersPage() {
  return (
    <div className="marketplace workshop stringer-intro">
      <title>For stringers | Restringing.ie</title>
      <SiteHeader variant="marketplace" />
      <main id="main-content" tabIndex={-1} className="marketplace-container">
        <section className="stringer-intro-hero" aria-labelledby="stringer-intro-title">
          <div>
            <h1 id="stringer-intro-title">Take restringing bookings online</h1>
            <p>Give players a link where they can see what you charge and choose from the strings you stock. When a booking comes in, the racket details, strings and requested tension are already on the order.</p>
            <a className="stringer-start" href="/manage">Open stringer dashboard</a>
          </div>
          <img className="workshop-photo" src="/stringing-workbench.webp" width="1200" height="900" alt="" fetchPriority="high" />
        </section>

        <section className="stringer-intro-section" aria-labelledby="listing-title">
          <h2 id="listing-title">Set up your listing</h2>
          <p>Register your business from the dashboard. Add the sports you string for, set your labour prices and list the strings you have available. Once your listing is approved, local players can find it by town or Eircode.</p>
        </section>

        <section className="stringer-intro-section" aria-labelledby="orders-title">
          <h2 id="orders-title">Manage incoming rackets</h2>
          <p>Review and accept jobs from your dashboard. If a player leaves the tension for you to decide, you can message them from the order. Update the job as it moves through the workshop and share collection details when the racket is ready.</p>
        </section>

        <section className="stringer-intro-section stringer-locker" aria-labelledby="locker-title">
          <h2 id="locker-title">A planned locker trial</h2>
          <p>We’re planning a small trial at one indoor location. The idea is that a player books online and uses their phone to open an assigned locker for drop-off. The stringer collects the racket and returns it to a locker after the job. The player gets a message when it’s ready to collect.</p>
        </section>
      </main>
      <MarketplaceFooter />
    </div>
  )
}
