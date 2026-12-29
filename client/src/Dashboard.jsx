import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, CalendarDays, Check, MapPin, Plus, ReceiptText, Users } from 'lucide-react'
import { api, message, money } from './api'

export default function Dashboard({ user }) {
  const [trips, setTrips] = useState([]), [loading, setLoading] = useState(true), [error, setError] = useState('')
  const go = useNavigate()
  useEffect(() => {
    api.get('/trips').then(r => setTrips(r.data)).catch(e => setError(message(e))).finally(() => setLoading(false))
  }, [])
  const expenseCount = trips.reduce((sum, item) => sum + item.expenses.length, 0)
  const memberCount = trips.reduce((sum, item) => sum + item.trip.members.length, 0)
  const recent = trips.slice(0, 3)
  return <div className="page-stack dashboard-page">
    <div className="dashboard-greeting"><div><p className="eyebrow">Your dashboard</p><h1>Good to see you, {user.name}.</h1><p className="page-subtitle">The planning is done. Keep the shared spending simple.</p></div>
      <span className="today-label">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</span>
    </div>

    <section className="dashboard-hero">
      <div className="hero-copy"><span className="hero-kicker"><span className="hero-kicker-dot" /> Group travel, minus the math</span>
        <h2>More memories.<br />Less money tracking.</h2>
        <p>Bring your group together, add expenses as you go, and let SplitMate keep everyone on the same page.</p>
        <div className="hero-actions"><button className="hero-primary" onClick={() => go('/trips?new=1')}><Plus size={17} /> Plan a trip</button><Link className="hero-secondary" to="/trips">Explore my trips <ArrowRight size={16} /></Link></div>
      </div>
      <div className="hero-illustration" aria-hidden="true">
        <div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" />
        <div className="hero-receipt"><div className="receipt-mark"><ReceiptText size={23} /></div><span className="receipt-line line-wide" /><span className="receipt-line" /><span className="receipt-line line-short" /><div className="receipt-total"><span>Group total</span><b>÷ everyone</b></div></div>
        <span className="hero-float float-people"><Users size={15} /> Your crew</span><span className="hero-float float-check"><Check size={15} /></span>
      </div>
    </section>

    <div className="overview-heading"><div><p className="eyebrow">At a glance</p><h2>Your travel overview</h2></div><Link className="text-link" to="/trips">All trips <ArrowRight size={15} /></Link></div>
    <div className="overview-grid">
      <article className="overview-card"><span className="overview-icon lavender"><MapPin size={18} /></span><div><span className="overview-label">Trips</span><strong>{loading ? '—' : trips.length}</strong><small>Shared plans</small></div></article>
      <article className="overview-card"><span className="overview-icon blue"><ReceiptText size={18} /></span><div><span className="overview-label">Expenses</span><strong>{loading ? '—' : expenseCount}</strong><small>Recorded together</small></div></article>
      <article className="overview-card"><span className="overview-icon mint"><Users size={18} /></span><div><span className="overview-label">Group members</span><strong>{loading ? '—' : memberCount}</strong><small>Across your trips</small></div></article>
    </div>

    <div className="dashboard-bottom">
      <section className="recent-panel"><div className="panel-heading"><div><p className="eyebrow">Pick up where you left off</p><h2>Recent trips</h2></div><Link to="/trips" className="text-link">View all <ArrowRight size={15} /></Link></div>
        {error ? <div className="inline-error" role="alert">{error}</div> : loading ? <div className="loading-card"><span className="spinner" /> Loading trips…</div> : !recent.length ? <div className="dashboard-empty"><span className="empty-icon"><MapPin size={20} /></span><div><b>No trips yet</b><p>Create your first shared trip to get started.</p></div><button className="button-secondary" onClick={() => go('/trips?new=1')}><Plus size={16} /> Create</button></div> : <div className="recent-list">
          {recent.map(({ trip, total, expenses }) => <Link key={trip._id} to={`/trips/${trip._id}`} className="recent-trip">
            <span className="recent-trip-icon"><MapPin size={17} /></span><span className="recent-trip-info"><b>{trip.name}</b><small>{trip.destination || `${trip.members.length} people`} · {expenses.length} expenses</small></span>
            <span className="recent-trip-total">{money(total, trip.currency)}<small>recorded</small></span><ArrowUpRight className="recent-arrow" size={16} />
          </Link>)}
        </div>}
      </section>
      <aside className="dashboard-tip"><span className="tip-icon"><CalendarDays size={18} /></span><p className="eyebrow">A smoother trip</p><h2>Settle as you go.</h2><p>Add each shared cost while it’s fresh. Your group’s balances update automatically, so the last day stays about the trip.</p><Link to="/trips" className="tip-link">Go to my trips <ArrowRight size={15} /></Link></aside>
    </div>
  </div>
}
