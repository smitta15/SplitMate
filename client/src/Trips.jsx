import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowUpRight, CalendarDays, MapPin, Plus, Search, Users, X } from 'lucide-react'
import { api, message, money } from './api'

const emptyForm = { name: '', destination: '', startDate: '', endDate: '', currency: 'INR' }

function TripDialog({ user, onClose, onCreated }) {
  const [form, setForm] = useState(emptyForm), [members, setMembers] = useState([]), [memberName, setMemberName] = useState('')
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const update = (key, value) => setForm(current => ({ ...current, [key]: value }))
  const addMember = () => {
    const value = memberName.trim()
    if (value && !members.some(name => name.toLowerCase() === value.toLowerCase())) setMembers(current => [...current, value])
    setMemberName('')
  }
  const submit = async event => {
    event.preventDefault(); setBusy(true); setError('')
    try { const { data } = await api.post('/trips', { ...form, members }); onCreated(data._id) }
    catch (e) { setError(message(e)) } finally { setBusy(false) }
  }
  return <div className="dialog-backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}>
    <section className="trip-dialog" role="dialog" aria-modal="true" aria-labelledby="create-trip-title">
      <div className="dialog-heading"><div><p className="eyebrow">A fresh start</p><h2 id="create-trip-title">Create a trip</h2></div><button className="icon-button" aria-label="Close" onClick={onClose}><X size={18} /></button></div>
      <form onSubmit={submit} className="dialog-form">
        <label>Trip name<input autoFocus required maxLength="80" placeholder="Weekend in Goa" value={form.name} onChange={e => update('name', e.target.value)} /></label>
        <label>Destination <span className="optional">Optional</span><input maxLength="80" placeholder="Goa, India" value={form.destination} onChange={e => update('destination', e.target.value)} /></label>
        <div className="form-grid">
          <label>Start date<input type="date" value={form.startDate} onChange={e => update('startDate', e.target.value)} /></label>
          <label>End date<input type="date" min={form.startDate || undefined} value={form.endDate} onChange={e => update('endDate', e.target.value)} /></label>
        </div>
        <label>Currency<select value={form.currency} onChange={e => update('currency', e.target.value)}>{['INR', 'USD', 'EUR', 'GBP'].map(c => <option key={c} value={c}>{c}</option>)}</select></label>
        <div className="member-field"><label htmlFor="trip-member">Add people</label><div className="inline-entry"><input id="trip-member" maxLength="40" placeholder="Friend's name" value={memberName} onChange={e => setMemberName(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addMember())} /><button type="button" onClick={addMember}><Plus size={16} /> Add</button></div>
          <p className="field-help">You’ll be added to the trip automatically.</p>
          {!!members.length && <div className="member-chips">{members.map(name => <button type="button" key={name} className="member-chip" onClick={() => setMembers(current => current.filter(value => value !== name))}>{name}<X size={13} /></button>)}</div>}
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions"><button type="button" className="button-secondary" onClick={onClose}>Cancel</button><button className="button-primary" disabled={busy || !form.name.trim() || !members.some(name => name.toLowerCase() !== user.name.toLowerCase())}>{busy ? 'Creating…' : 'Create trip'}</button></div>
      </form>
    </section>
  </div>
}

function tripState(trip) {
  const today = new Date().toISOString().slice(0, 10)
  if (trip.startDate && trip.startDate.slice(0, 10) > today) return 'upcoming'
  if (trip.endDate && trip.endDate.slice(0, 10) < today) return 'past'
  return 'active'
}

export default function Trips({ user }) {
  const [trips, setTrips] = useState([]), [loading, setLoading] = useState(true), [error, setError] = useState('')
  const [search, setSearch] = useState(''), [filter, setFilter] = useState('all'), [params, setParams] = useSearchParams()
  const go = useNavigate(), creating = params.get('new') === '1'
  const load = async () => {
    setLoading(true); setError('')
    try { const { data } = await api.get('/trips'); setTrips(data) }
    catch (e) { setError(message(e)) } finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])
  const visible = useMemo(() => trips.filter(({ trip }) => {
    const matchesText = `${trip.name} ${trip.destination || ''}`.toLowerCase().includes(search.trim().toLowerCase())
    return matchesText && (filter === 'all' || tripState(trip) === filter)
  }), [trips, search, filter])
  const close = () => setParams(current => { current.delete('new'); return current })
  const created = tripId => { close(); go(`/trips/${tripId}`) }
  return <div className="page-stack">
    <div className="page-heading">
      <div><p className="eyebrow">Your travel ledger</p><h1>My trips</h1><p className="page-subtitle">Every shared plan, all in one place.</p></div>
      <button className="button-primary" onClick={() => setParams({ new: '1' })}><Plus size={17} /> New trip</button>
    </div>

    <div className="trip-tools">
      <label className="search-box"><Search size={17} /><input aria-label="Search trips" placeholder="Search trips or destinations" value={search} onChange={e => setSearch(e.target.value)} /></label>
      <div className="filter-tabs" aria-label="Filter trips">
        {[['all', 'All trips'], ['active', 'In progress'], ['upcoming', 'Upcoming'], ['past', 'Past']].map(([key, label]) => <button key={key} className={filter === key ? 'filter-tab active' : 'filter-tab'} onClick={() => setFilter(key)}>{label}</button>)}
      </div>
    </div>

    {error && <div className="inline-error" role="alert">{error}<button className="button-secondary" onClick={load}>Retry</button></div>}
    {loading ? <div className="loading-card"><span className="spinner" /> Loading your trips…</div> : visible.length ? <div className="trip-grid">
      {visible.map(({ trip, total }) => <Link className="trip-card" key={trip._id} to={`/trips/${trip._id}`}>
        <div className="trip-card-top"><span className="trip-glyph"><MapPin size={19} /></span><span className={`status-pill ${tripState(trip)}`}>{tripState(trip) === 'active' ? 'In progress' : tripState(trip) === 'upcoming' ? 'Upcoming' : 'Past'}</span></div>
        <div className="trip-card-title"><h2>{trip.name}</h2><ArrowUpRight size={18} /></div>
        {trip.destination && <p className="trip-destination"><MapPin size={14} /> {trip.destination}</p>}
        <div className="trip-card-footer"><span className="trip-card-meta"><Users size={15} /> {trip.members.length} people</span><span className="trip-card-meta"><CalendarDays size={15} /> {trip.startDate ? new Date(trip.startDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'No dates'}</span></div>
        <div className="trip-card-spend"><span>Total recorded</span><strong>{money(total, trip.currency)}</strong></div>
      </Link>)}
    </div> : !error && <div className="empty-state">
      <span className="empty-icon"><MapPin size={22} /></span>
      <h2>{search || filter !== 'all' ? 'No matching trips' : 'Your next trip starts here'}</h2>
      <p>{search || filter !== 'all' ? 'Try another search or filter.' : 'Create a trip to start sharing expenses with your group.'}</p>
      {!search && filter === 'all' && <button className="button-primary" onClick={() => setParams({ new: '1' })}><Plus size={17} /> Create your first trip</button>}
    </div>}
    {creating && <TripDialog user={user} onClose={close} onCreated={created} />}
  </div>
}
