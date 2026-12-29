import { useEffect, useState } from 'react'
import { AtSign, Check, CircleUserRound, UserRound } from 'lucide-react'
import { api, message } from './api'

export default function Profile({ user, onUser }) {
  const [name, setName] = useState(user.name), [note, setNote] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => setName(user.name), [user.name])
  const save = async e => {
    e.preventDefault(); setBusy(true); setNote('')
    try { const r = await api.patch('/auth/profile', { name }); onUser(r.data.user); setNote('Profile updated.') }
    catch (e) { setNote(message(e)) } finally { setBusy(false) }
  }
  return <div className="page-stack account-page">
    <div className="page-heading"><div><p className="eyebrow">Account</p><h1>Your profile</h1><p className="page-subtitle">Manage the details your trip groups see.</p></div></div>
    <div className="profile-layout">
      <section className="profile-identity-card">
        <div className="profile-avatar" aria-hidden="true">{(user.name || user.email || '?').trim().slice(0, 1).toUpperCase()}</div>
        <p className="eyebrow">SplitMate member</p><h2>{user.name}</h2><p className="profile-email">{user.email}</p>
        <div className="profile-identity-foot"><Check size={15} /> Account details are private</div>
      </section>
      <section className="profile-panel">
        <div className="account-card-heading"><span className="account-card-icon"><UserRound size={17} /></span><div><h2>Personal details</h2><p>Update how your name appears to other members.</p></div></div>
        <form className="profile-form" onSubmit={save}>
          <label><span>Display name</span><div className="account-input-wrap"><CircleUserRound size={16} /><input required maxLength="40" value={name} onChange={e => setName(e.target.value)} /></div><small>Used on trip member lists and activity.</small></label>
          <label><span>Email address</span><div className="account-input-wrap readonly"><AtSign size={16} /><input type="email" value={user.email} readOnly /></div><small>Your sign-in email cannot be changed here.</small></label>
          <div className="profile-form-footer"><button className="button-primary" disabled={busy || !name.trim() || name.trim() === user.name}>{busy ? 'Saving…' : 'Save changes'}</button>{note && <p role="status" className={`account-notice ${note === 'Profile updated.' ? 'success' : 'error'}`}><Check size={15} />{note}</p>}</div>
        </form>
      </section>
    </div>
  </div>
}
