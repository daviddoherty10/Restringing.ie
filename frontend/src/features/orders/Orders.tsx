import { savedTensionLabel, tensionBandLabel } from '../../lib/marketplace-units'
import { useCallback, useState } from 'react'
import {
  marketplaceAPI,
  MarketplaceError,
  type Order,
} from '../../lib/marketplace-api'
import {
  MarketplaceHeader,
  MarketplaceFooter,
} from '../../components/layout/MarketplaceLayout'
import { signInURL } from '../../lib/auth-navigation'
import OrderWorkspace from '../tracking/OrderWorkspace'
import { useLive } from '../tracking/use-live'
import { dateTime, hasUnrefundedOnlinePayment, stages } from '../tracking/tracking-utils'
import './Orders.css'
const euro = (c: number) =>
  new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' }).format(
    c / 100,
  )
function LoadError({
  error,
  retry,
  path,
}: {
  error: string
  retry: () => void
  path: string
}) {
  return (
    <div className="marketplace-empty" role="alert">
      <p>{error}</p>
      <a href={signInURL(path)}>Sign in</a>{' '}
      <button onClick={retry}>Retry</button>
    </div>
  )
}
function BookingDetails({ order }: { order: Order }) {
  const b = order.configuration
  const paymentLabels = {
    online: { paid: 'Paid online', unpaid: 'Awaiting online payment' },
    onsite: { paid: 'Paid onsite', unpaid: 'Pay your stringer onsite' },
    cash: { paid: 'Cash received', unpaid: 'Cash due onsite' },
  }
  const payment = order.payment_status === 'unpaid' && order.status === 'cancelled'
    ? 'No payment recorded'
    : order.payment_status === 'unpaid' && order.payment_review_required ? 'Under review'
    : order.payment_status === 'paid' || order.payment_status === 'unpaid'
      ? paymentLabels[order.payment_method][order.payment_status]
      : order.payment_status === 'partially_refunded' ? 'Partially refunded' : 'Refunded'
  const preStretch = b.prestretch_percent ?? 0
  const setup = [`${b.knots} knots`, b.stencil && 'Stencil', preStretch > 0 && `${preStretch}% pre-stretch`].filter(Boolean).join(' · ')
  const hasPaymentHistory = !!order.payment_events?.length

  return (
    <section className="tracking-card order-booking-details" aria-labelledby="booking-details">
      <h2 id="booking-details">Booking &amp; payment</h2>
      <dl className="order-payment-summary">
        <div><dt>Total</dt><dd>{euro(order.total_cents)}</dd></div>
        <div><dt>Payment</dt><dd>{payment}</dd></div>
      </dl>

      <h3>Your setup</h3>
      <dl className="tracking-details order-setup-details">
        <div className="order-setup-wide"><dt>Racket</dt><dd>{b.racket_snapshot}</dd></div>
        {b.hybrid ? <>
          {b.string_source === 'customer' && <div className="order-setup-wide"><dt>String source</dt><dd>Customer supplies strings</dd></div>}
          <div><dt>Mains string</dt><dd>{b.mains_snapshot || b.string_snapshot}</dd></div>
          {b.crosses_snapshot && <div><dt>Crosses string</dt><dd>{b.crosses_snapshot}</dd></div>}
        </> : <div><dt>Strings</dt><dd>{b.string_source === 'customer' ? 'Customer supplies strings' : b.string_snapshot}</dd></div>}
        <div><dt>Tension</dt><dd>{b.tension_pending ? (tensionBandLabel(b.tension_band) || 'To agree with your stringer') : savedTensionLabel(b)}</dd></div>
        <div><dt>Stringing</dt><dd>{setup}</dd></div>
        {b.grip_snapshot && <div><dt>Grip</dt><dd>{b.grip_snapshot}</dd></div>}
        {b.express && <div><dt>Express turnaround</dt><dd>{b.express_turnaround_snapshot}</dd></div>}
        {b.instructions && <div className="order-setup-wide"><dt>Your instructions</dt><dd className="tracking-instructions">{b.instructions}</dd></div>}
      </dl>

      <details className="order-price-details">
        <summary>{hasPaymentHistory ? 'Price breakdown and payment history' : 'Price breakdown'}</summary>
        <dl className="order-price-lines">
          {order.breakdown.map(line => <div key={line.code}><dt>{line.label}</dt><dd>{euro(line.amount_cents)}</dd></div>)}
        </dl>
        {hasPaymentHistory && <>
          <h3>Payment history</h3>
          <ul>{order.payment_events?.map((event, i) => <li key={i}>{event.reason} · {dateTime(event.created_at)}</li>)}</ul>
        </>}
      </details>
    </section>
  )
}
function hasOnlinePaymentConfirmation(order: Order) {
  return order.payment_method === 'online' && order.payment_events?.some(event =>
    event.to_status === 'paid' || order.total_cents > 0 && ['partially_refunded', 'refunded'].includes(event.to_status),
  )
}

function needsOnlinePayment(order: Order) {
  return order.payment_method === 'online' && order.payment_status === 'unpaid' &&
    order.status !== 'cancelled' && !order.payment_review_required && !hasOnlinePaymentConfirmation(order)
}

