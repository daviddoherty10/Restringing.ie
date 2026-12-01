import { useEffect, useRef, useState, type FormEvent } from 'react'
import { marketplaceAPI, MarketplaceError, type Stringer } from '../../lib/marketplace-api'
import { MarketplaceHeader, MarketplaceFooter } from '../../components/layout/MarketplaceLayout'
import ListingContact from './ListingContact'
import './SearchPage.css'
type Sport = '' | 'tennis' | 'badminton' | 'squash'
export default function SearchPage() {
  const initial = new URLSearchParams(window.location.search).get('location') ?? ''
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
  useEffect(()=>{ const timer = window.setTimeout(()=>{setQ(input.trim());setPage(1)},350);return ()=>clearTimeout(timer)},[input])
  useEffect(()=>{
    const controller = new AbortController()
    const current = ++seq.current
    marketplaceAPI.stringers({q,county,sport:sport||undefined,page,page_size:12},controller.signal)
      .then(result=>{if(seq.current!==current)return;setItems(result.data);setTotal(result.total);setError('')})
      .catch(err=>{if(seq.current!==current||controller.signal.aborted)return;setError(err instanceof MarketplaceError?err.message:'Marketplace is currently unavailable.');setItems([])})
      .finally(()=>{if(seq.current===current)setLoading(false)})
    return ()=>{controller.abort()}
  },[q,county,sport,page,retry])
  function submit(e:FormEvent){e.preventDefault();setQ(input.trim());setPage(1)}
  return <div className="marketplace workshop workshop-search"><MarketplaceHeader/><main id="main-content" tabIndex={-1}>
    <section className="marketplace-intro"><div className="marketplace-container"><h1>Find a racket stringer</h1><p className="marketplace-subtitle">Search a town or Eircode to find stringers within roughly 25 km of its centre.</p>
    <form className="marketplace-search" onSubmit={submit}><label htmlFor="marketplace-location">Search by location or business name</label><div className="marketplace-search-row"><input ref={locationField} id="marketplace-location" type="search" placeholder="Street, town, county, Eircode or business name" value={input} onChange={e=>setInput(e.target.value)}/><button type="submit">Search</button></div></form></div></section>
    <section className="marketplace-results"><div className="marketplace-container"><div className="marketplace-toolbar"><div><span className="marketplace-results-count">{!loading&&!error?`${total} ${total===1?'stringer':'stringers'}`:'Live marketplace'}</span><h2>Explore stringers</h2><details><summary>How results are ordered</summary><p>Direct matches appear first, followed by nearby stringers ordered by approximate straight-line distance. Distances use town or Eircode district centres. Add a county after the town to narrow places with the same name.</p><p>Locality and district centres adapted from <a href="https://www.geonames.org/">GeoNames</a> under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p></details></div><label className="marketplace-sort">County <input aria-label="Filter by county" value={county} onChange={e=>{setCounty(e.target.value);setPage(1);setLoading(true)}} placeholder="e.g. Dublin"/></label></div>
    <div className="marketplace-filters" aria-label="Racket sport">{(['','tennis','badminton','squash'] as Sport[]).map(s=><button type="button" key={s} className={sport===s?'marketplace-filter active':'marketplace-filter'} aria-pressed={sport===s} onClick={()=>{if(s===sport)return;setSport(s);setPage(1);setLoading(true)}}>{s||'All rackets'}</button>)}</div>
    {loading?<div role="status" className="marketplace-empty">Loading approved stringers…</div>:error?<div role="alert" className="marketplace-empty"><h3>Marketplace unavailable</h3><p>{error}</p><button onClick={()=>{setLoading(true);setRetry(n=>n+1)}}>Retry</button></div>:items.length===0?<div className="marketplace-empty"><h3>No stringers found</h3><p>Try another town or Eircode, or clear a filter to broaden your search.</p><button type="button" onClick={()=>locationField.current?.focus()}>Edit search</button></div>:<div className="workshop-results-list">{items.map(item=><SearchResult key={item.id} item={item}/>)}</div>}
    {!loading&&!error&&total>12&&<div className="catalogue-pages"><button disabled={page===1} onClick={()=>{setPage(p=>p-1);setLoading(true)}}>Previous</button><span>Page {page} of {Math.ceil(total/12)}</span><button disabled={page*12>=total} onClick={()=>{setPage(p=>p+1);setLoading(true)}}>Next</button></div>}
    </div></section></main><MarketplaceFooter/></div>
}

function SearchResult({item}: {item: Stringer}) {
  const [labour,setLabour] = useState<number|null>(null)
  useEffect(()=>{
    let active = true
    marketplaceAPI.services(item.id).then(services=>{
      const prices = services.filter(service=>service.active).map(service=>service.labour_cents)
      if(active && prices.length) setLabour(Math.min(...prices))
    }).catch(()=>{})
    return ()=>{active=false}
  },[item.id])
  const locality = [...new Set([item.area,item.county].filter(Boolean))].join(', ')
  return <article className="workshop-result">
    <div>
      <h3>{item.name}</h3>
      {locality&&<p>{locality}</p>}
      {item.description&&<p>{item.description}</p>}
      {item.public_identity&&<ListingContact stringer={item}/>}
    </div>
    <div className="workshop-listing-meta">
      {labour!==null&&<strong>Labour from {new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'}).format(labour/100)}</strong>}
      <span>{item.booking_available?'Accepting bookings':'Not accepting orders'}</span>
    </div>
    <a className="marketplace-profile-link" href={`/stringers/${item.id}`}>View profile</a>
  </article>
}
