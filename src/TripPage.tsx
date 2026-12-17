import { useCallback, useEffect, useRef, useState } from 'react'
import * as api from './api'
import type { Car, CarInput, Passenger, TripData } from './api'

type Dialog = { kind: 'car'; car?: Car } | { kind: 'rider'; carId: string | null; rider?: Passenger } | null

function formatDate(d: string | null) {
  if (!d) return ''
  return new Date(d + 'T00:00:00').toLocaleDateString('en-IE', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  })
}

export default function TripPage({ slug }: { slug: string }) {
  const [data, setData] = useState<TripData | null | undefined>(undefined)
  const [loadError, setLoadError] = useState('')
  const [dialog, setDialog] = useState<Dialog>(null)
  const [copied, setCopied] = useState(false)
  const [notice, setNotice] = useState<{ message: string; error: boolean } | null>(null)
  const noticeTimer = useRef<number | undefined>(undefined)

  const load = useCallback(async () => {
    try {
      setData(await api.getTrip(slug))
      setLoadError('')
    } catch (e) {
      setLoadError((e as Error).message)
    }
  }, [slug])

  // Everyone sees changes within a few seconds: poll, and refresh when the tab becomes visible again.
  useEffect(() => {
    load()
    const tick = () => { if (!document.hidden) load() }
    const id = setInterval(tick, 4000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [load])

  useEffect(() => () => window.clearTimeout(noticeTimer.current), [])

  function notify(message: string, error = false) {
    window.clearTimeout(noticeTimer.current)
    setNotice({ message, error })
    noticeTimer.current = window.setTimeout(() => setNotice(null), 3500)
  }

  // Runs an action, refreshes the data, returns an error message or null.
  async function act(fn: () => Promise<unknown>): Promise<string | null> {
    try {
      await fn()
      await load()
      return null
    } catch (e) {
      await load()
      return (e as Error).message
    }
  }

  async function quick(fn: () => Promise<unknown>, successMessage: string) {
    const err = await act(fn)
    notify(err ?? successMessage, Boolean(err))
  }

  if (data === undefined) {
    return (
      <main className="page state-page" aria-live="polite">
        {loadError ? (
          <div className="state-card">
            <span className="state-icon" aria-hidden="true">!</span>
            <h1>We couldn't load this trip</h1>
            <p>{loadError}</p>
            <button className="primary" onClick={() => { setLoadError(''); void load() }}>Try again</button>
          </div>
        ) : (
          <div className="loading-state"><span className="spinner" aria-hidden="true" /> Loading your trip…</div>
        )}
      </main>
    )
  }
  if (data === null) {
    return (
      <main className="page">
        <h1>Trip not found</h1>
        <p>Check the link, or <a href="#/">create a new trip</a>.</p>
      </main>
    )
  }

  const { trip, cars, waiting } = data
  const link = window.location.href
  const totalSeats = cars.reduce((n, c) => n + c.seats_total, 0)
  const freeSeats = cars.reduce((n, c) => n + c.seats_total - c.passengers.length, 0)

  async function share() {
    if (navigator.share) {
      try {
        await navigator.share({ title: trip.title, url: link })
        notify('Trip link shared.')
        return
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      notify('Trip link copied. Send it to your group.')
      setTimeout(() => setCopied(false), 2000)
    } catch {
      notify('Copy the trip link from your browser address bar.', true)
    }
  }
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`Carpool for ${trip.title}: ${link}`)}`

  return (
    <main className="page trip-page">
      <header className="trip-nav">
        <a href="#/" className="wordmark">
          <span className="brand-mark" aria-hidden="true">T</span>
          TrailHopper
        </a>
        <a className="back" href="#/">＋ New trip</a>
      </header>
      <header className="trip-head">
        <p className="eyebrow">The group getaway</p>
        <h1>{trip.title}</h1>
        <p className="meta">
          {[formatDate(trip.date), trip.destination].filter(Boolean).join(' – ')}
        </p>
        {trip.description && <p>{trip.description}</p>}
        <div className="row">
          <button className="primary" onClick={share}>{copied ? '✓ Link copied' : 'Share trip'}</button>
          <a className="btn" href={whatsapp} target="_blank" rel="noreferrer">WhatsApp</a>
        </div>
      </header>

      <div className="summary">
        <div className="summary-stat"><strong>{freeSeats}</strong><span>open seats</span></div>
        <span className="summary-divider" aria-hidden="true" />
        <div className="summary-stat"><strong>{waiting.length}</strong><span>looking for a ride</span></div>
        <span className="summary-total">{totalSeats} total seats</span>
      </div>

      <section>
        <div className="section-head">
          <h2>Cars</h2>
          <button className="primary" onClick={() => setDialog({ kind: 'car' })}>Add your car</button>
        </div>
        {cars.length === 0 && <p className="empty">No cars yet. Driving? Add your car and say how many seats you have.</p>}
        {cars.map((c) => {
          const left = c.seats_total - c.passengers.length
          return (
            <article className="card car" key={c.id}>
              <div className="car-top">
                <div>
                  <h3>{c.driver_name}'s car</h3>
                  {c.departure_note && <p className="note">{c.departure_note}</p>}
                  {c.contact_note && <p className="note">{c.contact_note}</p>}
                </div>
                <div className="seat-info">
                  <div className="seats" role="img" aria-label={`${left} of ${c.seats_total} seats left`}>
                    {Array.from({ length: c.seats_total }, (_, i) => (
                      <span key={i} className={i < c.passengers.length ? 'seat taken' : 'seat'} />
                    ))}
                  </div>
                  <span className="left">{left === 0 ? 'Full' : `${left} of ${c.seats_total} seats left`}</span>
                </div>
              </div>
              <ul className="riders">
                {c.passengers.map((p) => (
                  <RiderRow key={p.id} p={p} current={c.id} cars={cars}
                    onMove={(to) => quick(() => api.movePassenger(slug, p.id, to), `${p.name}’s ride updated.`)}
                    onEdit={() => setDialog({ kind: 'rider', carId: c.id, rider: p })}
                    onDelete={() => confirm(`Remove ${p.name}?`) && quick(() => api.deletePassenger(slug, p.id), `${p.name} removed from the trip.`)} />
                ))}
              </ul>
              <div className="row">
                <button disabled={left === 0} onClick={() => setDialog({ kind: 'rider', carId: c.id })}>Take a seat</button>
                <button className="ghost" onClick={() => setDialog({ kind: 'car', car: c })}>Edit details</button>
                <button className="ghost danger"
                  onClick={() => confirm(`Delete ${c.driver_name}'s car? Its riders go back to the waiting list.`) && quick(() => api.deleteCar(slug, c.id), `${c.driver_name}’s car was removed.`)}>
                  Delete
                </button>
              </div>
            </article>
          )
        })}
      </section>

      <section>
        <div className="section-head">
          <h2>Waiting list</h2>
          <button onClick={() => setDialog({ kind: 'rider', carId: null })}>Join waiting list</button>
        </div>
        {waiting.length === 0 && <p className="empty">Nobody is waiting for a ride.</p>}
        <ul className="riders card-list">
          {waiting.map((p) => (
            <RiderRow key={p.id} p={p} current={null} cars={cars}
              onMove={(to) => quick(() => api.movePassenger(slug, p.id, to), `${p.name}’s ride updated.`)}
              onEdit={() => setDialog({ kind: 'rider', carId: null, rider: p })}
              onDelete={() => confirm(`Remove ${p.name}?`) && quick(() => api.deletePassenger(slug, p.id), `${p.name} removed from the trip.`)} />
          ))}
        </ul>
      </section>

      {dialog?.kind === 'car' && (
        <Modal title={dialog.car ? 'Edit car' : 'Add your car'} onClose={() => setDialog(null)}>
          <CarForm car={dialog.car} onCancel={() => setDialog(null)}
            onSave={async (v) => {
              const err = await act(() => (dialog.car ? api.updateCar(slug, dialog.car.id, v) : api.addCar(slug, v)))
              if (!err) {
                setDialog(null)
                notify(dialog.car ? 'Car details saved.' : 'Car added to the trip.')
              }
              return err
            }} />
        </Modal>
      )}
      {dialog?.kind === 'rider' && (
        <Modal title={dialog.rider ? 'Edit rider' : dialog.carId ? 'Take a seat' : 'Join the waiting list'} onClose={() => setDialog(null)}>
          <RiderForm rider={dialog.rider} submitLabel={dialog.rider ? 'Save changes' : dialog.carId ? 'Take seat' : 'Join waiting list'}
            onCancel={() => setDialog(null)}
            onSave={async (name, location) => {
              const err = await act(() =>
                dialog.rider ? api.updatePassenger(slug, dialog.rider.id, name, location) : api.addPassenger(slug, name, location, dialog.carId))
              if (!err) {
                setDialog(null)
                notify(dialog.rider ? 'Rider details saved.' : dialog.carId ? 'You have a seat.' : 'You joined the waiting list.')
              }
              return err
            }} />
        </Modal>
      )}
      {notice && <div className={`toast${notice.error ? ' toast-error' : ''}`} role={notice.error ? 'alert' : 'status'}>{notice.message}</div>}
    </main>
  )
}

