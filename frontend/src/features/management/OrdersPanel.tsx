import { savedTensionLabel, tensionBandLabel } from '../../lib/marketplace-units'
import { useCallback, useState } from 'react'
import { marketplaceAPI, type ManagementProfile, type Order, type OrderStatus } from '../../lib/marketplace-api'
import { Feedback, LoadMessage, Pagination } from './dashboard-shared'
import { errorMessage, useRemote } from './use-remote'
import { dateTime, hasUnrefundedOnlinePayment } from '../tracking/tracking-utils'
import { cancellable, euro, nextOrderStatus, orderStatuses, statusLabel } from './dashboard-utils'
function OrderDetails({ order }: { order: Order }) {
  const b = order.configuration
  return <><dl className="manage-details"><div><dt>Racket</dt><dd>{b.racket_snapshot}</dd></div><div><dt>Strings</dt><dd>{b.string_source === 'customer' ? 'Customer supplies strings' : b.string_snapshot}</dd></div><div><dt>Tensions</dt><dd>{b.tension_pending ? (tensionBandLabel(b.tension_band) || 'To agree with customer before stringing') : savedTensionLabel(b)}</dd></div><div><dt>Setup</dt><dd>{b.knots} knots · {b.stencil ? 'Stencil' : 'No stencil'} · {b.prestretch_percent}% pre-stretch</dd></div></dl>{b.instructions && <p className="manage-instructions">Customer instructions: {b.instructions}</p>}<p>{b.express ? `Express turnaround: ${b.express_turnaround_snapshot}` : 'Standard turnaround'}</p><p>{b.hybrid&&<>Hybrid mains: {b.mains_snapshot} · Crosses: {b.crosses_snapshot}</>}</p><p><strong>New grip:</strong> {b.grip_snapshot || 'No new grip'}</p><h4>Original price breakdown</h4>{order.breakdown.map(line => <p key={line.code}>{line.label}: {euro(line.amount_cents)}</p>)}<h4>Payment history</h4>{order.payment_events?.length ? order.payment_events.map((e, i) => <p key={i}>{e.reason} · {dateTime(e.created_at)}</p>) : <p>No payment activity recorded.</p>}<h4>Status history</h4><ol>{order.events?.map((e, i) => <li key={i}>{statusLabel(e.to_status)} — {dateTime(e.created_at)}</li>)}</ol></>
}
function OrderInspector({ businessID, id, revision }: { businessID: string; id: string; revision: number }) {
  const load = useCallback(() => marketplaceAPI.incomingOrder(businessID,id), [businessID,id])
  const [retry, setRetry] = useState(0)
  const r = useRemote(`${id}:${revision}:${retry}`, load)
  return <section className="manage-order-details" aria-label="Order details"><LoadMessage {...r} retry={() => setRetry(n => n + 1)} />{r.data && <><h4>Customer contact</h4><p>{[r.data.customer.first_name,r.data.customer.last_name].filter(Boolean).join(' ') || 'Customer'} · <a href={`tel:${r.data.customer.phone_number}`}>{r.data.customer.phone_number}</a></p><p><a href={`/orders/${id}`}>Open live tracking &amp; messages →</a></p><OrderDetails order={r.data} /></>}</section>
}
export default function OrdersPanel({ business, changed, canAccept }: { business: ManagementProfile; changed: () => void; canAccept?: boolean }) {
  const [status, setStatus] = useState<OrderStatus | ''>('')
  const [page, setPage] = useState(1)
  const [revision, setRevision] = useState(0)
  const [expanded, setExpanded] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [cancelID, setCancelID] = useState(''), [cashID, setCashID] = useState(''), [receiptMethod,setReceiptMethod]=useState<'cash'|'card'>('cash')
  const load = useCallback(() => marketplaceAPI.incomingOrders(business.id, { status: status || undefined, page, page_size: 10 }), [business.id, status, page])
  const r = useRemote(`${business.id}:${status}:${page}:${revision}`, load)
  async function update(order: Order, to: OrderStatus) {
    if (busy) return
    setBusy(order.id); setError(''); setMessage('')
    try { await marketplaceAPI.updateOrderStatus(order.id, to); setRevision(n => n + 1); setCancelID(''); setMessage(`Order updated to ${statusLabel(to)}.`); changed() }
    catch (e) { setError(errorMessage(e)); setRevision(n => n + 1) }
    finally { setBusy('') }
  }
  async function cash(order: Order) {
    if(busy)return
    setBusy(order.id);setError('');setMessage('')
    try { await (order.payment_method==='onsite'?marketplaceAPI.confirmOnsiteReceipt(order.id,receiptMethod):marketplaceAPI.confirmCashReceipt(order.id)); setCashID('');setMessage(order.payment_method==='onsite'?'Onsite payment recorded.':'Cash receipt recorded.');changed() }
    catch(e){setError(errorMessage(e))}
    finally{setBusy('');setRevision(n=>n+1)}
  }
  function changePage(next: number) {
    setPage(next)
    setExpanded('')
    setCancelID('')
    setCashID('')
  }

  return (
    <section className="manage-panel workshop-orders" aria-labelledby="incoming-title">
      <h2 id="incoming-title">Incoming orders</h2>
      <div className="workshop-orders-controls">
        <label>Order status
          <select disabled={!!busy} value={status} onChange={e => { setStatus(e.target.value as OrderStatus | ''); changePage(1) }}>
            <option value="">All statuses</option>
            {orderStatuses.map(s => <option key={s} value={s}>{statusLabel(s)}</option>)}
          </select>
        </label>
        <button type="button" className="manage-secondary" disabled={!!busy} onClick={() => { setRevision(n => n + 1); changed() }}>Refresh orders</button>
      </div>
      <Feedback error={error} message={message} />
      <LoadMessage {...r} retry={() => setRevision(n => n + 1)} />
      {r.data && <>
        {r.data.data.length === 0 ? <p>{status ? 'No orders match this filter.' : 'No incoming orders yet.'}</p> : r.data.data.map(order => {
          const next = nextOrderStatus(order.status)
          const online = order.payment_method === 'online'
          const paid = order.payment_status === 'paid'
          const unpaid = order.payment_status === 'unpaid'
          const cancelled = order.status === 'cancelled'
          const refundFollowUp = hasUnrefundedOnlinePayment(order) && !order.payment_review_required
          const paymentBlocksNext = (next === 'accepted' || next === 'in_progress') && online && (!paid || order.payment_review_required)
          const payment = order.payment_review_required ? 'Payment needs Stripe review'
            : unpaid && cancelled ? 'Unpaid'
            : online && unpaid ? 'Awaiting online payment'
            : online && paid ? 'Paid online'
            : order.payment_method === 'cash' ? (paid ? 'Cash received' : 'Cash due')
            : order.payment_method === 'onsite' ? (paid ? 'Paid onsite' : 'Onsite payment due')
            : `Payment: ${statusLabel(order.payment_status)}`
          const canRecord = business.permissions.manage_orders && !online && unpaid && order.status !== 'placed' && !cancelled
          return (
            <article className="manage-order" key={order.id}>
              <div className="workshop-order-row">
                <div>
                  <h3>{order.configuration.racket_snapshot}</h3>
                  <p>{order.configuration.string_source === 'customer' ? 'Customer supplies strings' : order.configuration.string_snapshot}</p>
                  <small className="workshop-order-meta">
                    <span>Order {order.id.slice(0, 8)}</span>
                    <time dateTime={order.created_at}>{dateTime(order.created_at)}</time>
                    <strong>{euro(order.total_cents)}</strong>
                  </small>
                </div>
                <div className="manage-badges">
                  <span className="workshop-order-stage" data-stage={order.status}>{statusLabel(order.status)}</span>
                  <span>{payment}</span>
                  {order.configuration.grip_product_id && <span>Grip add-on</span>}
                  {order.configuration.express && <span>Express</span>}
                </div>
                <div className="manage-actions">
                  {business.permissions.manage_orders && next && <button type="button" disabled={!!busy || paymentBlocksNext || next === 'accepted' && canAccept === false} onClick={() => update(order, next)}>{busy === order.id ? 'Saving…' : `Mark ${statusLabel(next)}`}</button>}
                  <button type="button" className="manage-secondary" onClick={() => setExpanded(expanded === order.id ? '' : order.id)} aria-expanded={expanded === order.id}>{expanded === order.id ? 'Hide details' : 'View details'}</button>
                  {canRecord && <button type="button" className="manage-secondary" disabled={!!busy} onClick={() => {
                    setCancelID('')
                    setCashID(order.id)
                    setReceiptMethod(order.payment_method === 'onsite' && !order.configuration.onsite_cash ? 'card' : 'cash')
                  }}>{order.payment_method === 'onsite' ? 'Record onsite payment' : 'Record cash received'}</button>}
                  {business.permissions.manage_orders && cancellable(order.status) && <button type="button" className="manage-secondary" disabled={!!busy} onClick={() => { setCashID(''); setCancelID(order.id) }}>Cancel order</button>}
                </div>
              </div>
              {cancelled && refundFollowUp && <p>Review any refund for this order in the business’s Stripe Dashboard.</p>}
              {cashID === order.id && <div className="manage-confirm">
                <p>Confirm you received {euro(order.total_cents)} {order.payment_method === 'cash' ? 'in cash' : 'onsite'}.</p>
                {order.payment_method === 'onsite' && <label>Received by
                  <select value={receiptMethod} onChange={e => setReceiptMethod(e.target.value as 'cash' | 'card')}>
                    {order.configuration.onsite_cash && <option value="cash">Cash onsite</option>}
                    {order.configuration.onsite_card && <option value="card">Card onsite</option>}
                  </select>
                </label>}
                <div className="manage-actions">
                  <button type="button" disabled={!!busy} onClick={() => cash(order)}>{order.payment_method === 'onsite' ? 'Confirm onsite payment received' : 'Confirm cash received'}</button>
                  <button type="button" className="manage-secondary" onClick={() => setCashID('')}>Back</button>
                </div>
              </div>}
              {cancelID === order.id && <div className="manage-confirm">
                <p>Cancel this order and release its reserved stock?</p>
                {refundFollowUp && <p>Handle any refund separately in the business’s Stripe Dashboard.</p>}
                {!online && paid && <p>Arrange any refund separately through the original payment method.</p>}
                <div className="manage-actions">
                  <button type="button" disabled={!!busy} onClick={() => update(order, 'cancelled')}>Confirm cancellation</button>
                  <button type="button" className="manage-secondary" onClick={() => setCancelID('')}>Keep order</button>
                </div>
              </div>}
              {expanded === order.id && <OrderInspector businessID={business.id} id={order.id} revision={revision} />}
            </article>
          )
        })}
        <Pagination page={page} size={10} total={r.data.total} change={changePage} busy={!!busy} />
      </>}
    </section>
  )
}