function PayOnline({ order }: { order: Order }) {
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 async function pay(){if(busy)return;setBusy(true);setError('');try{const link=await marketplaceAPI.orderPaymentCheckout(order.id);window.location.assign(link.url)}catch(e){setError(e instanceof Error?e.message:'Payment is unavailable. Please retry.');setBusy(false)}}
 return <section className="tracking-card"><h2>Pay your stringer online</h2><p>Pay {euro(order.total_cents)} through your stringer’s Stripe account.</p>{new URLSearchParams(window.location.search).get('payment')==='return'&&<p role="status">Waiting for payment confirmation. Refresh the order if it has not updated yet.</p>}<button type="button" disabled={busy} onClick={pay}>{busy?'Opening secure checkout…':'Pay online'}</button>{error&&<p role="alert">{error}</p>}</section>
}
function OrderDetail({ id }: { id: string }) {
  const load = useCallback(async () => {
    const [order, me] = await Promise.all([
      marketplaceAPI.order(id),
      marketplaceAPI.me(),
    ])
    return { order, me }
  }, [id])
  const live = useLive(load)
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [confirm, setConfirm] = useState(false)
  async function cancel() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await marketplaceAPI.updateOrderStatus(id, 'cancelled')
      setConfirm(false)
    } catch (e) {
      setError(
        e instanceof MarketplaceError
          ? e.message
          : 'Could not confirm cancellation. Refresh the order before retrying.',
      )
    } finally {
      setBusy(false)
      live.refresh()
    }
  }
  const order = live.data?.order
  const onlineConfirmationAvailable = order && hasOnlinePaymentConfirmation(order)
  return (
    <>
      {live.error && (
        <LoadError
          error={live.error}
          retry={live.refresh}
          path={`/orders/${id}`}
        />
      )}
      {!order && !live.error && <p role="status">Loading your order…</p>}
      {order && (
        <>
          <div className="orders-tracking-toolbar">
            <a href="/orders">← All my orders</a>
            {onlineConfirmationAvailable && <a href={`/orders/${id}/confirmation`}>View booking confirmation</a>}
            <button onClick={live.refresh}>Refresh order</button>
          </div>
          {live.error && (
            <p role="status">The order below may be out of date.</p>
          )}
          {live.data?.me.id === order.customer_id && needsOnlinePayment(order) && <PayOnline order={order} />}
          <OrderWorkspace order={order} refreshOrder={live.refresh} />
          <BookingDetails order={order} />
          {live.data?.me.id === order.customer_id &&
            (order.can_cancel_before_work || order.status === 'placed') && !order.payment_review_required && (
              <section className="tracking-card">
                <h2>Change of plans?</h2>
                <p>
                  {order.can_cancel_before_work
                    ? 'You can cancel before your stringer starts work.'
                    : 'You can cancel while your booking is waiting to be accepted.'}
                </p>
                {error && <p role="alert">{error}</p>}
                {confirm ? (
                  <>
                    <p>Cancel this booking?</p>
                    {hasUnrefundedOnlinePayment(order) && (
                      <p>{order.can_cancel_before_work
                        ? 'We’ll return the full booking amount. If your stringer already has your racket, message them to arrange its return.'
                        : 'Your stringer handles any refund separately.'}</p>
                    )}
                    <button disabled={busy} onClick={cancel}>
                      {busy ? 'Cancelling…' : 'Confirm cancellation'}
                    </button>{' '}
                    <button disabled={busy} onClick={() => setConfirm(false)}>
                      Keep booking
                    </button>
                  </>
                ) : (
                  <button onClick={() => setConfirm(true)}>
                    Cancel booking
                  </button>
                )}
              </section>
            )}
        </>
      )}
    </>
  )
}
function OrderList() {
  const [page, setPage] = useState(1)
  const load = useCallback(
    () => marketplaceAPI.orders({ page, page_size: 10 }),
    [page],
  )
  const live = useLive(load)
  return (
    <>
      <p className="marketplace-kicker">CUSTOMER ACCOUNT</p>
      <h1>Your orders</h1>
      <p>Follow your racket from booking to collection.</p>
      {live.error && (
        <LoadError error={live.error} retry={live.refresh} path="/orders" />
      )}
      {!live.data && !live.error && <p role="status">Loading orders…</p>}
      {live.data && (
        <>
          {live.data.data.length ? (
            <div className="orders-list">
              {live.data.data.map((o) => {
                const awaitingPayment = needsOnlinePayment(o)
                const awaitingReview = o.status === 'placed' && o.payment_review_required
                return (
                  <a href={`/orders/${o.id}`} className="orders-panel" key={o.id}>
                    <p className="marketplace-kicker">
                      ORDER {o.id.slice(0, 8).toUpperCase()}
                    </p>
                    <h2>
                      {awaitingReview ? 'Payment under review'
                        : awaitingPayment ? 'Awaiting online payment'
                        : (stages.find((s) => s.status === o.status)?.title ?? 'Order cancelled')}
                    </h2>
                    <p>{o.configuration.racket_snapshot}</p>
                    <p>
                      {o.configuration.string_source === 'customer'
                        ? 'Your own strings'
                        : o.configuration.string_snapshot}
                    </p>
                    <strong>{euro(o.total_cents)}</strong>
                    <span className="order-track-link">
                      {awaitingReview ? 'View order' : awaitingPayment ? 'Continue to payment' : 'Track your racket'} →
                    </span>
                  </a>
                )
              })}
            </div>
          ) : (
            <div className="marketplace-empty">
              <h3>No orders yet</h3>
              <p>Your bookings will appear here after you place an order.</p>
              <a href="/search">Find a stringer →</a>
            </div>
          )}
          {live.data.total > 10 && (
            <div className="catalogue-pages">
              <button
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <span>
                Page {page} of {Math.ceil(live.data.total / 10)}
              </span>
              <button
                disabled={page * 10 >= live.data.total}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </>
  )
}
export default function Orders({ id }: { id?: string }) {
  return (
    <div className="marketplace orders-screen">
      <MarketplaceHeader backHref="/search" backLabel="Find a stringer" />
      <main id="main-content" tabIndex={-1} className="marketplace-container orders-content">
        {id ? <OrderDetail key={id} id={id} /> : <OrderList />}
      </main>
      <MarketplaceFooter />
    </div>
  )
}
