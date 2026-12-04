import { useCallback, useState } from 'react'
import { marketplaceAPI } from '../../lib/marketplace-api'
import {
  MarketplaceHeader,
  MarketplaceFooter,
} from '../../components/layout/MarketplaceLayout'
import { useRemote } from '../management/use-remote'
import { LoadMessage } from '../management/dashboard-shared'
import { dateTime } from '../tracking/tracking-utils'
export default function BookingConfirmationPage({ id }: { id: string }) {
  const [retry, setRetry] = useState(0),
    load = useCallback(() => marketplaceAPI.bookingConfirmation(id), [id]),
    r = useRemote(`${id}:${retry}`, load)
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
    <div className="marketplace">
      <MarketplaceHeader />
      <main id="main-content" tabIndex={-1} className="marketplace-container" style={{ padding: '2rem 0' }}>
        <a href={`/orders/${id}`}>Back to order</a>
        <h1>Booking confirmation</h1>
        <LoadMessage {...r} retry={() => setRetry((n) => n + 1)} />
        {r.data && (
          <>
            {r.data.online_payment_recorded_at
              ? <p>Stripe payment recorded on {dateTime(r.data.online_payment_recorded_at)}. Visit your order for the latest payment status.</p>
              : <p>Payment on site is recorded separately on your order.</p>}
            <p>Booking details and terms saved on {dateTime(r.data.recorded_at)}.</p>
            <button onClick={download}>Download confirmation</button>
            <details>
              <summary>View saved booking data</summary>
              <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                {JSON.stringify(r.data.snapshot, null, 2)}
              </pre>
            </details>
          </>
        )}
      </main>
      <MarketplaceFooter />
    </div>
  )
}
