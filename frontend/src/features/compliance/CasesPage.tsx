import AuditHistory from './AuditHistory'
import {useEffect,useState,type FormEvent} from 'react'
import {MarketplaceHeader,MarketplaceFooter} from '../../components/layout/MarketplaceLayout'
import {marketplaceAPI} from '../../lib/marketplace-api'
import type {components} from '../../lib/marketplace-contract'
import {errorMessage} from '../management/use-remote'
import '../management/Management.css'
type Case=components['schemas']['ComplianceCase'];type Decision=components['schemas']['CaseDecision']
const adminCaseStatus: Record<string, string> = {
  submitted: 'New report',
  in_review: 'In review',
  appealed: 'Review requested',
  resolved: 'Resolved',
  dismissed: 'Dismissed',
}
export default function CasesPage({admin=false,publicNotice=false}:{admin?:boolean;publicNotice?:boolean}){
 const params = new URLSearchParams(location.search)
 const requestedOrder = params.get('order') ?? ''
 const orderID = !admin && !publicNotice && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(requestedOrder)
   ? requestedOrder
   : ''
 const orderPath = orderID ? `/orders/${orderID}` : ''
 const [rows,setRows]=useState<Case[]>([]),[page,setPage]=useState(1),[error,setError]=useState(''),[busy,setBusy]=useState(false),[receipt,setReceipt]=useState(''),[key,setKey]=useState(crypto.randomUUID()),[input,setInput]=useState<components['schemas']['CaseInput']>({kind:publicNotice?'unlawful_content':orderID?'order':'listing',stringer_id:orderID?'':params.get('business')??'',order_id:orderID,location:orderPath,details:'',contact:'',good_faith:false}),[selected,setSelected]=useState<Decision>(),[status,setStatus]=useState('in_review'),[reason,setReason]=useState(''),[business,setBusiness]=useState(''),[decisions,setDecisions]=useState<Decision[]>([]),[inbox,setInbox]=useState<components['schemas']['CaseInbox']>([])
 const [revision, setRevision] = useState(0)
 const [queueLoading, setQueueLoading] = useState(admin)
 useEffect(() => {
   if (publicNotice) return
   let active = true
   marketplaceAPI.cases(admin, page)
     .then(reports => { if (active) setRows(reports) })
     .catch(e => { if (active) setError(errorMessage(e)) })
     .finally(() => { if (active) setQueueLoading(false) })
   if (!admin) marketplaceAPI.caseInbox().then(v => { if (active) setInbox(v) }).catch(() => {})
   return () => { active = false }
 }, [admin, publicNotice, page, revision])
 function refreshReports() {
   setQueueLoading(true)
   setError('')
   setPage(1)
   setRevision(value => value + 1)
 }
 async function submit(e:FormEvent){e.preventDefault();if(busy)return;setBusy(true);setError('');try{if(selected){await marketplaceAPI.actCase(selected.id,{version:selected.version,status,reason},!admin);setSelected(undefined);setReason('');if(business)setDecisions(await marketplaceAPI.caseDecisions(business))}else{const r=await marketplaceAPI.submitCase(input,key,publicNotice);setReceipt(r.id);setInput({...input,details:'',good_faith:false});setKey(crypto.randomUUID())}if(!publicNotice)setRows(await marketplaceAPI.cases(admin,page))}catch(e){setError(errorMessage(e))}finally{setBusy(false)}}
 function edit(k:keyof typeof input,value:string|boolean){setInput({...input,[k]:value});setKey(crypto.randomUUID())}
 const decision=(r:Decision)=><article key={r.id}><h3>Case {r.id}</h3><p>{admin ? (adminCaseStatus[r.status] ?? r.status) : r.status}: {r.outcome||'Awaiting human review'}</p><p>Version {r.version}</p>{(admin||['resolved','dismissed'].includes(r.status))&&<button onClick={()=>{setSelected(r);setReason('')}}>{admin?'Review case':'Request decision review'}</button>}</article>
 const reportForm = !admin && !selected && (
   <form onSubmit={submit}>
     <fieldset disabled={busy}>
       <legend>New report</legend>
       {!publicNotice && !orderID && (
         <label>Report type
           <select value={input.kind} onChange={e => edit('kind', e.target.value)}>
             <option value="listing">Listing complaint</option>
             <option value="order">Order complaint</option>
             <option value="unlawful_content">Potentially unlawful content</option>
           </select>
         </label>
       )}
       {input.kind === 'listing' && <label>Stringer ID<input required value={input.stringer_id} onChange={e => edit('stringer_id', e.target.value)} /></label>}
       {input.kind === 'order' && !orderID && <label>Order ID<input required value={input.order_id} onChange={e => edit('order_id', e.target.value)} /></label>}
       {!orderID && <label>Exact content location or page URL<input required maxLength={1000} value={input.location} onChange={e => edit('location', e.target.value)} /></label>}
       <label>{orderID ? 'What happened?' : 'Reasons and relevant facts'}
         <textarea required maxLength={4000} value={input.details} onChange={e => edit('details', e.target.value)} />
       </label>
       {publicNotice && <label>Contact email<input type="email" required maxLength={254} value={input.contact} onChange={e => edit('contact', e.target.value)} /></label>}
       <label>
         <input type="checkbox" required checked={input.good_faith} onChange={e => edit('good_faith', e.target.checked)} />
         I believe in good faith that this information is accurate and complete.
       </label>
       <button>{busy ? 'Sending…' : 'Submit report'}</button>
     </fieldset>
   </form>
 )
 return <div className="marketplace"><MarketplaceHeader/><main id="main-content" tabIndex={-1} className="marketplace-container manage-page manage-content compliance-page">
   <h1>{publicNotice ? 'Report potentially unlawful content' : admin ? 'Complaints administration' : orderID ? 'Report an order issue' : 'Complaints and decision reviews'}</h1>
   {orderID ? <>
     <a className="tracking-support-link" href={orderPath}>← Back to order</a>
     <p>Tell us what happened and what would help. Restringing.ie will review your report. Leave out card numbers and other private details.</p>
   </> : admin ? <p>Reports awaiting review appear before closed cases.</p> : <p>Reports receive human review. Include exact locations and relevant facts; avoid unnecessary personal data. Reporting does not automatically remove a listing. For urgent danger contact the appropriate emergency service.</p>}
   {admin && (
     <p>
       <button className="manage-secondary" type="button" disabled={queueLoading || busy} onClick={refreshReports}>
         {queueLoading ? 'Checking for reports…' : 'Refresh reports'}
       </button>
     </p>
   )}
   {error&&<p role="alert">{error}</p>}{receipt&&<p role="status">Report received. Keep reference {receipt}. {publicNotice?'An administrator will use your contact email for manual follow-up. Automated email delivery is not enabled.':'Track the response below.'}</p>}{reportForm}
   {!publicNotice&&<><h2>{admin ? 'Reports' : 'Case updates'}</h2>{admin&&!queueLoading&&!error&&!rows.length&&<p>No reports yet.</p>}{orderID&&!error&&!rows.length&&!inbox.length&&<p>No case updates yet.</p>}{inbox.map(v=><p key={v.id}>{new Date(v.created_at).toLocaleDateString()}: {v.title} · {v.case_id}</p>)}{rows.map(r=><section key={r.id}>{decision(r)}<p>{r.kind}: {r.location}</p><p>{r.details}</p>{admin&&<p>Follow-up contact: {r.contact||'Authenticated account'} · Business {r.stringer_id} · Order {r.order_id}</p>}{r.appeal&&<p>Review request: {r.appeal}</p>}</section>)}{(!orderID&&!admin||page>1||rows.length===50)&&<><button disabled={page===1} onClick={()=>setPage(page-1)}>Previous</button><span> Page {page} </span><button disabled={rows.length<50} onClick={()=>setPage(page+1)}>Next</button></>}{!admin&&!orderID&&<><h2>Your business decisions</h2><form onSubmit={async e=>{e.preventDefault();try{setDecisions(await marketplaceAPI.caseDecisions(business))}catch(e){setError(errorMessage(e))}}}><label>Business ID<input required value={business} onChange={e=>{setBusiness(e.target.value);setDecisions([])}}/></label><button>Load business decisions</button></form>{decisions.map(decision)}</>}{selected&&<>{admin&&<AuditHistory key={selected.id+selected.version} id={selected.id} kind="case"/>}<form onSubmit={submit}><fieldset disabled={busy}><legend>{admin?'Reasoned decision':'Request an independent review'}</legend><p>Case {selected.id}. Give reasons and next steps. Administrative outcomes are visible to affected owners: do not include reporter contact details. Listing restrictions use the separate, audited business approval controls.</p>{admin&&<label>Decision<select value={status} onChange={e=>setStatus(e.target.value)}>{['in_review','resolved','dismissed'].map(v=><option key={v}>{v}</option>)}</select></label>}<label>Reasons and next steps<textarea required maxLength={2000} value={reason} onChange={e=>setReason(e.target.value)}/></label><button>{admin?'Record decision':'Submit review request'}</button><button type="button" onClick={()=>setSelected(undefined)}>Cancel</button></fieldset></form></>}</>}{orderID ? <p><a className="tracking-support-link" href="/account/complaints">All complaints and decision reviews</a></p> : <p>One independent internal review is supported. Further escalation and any applicable external redress are handled through the <a href="/contact">contact route</a>; applicable DSA/P2B obligations require legal review.</p>}</main><MarketplaceFooter/></div>
}
