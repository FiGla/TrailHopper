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
    <main className="page">
      <h1>Who's driving, who's riding?</h1>
      <p className="lead">
        Create a trip, send the link to your group, and let everyone add their car or grab a seat. No accounts, no
        sign-ups.
      </p>
      <form className="card form" onSubmit={submit}>
        <label>
          Trip name
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} required placeholder="Wicklow weekend" />
        </label>
        <label>
          Date (optional)
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Destination (optional)
          <input value={destination} onChange={(e) => setDestination(e.target.value)} maxLength={120} placeholder="Glendalough" />
        </label>
        <label>
          Notes (optional)
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={3} placeholder="Meet at 8:30, bring lunch." />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? 'Creating…' : 'Create trip'}
        </button>
      </form>
      <p className="fine">
        Anyone with the trip link can see and change everything in it, so only share it with your group. We only store
        the names and location notes people type.
      </p>
    </main>
  )
}
