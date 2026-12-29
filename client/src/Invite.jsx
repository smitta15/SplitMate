import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowRight, Check, Link2, Users } from 'lucide-react'
import { api, message } from './api'

export default function Invite() {
  const { token } = useParams(), go = useNavigate()
  const [info, setInfo] = useState(), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { api.get(`/invitations/${token}`).then(r => setInfo(r.data)).catch(e => setError(message(e))) }, [token])
  const join = async () => {
    setBusy(true); setError('')
    try { const r = await api.post(`/invitations/${token}/join`); go(`/trips/${r.data.tripId}`, { replace: true }) }
    catch (e) { setError(message(e)) } finally { setBusy(false) }
  }
  if (error) return <section className="invite-card"><span className="invite-icon"><Link2 size={20} /></span><p className="eyebrow">Trip invitation</p><h1>Invitation unavailable</h1><p role="alert" className="page-subtitle">{error}</p><Link className="button-secondary invite-back" to="/trips">Go to my trips <ArrowRight size={16} /></Link></section>
  if (!info) return <div className="loading-card"><span className="spinner" /> Checking invitation…</div>
  return <section className="invite-card"><span className="invite-icon"><Link2 size={20} /></span><p className="eyebrow">You’re invited</p><h1>Join {info.trip.name}</h1>
    {info.trip.destination && <p className="page-subtitle">{info.trip.destination}</p>}
    <div className="invite-summary"><span><Users size={17} /> {info.memberCount} {info.memberCount === 1 ? 'member' : 'members'} in this trip</span>{info.alreadyJoined && <span className="joined-label"><Check size={15} /> Already joined</span>}</div>
    <button className="button-primary" disabled={busy} onClick={join}>{busy ? 'Joining…' : info.alreadyJoined ? 'Open trip' : 'Join trip'} <ArrowRight size={16} /></button>
  </section>
}
