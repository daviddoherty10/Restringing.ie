import { useCallback, useState, type FormEvent } from 'react'
import { marketplaceAPI } from '../../lib/marketplace-api'
import type { components } from '../../lib/marketplace-contract'
import { dateTime } from '../tracking/tracking-utils'
import { Feedback, LoadMessage } from './dashboard-shared'
import { errorMessage, useRemote } from './use-remote'

type Options = components['schemas']['HandoverOptions']

function HandoverEditor({ businessID, options, refresh }: { businessID: string; options: Options; refresh: () => void }) {
  const [method, setMethod] = useState(options.method === 'appointment' ? 'appointment' : 'shop')
  const [location, setLocation] = useState(options.location)
  const [stage, setStage] = useState('drop_off')
  const [start, setStart] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function save(change: () => Promise<unknown>, success: string) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await change()
      setMessage(success)
      refresh()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  function saveSettings(e: FormEvent) {
    e.preventDefault()
    void save(() => marketplaceAPI.saveHandover(businessID, { method, location }), 'Handover settings saved.')
  }

  function addSlot(e: FormEvent) {
    e.preventDefault()
    const startsAt = new Date(start)
    if (!Number.isFinite(startsAt.getTime())) {
      setError('Choose a valid date and time.')
      return
    }
    void save(async () => {
      await marketplaceAPI.addHandoverSlot(businessID, { stage: options.method === 'shop' ? 'collection' : stage, starts_at: startsAt.toISOString() })
      setStart('')
    }, 'Appointment offered.')
  }

  return <>
    <form onSubmit={saveSettings}>
      <fieldset disabled={busy}>
        <legend>Customer handover settings</legend>
        <label>Handover method
          <select value={method} onChange={e => setMethod(e.target.value)}>
            <option value="shop">Shop drop-off and collection</option>
            <option value="appointment">Meet by appointment</option>
          </select>
        </label>
        <label>Public handover location
          <textarea required maxLength={500} rows={2} value={location} onChange={e => setLocation(e.target.value)} />
        </label>
        <button>Save handover settings</button>
      </fieldset>
    </form>
    {(options.method === 'appointment' || options.method === 'shop') && <form onSubmit={addSlot}>
      <fieldset disabled={busy}>
        <legend>Offer an appointment</legend>
        <p>Enter a time in your device timezone ({Intl.DateTimeFormat().resolvedOptions().timeZone}). Customers see Ireland time.</p>
        <label>Appointment type
          <select value={options.method === 'shop' ? 'collection' : stage} onChange={e => setStage(e.target.value)}>
            {options.method === 'appointment' && <option value="drop_off">Drop-off</option>}
            <option value="collection">Collection</option>
          </select>
        </label>
        {options.method === 'shop' && <p>These collection times are for earlier appointment bookings.</p>}
        <label>Start time
          <input required type="datetime-local" step={900} value={start} onChange={e => setStart(e.target.value)} />
        </label>
        <button>Offer appointment</button>
      </fieldset>
    </form>}
    {options.slots.length > 0 && <ul>
      {options.slots.map(slot => <li key={slot.id}>
        {slot.stage === 'drop_off' ? 'Drop-off' : 'Collection'} · {dateTime(slot.starts_at)} · {slot.location}
        {slot.booked ? ' · Booked' : <> <button type="button" disabled={busy} onClick={() => void save(
          () => marketplaceAPI.withdrawHandoverSlot(businessID, slot.id), 'Appointment withdrawn.',
        )}>Withdraw</button></>}
      </li>)}
    </ul>}
    <Feedback error={error} message={message} />
  </>
}

export default function HandoverPanel({ businessID }: { businessID: string }) {
  const [revision, setRevision] = useState(0)
  const load = useCallback(() => marketplaceAPI.manageHandover(businessID), [businessID])
  const remote = useRemote(`${businessID}:${revision}`, load)
  const refresh = () => setRevision(n => n + 1)
  const [lastOptions, setLastOptions] = useState(remote.data)
  if (remote.data && remote.data !== lastOptions) setLastOptions(remote.data)
  const options = remote.data ?? lastOptions
  return <section className="manage-panel" aria-label="Racket handovers">
    <h2>Racket handovers</h2>
    <LoadMessage {...remote} retry={refresh} />
    {options && <HandoverEditor businessID={businessID} options={options} refresh={refresh} />}
  </section>
}
