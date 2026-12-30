import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { api, message } from './api'

export default function Auth({ onUser }) {
  const location = useLocation(), { pathname, search } = location, go = useNavigate()
  const mode = pathname.slice(1)
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [note, setNote] = useState(location.state?.notice || ''), [busy, setBusy] = useState(false)
  const set = (key, value) => setForm({ ...form, [key]: value })
  const submit = async e => {
    e.preventDefault(); setBusy(true); setNote('')
    try {
      if (mode === 'forgot-password') {
        const r = await api.post('/auth/forgot-password', { email: form.email }); setNote(r.data.message)
      } else if (mode === 'reset-password') {
        const r = await api.post('/auth/reset-password', { token: new URLSearchParams(search).get('token'), password: form.password })
        go('/login', { replace: true, state: { notice: r.data.message } })
      } else {
        const r = await api.post(`/auth/${mode}`, form); onUser(r.data.user); go(location.state?.from || '/', { replace: true })
      }
    } catch (e) { setNote(message(e)) }
    finally { setBusy(false) }
  }
  const signup = mode === 'signup', forgot = mode === 'forgot-password', reset = mode === 'reset-password'
  const title = signup ? 'Create your account' : forgot ? 'Reset your password' : reset ? 'Choose a new password' : 'Welcome back'
  return <section className="auth-card">
    <p className="eyebrow">Your trips, in sync</p><h1>{title}</h1>
    <p className="auth-intro">{signup ? 'Create an account to plan trips and keep shared expenses clear.' : forgot ? 'Enter your email and we’ll send a secure reset link if an account exists.' : reset ? 'Choose a new password for your SplitMate account.' : 'Sign in to pick up where your group left off.'}</p>
    <form className="auth-form" onSubmit={submit}>
      {signup && <label>Name<input autoComplete="name" required maxLength="40" value={form.name} onChange={e => set('name', e.target.value)} /></label>}
      {!reset && <label>Email<input type="email" autoComplete="email" required value={form.email} onChange={e => set('email', e.target.value)} /></label>}
      {!forgot && <label>{reset ? 'New password' : 'Password'}<input type="password" autoComplete={signup || reset ? 'new-password' : 'current-password'} minLength="10" maxLength="128" required value={form.password} onChange={e => set('password', e.target.value)} /></label>}
      <button className="button-primary" disabled={busy}>{busy ? 'Please wait…' : title}</button>
    </form>
    {note && <p role="status" className="auth-message">{note}</p>}
    <div className="auth-links">
      {mode !== 'login' && !reset && <Link to="/login" state={location.state}>Log in</Link>}
      {mode !== 'signup' && !forgot && !reset && <Link to="/signup" state={location.state}>Create account</Link>}
      {mode === 'login' && <Link to="/forgot-password">Forgot password?</Link>}
      {mode === 'reset-password' && <Link to="/login">Back to log in</Link>}
    </div>
  </section>
}