function RiderRow(props: {
  p: Passenger
  current: string | null
  cars: Car[]
  onMove: (to: string | null) => void
  onEdit: () => void
  onDelete: () => void
}) {
  const { p, current, cars } = props
  return (
    <li className="rider">
      <div className="who">
        <strong>{p.name}</strong>
        {p.location_note && (
          <a className="note" target="_blank" rel="noreferrer"
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.location_note)}`}>
            {p.location_note}
          </a>
        )}
      </div>
      <div className="rider-actions">
        <select aria-label={`Move ${p.name}`} value={current ?? ''} onChange={(e) => props.onMove(e.target.value || null)}>
          <option value="">Waiting list</option>
          {cars.map((c) => (
            <option key={c.id} value={c.id} disabled={c.id !== current && c.passengers.length >= c.seats_total}>
              {c.driver_name}'s car{c.id !== current && c.passengers.length >= c.seats_total ? ' (full)' : ''}
            </option>
          ))}
        </select>
        <button className="ghost" onClick={props.onEdit}>Edit</button>
        <button className="ghost danger" onClick={props.onDelete}>Remove</button>
      </div>
    </li>
  )
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const modalRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    const modal = modalRef.current
    const focusable = () => modal?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href]',
    )
    const initialFocus = modal?.querySelector<HTMLElement>('[autofocus]') ?? focusable()?.[0]
    initialFocus?.focus()

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onCloseRef.current()
        return
      }
      if (e.key !== 'Tab') return

      const elements = focusable()
      if (!elements?.length) return
      const first = elements[0]
      const last = elements[elements.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      previouslyFocused?.focus()
    }
  }, [])
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" ref={modalRef} role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-heading">
          <h2 id="modal-title">{title}</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close dialog">×</button>
        </div>
        {children}
      </div>
    </div>
  )
}

function CarForm({ car, onSave, onCancel }: {
  car?: Car
  onSave: (v: CarInput) => Promise<string | null>
  onCancel: () => void
}) {
  const [driver, setDriver] = useState(car?.driver_name ?? '')
  const [seats, setSeats] = useState(String(car?.seats_total ?? 4))
  const [departure, setDeparture] = useState(car?.departure_note ?? '')
  const [contact, setContact] = useState(car?.contact_note ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const err = await onSave({ driver, seats: parseInt(seats, 10), departure, contact })
    if (err) { setError(err); setBusy(false) }
  }

  return (
    <form className="form" onSubmit={submit}>
      <label>Your name
        <input value={driver} onChange={(e) => setDriver(e.target.value)} maxLength={60} required autoFocus />
      </label>
      <label>Seats available for passengers
        <input type="number" min={1} max={20} value={seats} onChange={(e) => setSeats(e.target.value)} required />
      </label>
      <label>Leaving from and when (optional)
        <input value={departure} onChange={(e) => setDeparture(e.target.value)} maxLength={200} placeholder="Dundrum, 8:30" />
      </label>
      <label>Contact note (optional)
        <input value={contact} onChange={(e) => setContact(e.target.value)} maxLength={200} placeholder="WhatsApp 08x xxx xxxx" />
      </label>
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button className="primary" disabled={busy}>{car ? 'Save changes' : 'Add car'}</button>
        <button type="button" className="ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

function RiderForm({ rider, submitLabel, onSave, onCancel }: {
  rider?: Passenger
  submitLabel: string
  onSave: (name: string, location: string) => Promise<string | null>
  onCancel: () => void
}) {
  const [name, setName] = useState(rider?.name ?? '')
  const [location, setLocation] = useState(rider?.location_note ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const err = await onSave(name, location)
    if (err) { setError(err); setBusy(false) }
  }

  return (
    <form className="form" onSubmit={submit}>
      <label>Your name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required autoFocus />
      </label>
      <label>Where can you be picked up? (optional)
        <textarea value={location} onChange={(e) => setLocation(e.target.value)} maxLength={200} rows={2}
          placeholder="Near Dundrum Luas, can walk to the M50" />
      </label>
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button className="primary" disabled={busy}>{submitLabel}</button>
        <button type="button" className="ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
