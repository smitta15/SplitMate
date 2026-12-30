import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Link, NavLink, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { LayoutDashboard, LogOut, Map, Settings as SettingsIcon, Split, UserRound } from 'lucide-react'
import { ToastContainer } from 'react-toastify'
import 'react-toastify/dist/ReactToastify.css'
import Dashboard from './Dashboard.jsx'
import Trips from './Trips.jsx'
import Trip from './Trip.jsx'
import Auth from './Auth.jsx'
import Invite from './Invite.jsx'
import Profile from './Profile.jsx'
import Settings from './Settings.jsx'
import { api } from './api.js'
import './index.css'

function App() {
  const [user, setUser] = useState(null), [ready, setReady] = useState(false), go = useNavigate(), location = useLocation()
  const [theme, setTheme] = useState(() => localStorage.getItem('splitmate-theme') === 'dark' ? 'dark' : 'light')
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    localStorage.setItem('splitmate-theme', theme)
  }, [theme])
  useEffect(() => { api.get('/auth/me').then(r => setUser(r.data.user)).catch(() => {}).finally(() => setReady(true)) }, [])
  const logout = async () => { try { await api.post('/auth/logout') } finally { setUser(null); go('/login') } }
  const isAuthPage = ['/login', '/signup', '/forgot-password', '/reset-password'].includes(location.pathname)
  return <div className="app-root">
    <ToastContainer position="top-right" autoClose={3500} newestOnTop closeOnClick pauseOnFocusLoss theme={theme} />
    <header className="site-header">
      <div className="site-header-inner">
        <Link to={user ? '/' : '/login'} className="brand"><span className="brand-mark"><Split size={20} strokeWidth={2.5} /></span><span>splitmate</span></Link>
        {user && <nav aria-label="Main navigation" className="main-nav">
          <NavLink to="/" end className={({ isActive }) => isActive ? 'nav-item selected' : 'nav-item'}><LayoutDashboard size={16} /> Overview</NavLink>
          <NavLink to="/trips" className={({ isActive }) => isActive ? 'nav-item selected' : 'nav-item'}><Map size={16} /> My trips</NavLink>
          <NavLink to="/profile" className={({ isActive }) => isActive ? 'nav-item selected' : 'nav-item'}><UserRound size={16} /> Profile</NavLink>
          <NavLink to="/settings" className={({ isActive }) => isActive ? 'nav-item selected' : 'nav-item'}><SettingsIcon size={16} /> Settings</NavLink>
        </nav>}
        {user && <div className="header-user"><span className="user-avatar">{user.name.slice(0, 1).toUpperCase()}</span><span className="header-user-name">{user.name}</span><button className="logout-button" aria-label="Log out" title="Log out" onClick={logout}><LogOut size={17} /></button></div>}
      </div>
    </header>
    <main className={user ? 'app-content' : 'app-content auth-content'}>
      {!ready && !isAuthPage ? <div className="loading-card"><span className="spinner" /> Loading SplitMate…</div> : <Routes>
        <Route path="/login" element={<Auth onUser={setUser} />} /><Route path="/signup" element={<Auth onUser={setUser} />} />
        <Route path="/forgot-password" element={<Auth onUser={setUser} />} /><Route path="/reset-password" element={<Auth onUser={setUser} />} />
        <Route path="/" element={user ? <Dashboard user={user} /> : <Navigate to="/login" state={{ from: location }} replace />} />
        <Route path="/trips" element={user ? <Trips user={user} /> : <Navigate to="/login" state={{ from: location }} replace />} />
        <Route path="/trips/:id" element={user ? <Trip /> : <Navigate to="/login" state={{ from: location }} replace />} />
        <Route path="/invite/:token" element={<Invite />} />
        <Route path="/profile" element={user ? <Profile user={user} onUser={setUser} /> : <Navigate to="/login" state={{ from: location }} replace />} />
        <Route path="/settings" element={user ? <Settings theme={theme} setTheme={setTheme} /> : <Navigate to="/login" state={{ from: location }} replace />} />
        <Route path="*" element={<Navigate to={user ? '/' : '/login'} replace />} />
      </Routes>}
    </main>
  </div>
}

createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>)
