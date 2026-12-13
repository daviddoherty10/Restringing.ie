import { useCallback, useState } from 'react'
import type { components } from '../../lib/marketplace-contract'
import { marketplaceAPI, type Order } from '../../lib/marketplace-api'
import {
  MarketplaceHeader,
  MarketplaceFooter,
} from '../../components/layout/MarketplaceLayout'
import { useRemote } from '../management/use-remote'
import { LoadMessage } from '../management/dashboard-shared'
import { savedTensionLabel, tensionBandLabel } from '../../lib/marketplace-units'
import { euro } from '../management/dashboard-utils'
import { dateTime } from '../tracking/tracking-utils'
import './BookingConfirmationPage.css'

type ConfirmationSnapshot = {
  order?: Partial<Pick<Order, 'configuration' | 'total_cents' | 'breakdown'>>
  legal?: components['schemas']['CheckoutDisclosure']
  acceptance?: components['schemas']['BookingAcceptance']
}

export default function BookingConfirmationPage({ id }: { id: string }) {
  const [retry, setRetry] = useState(0),
    load = useCallback(() => marketplaceAPI.bookingConfirmation(id), [id]),
    r = useRemote(`${id}:${retry}`, load)
  const snapshot = r.data?.snapshot as ConfirmationSnapshot | undefined
  const order = snapshot?.order
  const setup = order?.configuration
  const legal = snapshot?.legal?.document

  function download() {
    if (!r.data) return
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(r.data, null, 2)], { type: 'application/json' }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = `booking-confirmation-${id}.json`
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <div className="marketplace confirmation-page">
      <MarketplaceHeader backHref={`/orders/${id}`} backLabel="Back to order" />
      <main id="main-content" tabIndex={-1} className="marketplace-container confirmation-content">
        <h1>Booking confirmation</h1>
        <LoadMessage {...r} retry={() => setRetry((n) => n + 1)} />
        {r.data && (
          <>
            <div className="confirmation-meta">
              <p>Order {r.data.order_id}</p>
              <p>Booking recorded on {dateTime(r.data.recorded_at)}.</p>
              {r.data.online_payment_recorded_at
                ? <p>Stripe payment recorded on {dateTime(r.data.online_payment_recorded_at)}. Visit your order for the latest payment status.</p>
                : <p>Onsite payment is recorded separately on your order.</p>}
            </div>
            <div className="confirmation-actions">
              <button type="button" className="button-light" onClick={() => window.print()}>Print or save as PDF</button>
              <button type="button" className="confirmation-download" onClick={download}>Download confirmation (JSON)</button>
            </div>
            {setup && (
              <section className="confirmation-section" aria-labelledby="confirmation-setup">
                <h2 id="confirmation-setup">Racket setup</h2>
                <dl className="confirmation-lines">
                  <div><dt>Racket</dt><dd>{setup.racket_snapshot}</dd></div>
                  {setup.hybrid ? <>
                    <div><dt>Mains</dt><dd>{setup.mains_snapshot || setup.string_snapshot}</dd></div>
                    {setup.crosses_snapshot && <div><dt>Crosses</dt><dd>{setup.crosses_snapshot}</dd></div>}
                  </> : <div><dt>Strings</dt><dd>{setup.string_source === 'customer' ? 'Customer supplies strings' : setup.string_snapshot}</dd></div>}
                  <div><dt>Tension</dt><dd>{setup.tension_pending ? tensionBandLabel(setup.tension_band) || 'To agree with your stringer' : savedTensionLabel(setup)}</dd></div>
                  <div><dt>Stringing</dt><dd>{setup.knots} knots{setup.stencil && ' · Stencil'}{!!setup.prestretch_percent && ` · ${setup.prestretch_percent}% pre-stretch`}</dd></div>
                  {setup.grip_snapshot && <div><dt>Grip</dt><dd>{setup.grip_snapshot}</dd></div>}
                  {setup.express && <div><dt>Express turnaround</dt><dd>{setup.express_turnaround_snapshot}</dd></div>}
                  {setup.instructions && <div><dt>Instructions</dt><dd className="confirmation-text">{setup.instructions}</dd></div>}
                </dl>
              </section>
            )}
            {typeof order?.total_cents === 'number' && (
              <section className="confirmation-section" aria-labelledby="confirmation-price">
                <h2 id="confirmation-price">Price</h2>
                <dl className="confirmation-lines">
                  {order.breakdown?.map(line => <div key={line.code}><dt>{line.label}</dt><dd>{euro(line.amount_cents)}</dd></div>)}
                  <div className="confirmation-total"><dt>Total</dt><dd>{euro(order.total_cents)}</dd></div>
                </dl>
              </section>
            )}
            {legal && (
              <section className="confirmation-section" aria-labelledby="confirmation-terms">
                <h2 id="confirmation-terms">Booking terms</h2>
                <h3>Contracting stringer</h3>
                <address>
                  <strong>{legal.trader.name}</strong><br />
                  <span className="confirmation-text">{legal.trader.address}</span><br />
                  {legal.trader.email}<br />
                  {legal.trader.phone}
                </address>
                <p>{legal.trader.trader_status}</p>
                <p className="confirmation-text">{legal.price_notice}</p>
                <p className="confirmation-text">{legal.turnaround}</p>
                <h3>Terms of service · {legal.version}</h3>
                <p className="confirmation-text">{legal.terms}</p>
                <h3>Cancellation and withdrawal</h3>
                <p className="confirmation-text">{legal.cancellation_notice}</p>
                {snapshot?.acceptance?.early_request && snapshot.acceptance.early_acknowledgement &&
                  <p>Early start requested and acknowledged at booking.</p>}
              </section>
            )}
          </>
        )}
      </main>
      <MarketplaceFooter />
    </div>
  )
}
