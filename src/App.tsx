import { useEffect, useState } from 'react'
import { configured, createTrip } from './api'
import TripPage from './TripPage'

function parseSlug(): string | null {
  const m = window.location.hash.match(/^#\/t\/([A-Za-z0-9]+)/)
  return m ? m[1] : null
}

export default function App() {
  const [slug, setSlug] = useState<string | null>(parseSlug)

  useEffect(() => {
    const onHash = () => setSlug(parseSlug())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  if (!configured) {
    return (
      <main className="page">
        <h1>Setup needed</h1>
        <p>
          This site can't reach its database yet. Add <code>VITE_SUPABASE_URL</code> and{' '}
          <code>VITE_SUPABASE_ANON_KEY</code> (see the README), then rebuild.
        </p>
      </main>
    )
  }

  return slug ? <TripPage slug={slug} /> : <Home />
}

function Home() {
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [destination, setDestination] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const newSlug = await createTrip(title, date || null, destination, description)
      window.location.hash = `#/t/${newSlug}`
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <main className="page home-page">
      <header className="site-brand">
        <a href="#/" className="wordmark" aria-label="TrailHopper home">
          <span className="brand-mark" aria-hidden="true">T</span>
          TrailHopper
        </a>
        <span className="brand-caption">The easier way to get there together</span>
      </header>

      <section className="home-hero">
        <p className="eyebrow">Good trips are better together</p>
        <h1>One trip. <span>Everyone gets there.</span></h1>
        <p className="lead">
          Bring the group together before you hit the road. Share a trip, sort out the seats, and leave the logistics behind.
        </p>
      </section>

      <div className="home-grid">
        <form className="card form create-form" onSubmit={submit}>
          <div className="form-heading">
            <span className="step-badge" aria-hidden="true">01</span>
            <div>
              <p className="eyebrow">Start planning</p>
              <h2>Create a trip</h2>
            </div>
          </div>
          <label>
            Trip name
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} required placeholder="Wicklow weekend" autoComplete="off" />
          </label>
          <div className="form-pair">
            <label>
              Date <span className="optional">(optional)</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label>
              Destination <span className="optional">(optional)</span>
              <input value={destination} onChange={(e) => setDestination(e.target.value)} maxLength={120} placeholder="Glendalough" />
            </label>
          </div>
          <label>
            A note for the group <span className="optional">(optional)</span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={3} placeholder="Meet at 8:30, bring lunch." />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="primary create-button" disabled={busy}>
            {busy ? <><span className="spinner" aria-hidden="true" /> Creating your trip…</> : 'Create trip'}
          </button>
          <p className="fine">
            No accounts or sign-ups. Anyone with your trip link can see and edit its details, so share it with your group.
          </p>
        </form>

        <aside className="home-aside">
          <div className="aside-illustration" aria-hidden="true">
            <span className="road-line" />
            <span className="route-point route-point-start" />
            <span className="route-point route-point-end" />
            <span className="route-card">Same way, together</span>
          </div>
          <div className="aside-copy">
            <p className="eyebrow">Made for the group chat</p>
            <h2>Less back and forth. More looking forward.</h2>
            <ul className="benefit-list">
              <li><span aria-hidden="true">✓</span> Drivers can offer seats</li>
              <li><span aria-hidden="true">✓</span> Everyone can find a ride</li>
              <li><span aria-hidden="true">✓</span> One link keeps it all together</li>
            </ul>
          </div>
        </aside>
      </div>
    </main>
  )
}
