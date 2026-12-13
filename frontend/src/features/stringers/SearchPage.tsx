import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { marketplaceAPI, MarketplaceError, type Service, type Stringer } from '../../lib/marketplace-api'
import { MarketplaceHeader, MarketplaceFooter } from '../../components/layout/MarketplaceLayout'
import ListingContact from './ListingContact'
import './SearchPage.css'
type Sport = '' | 'tennis' | 'badminton' | 'squash'
export default function SearchPage() {
  const hasQuery = new URLSearchParams(window.location.search).has('location')
  return <div className="marketplace workshop-search"><MarketplaceHeader backHref={hasQuery ? '/search' : '/'} backLabel={hasQuery ? 'All stringers' : 'Back to home'} />
    <main id="main-content" tabIndex={-1}><Directory /></main><MarketplaceFooter />
  </div>
}

export function Directory({embedded = false}: {embedded?: boolean}) {
  const initial = embedded ? '' : new URLSearchParams(window.location.search).get('location') ?? ''
  const [input,setInput] = useState(initial)
  const [q,setQ] = useState(initial)
  const [county,setCounty] = useState('')
  const [sport,setSport] = useState<Sport>('')
  const [page,setPage] = useState(1)
  const [items,setItems] = useState<Stringer[]>([])
  const [total,setTotal] = useState(0)
  const [loading,setLoading] = useState(true)
  const [error,setError] = useState('')
  const [retry,setRetry] = useState(0)
  const seq = useRef(0)
  const locationField = useRef<HTMLInputElement>(null)
  const resultsHeading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const query = input.trim()
    if (query === q) return
    const timer = window.setTimeout(() => { setQ(query); setPage(1) }, 350)
    return () => clearTimeout(timer)
  }, [input, q])
  useLayoutEffect(() => {
    const heading = resultsHeading.current
    if (heading && document.activeElement === heading) {
      heading.scrollIntoView({ block: 'start', behavior: 'instant' })
    }
  }, [page])
  useEffect(()=>{
    const controller = new AbortController()
    const current = ++seq.current
    marketplaceAPI.stringers({q,county,sport:sport||undefined,page,page_size:embedded?3:12},controller.signal)
      .then(result=>{if(seq.current!==current)return;setItems(result.data);setTotal(result.total);setError('')})
      .catch(err=>{if(seq.current!==current||controller.signal.aborted)return;setError(err instanceof MarketplaceError?err.message:'Marketplace is currently unavailable.');setItems([])})
      .finally(()=>{if(seq.current===current&&!controller.signal.aborted)setLoading(false)})
    return ()=>{controller.abort()}
  },[q,county,sport,page,retry,embedded])
  function submit(e:FormEvent){e.preventDefault();setQ(input.trim());setPage(1)}
  function changePage(next: number) {
    resultsHeading.current?.focus({ preventScroll: true })
    setPage(next)
    setLoading(true)
  }

  const heading = q ? `Stringers near ${q}` : 'Stringer directory'
  const Heading = embedded ? 'h2' : 'h1'
  return <>
    {!embedded&&<div className="workshop-search-band"><form className="marketplace-container marketplace-search" onSubmit={submit}>
      <label htmlFor="marketplace-location">Town, Eircode or business name</label>
      <div className="marketplace-search-row"><input ref={locationField} id="marketplace-location" type="search" placeholder="Try Carrickmines or D18" value={input} onChange={e=>setInput(e.target.value)}/><button type="submit">Search <span aria-hidden="true">→</span></button></div>
    </form></div>}
    <section className="marketplace-results" aria-labelledby={embedded ? 'home-directory-title' : 'directory-title'}><div className="marketplace-container">
      <div className="marketplace-toolbar"><Heading ref={resultsHeading} tabIndex={-1} id={embedded ? 'home-directory-title' : 'directory-title'}>{heading}</Heading>{!loading&&!error&&<span className="marketplace-results-count">{total} listed</span>}</div>
      {!embedded&&<details className="directory-filters"><summary>Filters</summary>
        <label className="marketplace-sort">County <input aria-label="Filter by county" value={county} onChange={e=>{setCounty(e.target.value);setPage(1);setLoading(true)}} placeholder="e.g. Dublin"/></label>
        <div className="marketplace-filters" aria-label="Racket sport">{(['','tennis','badminton','squash'] as Sport[]).map(s=><button type="button" key={s} className={sport===s?'marketplace-filter active':'marketplace-filter'} aria-pressed={sport===s} onClick={()=>{if(s===sport)return;setSport(s);setPage(1);setLoading(true)}}>{s||'All rackets'}</button>)}</div>
        <p>Direct matches appear first, followed by nearby stringers within roughly 25 km. We order each group by approximate straight-line distance from the town or Eircode district centre, with unknown distances last. Business name breaks ties and orders results when you browse without a search.</p>
        <p>Locality and district centres adapted from <a href="https://www.geonames.org/">GeoNames</a> under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
      </details>}
    {loading?<div role="status" className="marketplace-empty">Loading approved stringers…</div>:error?<div role={embedded?'status':'alert'} className="marketplace-empty"><h3>Marketplace unavailable</h3><p>{error}</p><button onClick={()=>{setLoading(true);setRetry(n=>n+1)}}>Retry</button></div>:items.length===0?<div className="marketplace-empty"><h3>No stringers found</h3><p>Try another location or clear a filter.</p>{!embedded&&<button type="button" onClick={()=>locationField.current?.focus()}>Edit search</button>}</div>:<div className="workshop-results-list">{items.map(item=><SearchResult key={item.id} item={item}/>)}</div>}
    {!embedded&&!loading&&!error&&total>12&&<div className="catalogue-pages"><button disabled={page===1} onClick={() => changePage(page - 1)}>Previous</button><span>Page {page} of {Math.ceil(total/12)}</span><button disabled={page*12>=total} onClick={() => changePage(page + 1)}>Next</button></div>}
    {embedded&&<p className="directory-more"><a className="text-link" href="/search">Browse all stringers</a></p>}
    </div></section></>
}

const money = (cents: number) => new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' }).format(cents / 100)

function SearchResult({item}: {item: Stringer}) {
  const [offers,setOffers] = useState<Service[]>([])
  useEffect(()=>{
    let active = true
    marketplaceAPI.services(item.id).then(services=>{
      if(active) setOffers(services.filter(service=>service.active))
    }).catch(()=>{})
    return ()=>{active=false}
  },[item.id])
  const labour = offers.length ? Math.min(...offers.map(offer => offer.labour_cents)) : null
  const locality = [...new Set([item.area,item.county].filter(Boolean))].join(', ')
  return <article className="workshop-result">
    <div>
      <h3>{item.name}</h3>
      {locality&&<p>{locality}</p>}
    </div>
    <div className="workshop-listing-meta">
      {labour!==null&&<strong>Labour from {money(labour)}</strong>}
      <span>{item.booking_available?'Accepting bookings':'Not accepting orders'}</span>
    </div>
    <a className="marketplace-profile-link" href={`/stringers/${item.id}`}>View profile</a>
    {(item.description||item.public_identity||offers.length>0)&&<details className="directory-detail">
      <summary>Listing details <span className="sr-only">for {item.name}</span></summary>
      {item.description&&<p>{item.description}</p>}
      {item.public_identity&&<ListingContact stringer={item}/>}
      {offers.length>0&&<ul>{offers.map(offer=><li key={offer.id}>{offer.sport} labour {money(offer.labour_cents)}</li>)}</ul>}
      {item.booking_available&&offers.length>0&&<a href={`/stringers/${item.id}/book`}>Book a restring</a>}
    </details>}
  </article>
}
