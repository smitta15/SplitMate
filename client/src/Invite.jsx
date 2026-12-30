import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowRight, Link2, Users } from 'lucide-react'
import { toast } from 'react-toastify'
import { api, message } from './api'

export default function Invite() {
  const { token } = useParams(), go = useNavigate(), location = useLocation()
  const [info, setInfo] = useState(), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { api.get(`/invitations/${token}`).then(r => setInfo(r.data)).catch(e => setError(message(e))) }, [token])
  const join = async () => {
    setBusy(true); setError('')
    try { const r = await api.post(`/invitations/${token}/join`); toast.success('You joined the trip'); go(`/trips/${r.data.tripId}`, { replace: true }) }
    catch (e) {
      if (e.response?.status === 401) go('/login', { state: { from: location }, replace: true })
      else { const text = message(e); setError(text); toast.error(text) }
    } finally { setBusy(false) }
  }
  if (error) return <section className="invite-card"><span className="invite-icon"><Link2 size={20} /></span><p className="eyebrow">Trip invitation</p><h1>Invitation unavailable</h1><p role="alert" className="page-subtitle">{error}</p><Link className="button-secondary invite-back" to="/trips">Go to my trips <ArrowRight size={16} /></Link></section>
  if (!info) return <div className="loading-card"><span className="spinner" /> Checking invitation…</div>
  return <section className="invite-card"><span className="invite-icon"><Link2 size={20} /></span><p className="eyebrow">You’re invited</p><h1>Join {info.trip.name}</h1>
    {info.trip.destination && <p className="page-subtitle">{info.trip.destination}</p>}
    <div className="invite-summary"><span><Users size={17} /> {info.memberCount} {info.memberCount === 1 ? 'member' : 'members'} in this trip</span></div>
    <button className="button-primary" disabled={busy} onClick={join}>{busy ? 'Joining…' : 'Join trip'} <ArrowRight size={16} /></button>
  </section>
}
