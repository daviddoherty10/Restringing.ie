import { useState } from 'react'
import { LegalLinks } from '../../components/layout/MarketplaceLayout'
import SiteHeader from '../../components/layout/SiteHeader'
import { BrandLogo } from '../../components/ui/BrandLogo'
import { Directory, type Sport } from '../stringers/SearchPage'
import './HomePage.css'

const steps = [
  ['Find a stringer', 'Choose your sport and search by town or Eircode. Check where you’ll drop off your racket and what the stringer charges.'],
  ['Choose your strings', 'Pick from the strings in stock or bring your own if your stringer accepts them. If you’re unsure about tension, you can leave it to your stringer.'],
  ['Drop off your racket', 'Follow the drop-off details in your booking. You can track the job online and see when your racket is ready to collect.'],
]

const sports = [
  { value: '', label: 'All sports', icon: null },
  { value: 'tennis', label: 'Tennis', icon: <><circle cx="12" cy="12" r="10"/><path d="M2.5 9C10 10 14 6 14 2.3M21.5 15C14 14 10 18 10 21.7"/></> },
  { value: 'badminton', label: 'Badminton', icon: <path d="M4 14L10 20L22 11L20 8L21 5L19 3L16 4L13 2ZM4 14A4.25 4.25 0 0 0 10 20M6 16L16 4M8 18L20 8"/> },
  { value: 'squash', label: 'Squash', icon: <><circle cx="12" cy="12" r="10"/><circle cx="10" cy="10" r=".75"/><circle cx="14" cy="8" r=".75"/></> },
] as const

function Arrow() {
  return <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 12H21M14 5L21 12L14 19"/></svg>
}

export default function HomePage() {
  const [sport, setSport] = useState<Sport>('')

  return <div className="workshop workshop-home">
    <SiteHeader />
    <main id="main-content" tabIndex={-1}>
      <section className="home-hero">
        <div className="home-wrap">
          <div className="home-copy">
            <h1>Fresh strings.<br /><em>Just up the road.</em></h1>
            <p>Find a local racket stringer in Ireland, compare prices and book your next restring.</p>
            <form action="/search" role="search">
              <div className="home-sports" role="group" aria-label="Filter by sport">
                {sports.map(({ value, label, icon }) =>
                  <button type="button" key={value} aria-pressed={sport === value} onClick={() => setSport(value)}>
                    {icon && <svg aria-hidden="true" viewBox="0 0 24 24">{icon}</svg>}
                    {label}
                  </button>
                )}
              </div>
              <div className="home-field">
                <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20 10C20 15 12 22 12 22S4 15 4 10A8 8 0 1 1 20 10Z"/><circle cx="12" cy="10" r="2.7"/></svg>
                <input id="location" type="search" name="location" aria-label="Town or Eircode" placeholder="Town or Eircode" />
                {sport && <input type="hidden" name="sport" value={sport} />}
                <button type="submit"><span className="home-wide">Find a stringer</span><span className="home-small">Search</span><Arrow /></button>
              </div>
            </form>
          </div>
        </div>
        <img className="home-art" width="1536" height="1024" alt="" src="/restring-in-progress.webp" fetchPriority="high" />
      </section>

      <Directory embedded key={sport} initialSport={sport} />

      <section id="how-it-works" className="home-steps">
        <div className="home-wrap home-split">
          <h2>How it works</h2>
          <ol>{steps.map(([title, copy]) =>
            <li key={title}><h3>{title}</h3><p>{copy}</p></li>
          )}</ol>
        </div>
      </section>

      <section id="why-restring" className="home-wrap home-why">
        <img className="workshop-photo" src="/stringing-workbench.webp" width="1200" height="900" alt="A racket on a stringing machine" loading="lazy" />
        <div>
          <h2>Why restring?</h2>
          <p>Strings can lose tension long before they snap. If your usual shots feel different, tell your stringer what’s changed and ask which setup might suit you.</p>
          <a className="home-link" href="#location">Find a stringer <Arrow /></a>
        </div>
      </section>

      <section id="for-stringers" className="home-stringers">
        <div className="home-wrap home-split">
          <h2>String rackets?</h2>
          <div>
            <p>Show local players which strings you stock, what you charge and where to drop off a racket.</p>
            <a className="home-link" href="/for-stringers">See how it works for stringers <Arrow /></a>
          </div>
        </div>
      </section>
    </main>
    <footer className="site-footer"><div className="home-wrap footer-inner"><BrandLogo /><span>© {new Date().getFullYear()} Restringing.ie</span><LegalLinks /></div></footer>
  </div>
}
