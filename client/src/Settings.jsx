import { Check, Moon, Palette, Sun } from 'lucide-react'

export default function Settings({ theme, setTheme }) {
  const dark = theme === 'dark'
  return <div className="page-stack account-page">
    <div className="page-heading"><div><p className="eyebrow">Preferences</p><h1>Settings</h1><p className="page-subtitle">Shape the way SplitMate looks on this device.</p></div></div>
    <div className="settings-layout">
      <section className="settings-panel">
        <div className="account-card-heading"><span className="account-card-icon"><Palette size={17} /></span><div><h2>Appearance</h2><p>Choose a theme. Your choice is saved automatically.</p></div></div>
        <div className="theme-choice-grid" role="group" aria-label="Color theme">
          <button className={`theme-choice ${!dark ? 'selected' : ''}`} aria-pressed={!dark} onClick={() => setTheme('light')}>
            <span className="theme-preview light-preview"><Sun size={19} /><i /><i /><i /></span><span className="theme-choice-copy"><b>Light</b><small>Bright and clear</small></span>{!dark && <Check className="theme-check" size={17} />}
          </button>
          <button className={`theme-choice ${dark ? 'selected' : ''}`} aria-pressed={dark} onClick={() => setTheme('dark')}>
            <span className="theme-preview dark-preview"><Moon size={18} /><i /><i /><i /></span><span className="theme-choice-copy"><b>Dark</b><small>Easy on the eyes</small></span>{dark && <Check className="theme-check" size={17} />}
          </button>
        </div>
        <div className="settings-saved"><span><Check size={14} /></span>Preference saves automatically in this browser.</div>
      </section>
      <aside className="settings-tip-card"><span className="settings-tip-icon"><Palette size={18} /></span><h2>Make it yours</h2><p>Your theme applies across trips, balances, and account pages.</p></aside>
    </div>
  </div>
}
