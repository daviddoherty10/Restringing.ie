import { useState, type FormEvent } from 'react'
import { marketplaceAPI, type Order } from '../../lib/marketplace-api'
import type { components } from '../../lib/marketplace-contract'
import { dateTime } from './tracking-utils'

type Handovers = components['schemas']['OrderHandovers']

export default function OrderHandoverDetails({ order, data, error, refresh, canSelectCollection }: {
  order: Order
  data: Handovers | null
  error: string
  refresh: () => void
  canSelectCollection: boolean
}) {
  const [slotID, setSlotID] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [failure, setFailure] = useState('')
  const dropOff = data?.handovers.find(handover => handover.stage === 'drop_off')
  const collection = data?.handovers.find(handover => handover.stage === 'collection')
  const slots = data?.collection_slots ?? []
  const selected = slots.some(slot => slot.id === slotID) ? slotID : ''

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!selected || busy) return
    setBusy(true)
    setFailure('')
    try {
      await marketplaceAPI.selectCollectionSlot(order.id, selected)
      setFeedback('Collection appointment booked.')
    } catch (e) {
      setFailure(e instanceof Error ? e.message : 'Could not book this appointment.')
    } finally {
      setBusy(false)
      refresh()
    }
  }

  return <>
    {error && <p role="alert">Could not load handover details. <button type="button" onClick={refresh}>Retry</button></p>}
    {dropOff && <dl className="tracking-details">
      <div>
        <dt>{dropOff.method === 'shop' ? 'Shop drop-off' : 'Drop-off appointment'}</dt>
        <dd>{dropOff.location}{dropOff.starts_at && <> · <time dateTime={dropOff.starts_at}>{dateTime(dropOff.starts_at)}</time></>}</dd>
      </div>
      {collection && <div>
        <dt>{collection.method === 'shop' ? 'Shop collection' : 'Collection appointment'}</dt>
        <dd>{collection.location}{collection.starts_at && <> · <time dateTime={collection.starts_at}>{dateTime(collection.starts_at)}</time></>}</dd>
      </div>}
    </dl>}
    {dropOff?.method === 'appointment' && !collection && canSelectCollection && order.status === 'ready' && (
      slots.length > 0 ? <form className="collection-form" onSubmit={submit}>
        <h3>Book your collection appointment</h3>
        <label>Collection appointment
          <select required disabled={busy || !!feedback} value={selected} onChange={e => setSlotID(e.target.value)}>
            <option value="">Choose a time (Ireland time)</option>
            {slots.map(slot => <option key={slot.id} value={slot.id}>{dateTime(slot.starts_at)} · {slot.location}</option>)}
          </select>
        </label>
        <button disabled={busy || !selected || !!feedback}>{busy ? 'Booking…' : 'Book collection'}</button>
      </form> : <p>No collection appointments are currently available. Contact your stringer in the order conversation.</p>
    )}
    {failure && <p role="alert">{failure}</p>}
    {feedback && <p role="status">{feedback}</p>}
  </>
}
