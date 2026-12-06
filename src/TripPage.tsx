import { useCallback, useEffect, useState } from 'react'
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

  async function quick(fn: () => Promise<unknown>) {
    const err = await act(fn)
    if (err) alert(err)
  }

  if (data === undefined) {
    return <main className="page"><p>{loadError || 'Loading trip…'}</p></main>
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
      try { await navigator.share({ title: trip.title, url: link }); return } catch { /* cancelled */ }
    }
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      prompt('Copy this link', link)
    }
  }
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`Carpool for ${trip.title}: ${link}`)}`

  return (
    <main className="page">
      <a className="back" href="#/">New trip</a>
      <header className="trip-head">
        <h1>{trip.title}</h1>
        <p className="meta">
          {[formatDate(trip.date), trip.destination].filter(Boolean).join(' – ')}
        </p>
        {trip.description && <p>{trip.description}</p>}
        <div className="row">
          <button className="primary" onClick={share}>{copied ? 'Link copied' : 'Share link'}</button>
          <a className="btn" href={whatsapp} target="_blank" rel="noreferrer">WhatsApp</a>
        </div>
      </header>

      <div className="summary">
        <strong>{freeSeats}</strong> of {totalSeats} seats free · <strong>{waiting.length}</strong> waiting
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
                    onMove={(to) => quick(() => api.movePassenger(slug, p.id, to))}
                    onEdit={() => setDialog({ kind: 'rider', carId: c.id, rider: p })}
                    onDelete={() => confirm(`Remove ${p.name}?`) && quick(() => api.deletePassenger(slug, p.id))} />
                ))}
              </ul>
              <div className="row">
                <button disabled={left === 0} onClick={() => setDialog({ kind: 'rider', carId: c.id })}>Take a seat</button>
                <button className="ghost" onClick={() => setDialog({ kind: 'car', car: c })}>Edit car</button>
                <button className="ghost danger"
                  onClick={() => confirm(`Delete ${c.driver_name}'s car? Its riders go back to the waiting list.`) && quick(() => api.deleteCar(slug, c.id))}>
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
              onMove={(to) => quick(() => api.movePassenger(slug, p.id, to))}
              onEdit={() => setDialog({ kind: 'rider', carId: null, rider: p })}
              onDelete={() => confirm(`Remove ${p.name}?`) && quick(() => api.deletePassenger(slug, p.id))} />
          ))}
        </ul>
      </section>

      {dialog?.kind === 'car' && (
        <Modal title={dialog.car ? 'Edit car' : 'Add your car'} onClose={() => setDialog(null)}>
          <CarForm car={dialog.car} onCancel={() => setDialog(null)}
            onSave={async (v) => {
              const err = await act(() => (dialog.car ? api.updateCar(slug, dialog.car.id, v) : api.addCar(slug, v)))
              if (!err) setDialog(null)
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
              if (!err) setDialog(null)
              return err
            }} />
        </Modal>
      )}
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
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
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
