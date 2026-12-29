import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Copy, Pencil, Plus, ReceiptText, Share2, Sparkles, Trash2, UserMinus, Users, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { api, message, money } from './api'
import Editor from './Editor.jsx'

export default function Trip() {
  const { id } = useParams()
  const [data, setData] = useState(), [draft, setDraft] = useState(), [note, setNote] = useState('')
  const [aiInstruction, setAiInstruction] = useState(''), [duplicateWarning, setDuplicateWarning] = useState([])
  const [text, setText] = useState(''), [me, setMe] = useState(''), [newName, setNewName] = useState(''), [busy, setBusy] = useState(false)
  const [refundEditing, setRefundEditing] = useState(''), [refundAmount, setRefundAmount] = useState('')
  const [payTarget, setPayTarget] = useState(), [payAmount, setPayAmount] = useState('')
  const [currentUser, setCurrentUser] = useState(), [invitations, setInvitations] = useState([]), [inviteUrl, setInviteUrl] = useState(''), [expiryDays, setExpiryDays] = useState(7)
  const [copied, setCopied] = useState(false)
  const [activity, setActivity] = useState([])
  const [removeTarget, setRemoveTarget] = useState('')
  const load = useCallback(() => api.get(`/trips/${id}`).then(r => setData(r.data)), [id])
  useEffect(() => { load().catch(e => setNote(message(e))) }, [load])
  useEffect(() => {
    const timer = setInterval(() => load().catch(() => {}), 15000)
    return () => clearInterval(timer)
  }, [load])
  useEffect(() => { api.get('/auth/me').then(r => setCurrentUser(r.data.user)).catch(() => {}) }, [])
  const isOwner = !!data && !!currentUser && String(data.trip.ownerId) === String(currentUser.id)
  useEffect(() => {
    if (isOwner) api.get(`/trips/${id}/invitations`).then(r => setInvitations(r.data)).catch(e => setNote(message(e)))
  }, [id, isOwner])
  useEffect(() => {
    if (data) api.get(`/trips/${id}/activity?limit=50`).then(r => setActivity(r.data)).catch(e => setNote(message(e)))
  }, [id, data])
  useEffect(() => {
    if (data && currentUser) {
      const own = data.trip.members.find(m => String(m.userId || '') === String(currentUser.id))
      if (own) setMe(value => value || own.id)
    }
  }, [data, currentUser])
  if (!data) return <div className="loading-card"><span className="spinner" /> {note || 'Loading trip…'}</div>
  const { trip, expenses, balances, transfers, payments, total } = data
  const name = x => trip.members.find(m => m.id === x)?.name
  const cash = v => money(v, trip.currency)
  const blank = () => ({ description: '', amount: '', paidBy: me, participants: trip.members.map(m => m.id), splitType: 'equal', customShares: {} })
  const run = async fn => {
    setBusy(true); setNote('')
    try { await fn(); await load() } catch (e) {
      const error = message(e)
      if (error === 'This member has financial history and cannot be removed') {
        setNote('')
        toast.custom(t => <div className={`financial-removal-toast ${t.visible ? 'toast-enter' : 'toast-leave'}`} role="alert">
          <span className="financial-toast-icon"><AlertTriangle size={18} /></span>
          <p>This member has financial history and cannot be removed.</p>
          <button type="button" className="financial-toast-close" aria-label="Dismiss notification" onClick={() => toast.dismiss(t.id)}><X size={16} /></button>
        </div>, { duration: 5000, position: 'top-right' })
      } else setNote(error)
    }
    setBusy(false)
  }
  const parse = () => run(async () => {
    try {
      const { data: r } = await api.post('/expenses/parse', { tripId: id, text, meId: me })
      setDraft({ ...r.draft, input: text }); setNote(r.question || '')
    } catch (e) { setDraft({ ...blank(), input: text }); throw e }
  })
  const save = force => run(async () => {
    if (!force) {
      const { data: result } = await api.post('/expenses/duplicates', { ...draft, tripId: id, excludeExpenseId: draft._id })
      if (result.possibleDuplicates.length) { setDuplicateWarning(result.possibleDuplicates); return }
    }
    await (draft._id ? api.put(`/expenses/${draft._id}`, draft) : api.post('/expenses', { ...draft, tripId: id }))
    setDraft(); setText(''); setDuplicateWarning([]); setAiInstruction('')
  })
  const runAIEdit = () => run(async () => {
    const { data: result } = await api.post(`/expenses/${draft._id}/ai-edit`, { instruction: aiInstruction })
    setDraft(result.draft); setNote(result.question || 'Review the proposed changes before saving.')
    setAiInstruction(''); setDuplicateWarning([])
  })
  const edit = e => setDraft({ _id: e._id, description: e.description, amount: e.amountInMinorUnits / 100, paidBy: e.paidBy,
    participants: e.participants, splitType: e.splitType, date: e.date, input: e.originalNaturalLanguageInput,
    customShares: Object.fromEntries(e.shares.map(s => [s.member, s.amount / 100])) })
  const myMember = trip.members.find(m => String(m.userId || '') === String(currentUser?.id))
  const pay = t => { setPayTarget(t); setPayAmount((t.amount / 100).toFixed(2)) }
  const requestPayment = () => run(async () => {
    await api.post('/settlements', { tripId: id, fromMember: payTarget.from, toMember: payTarget.to, amount: payAmount },
      { headers: { 'Idempotency-Key': crypto.randomUUID() } })
    setPayTarget(); setPayAmount('')
  })
  return <div className="page-stack trip-page">
    <Link className="trip-back-link" to="/trips"><ArrowLeft size={16} /> My trips</Link>
    <div className="trip-detail-heading"><div><p className="eyebrow">Shared trip</p><h1>{trip.name}</h1><div className="trip-detail-meta">
      {trip.destination && <span>{trip.destination}</span>}
      {trip.startDate && <span>{new Date(trip.startDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}{trip.endDate ? ` – ${new Date(trip.endDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}</span>}
      <span>{trip.members.length} people</span>
    </div></div><div className="trip-total-card"><span>Total expenses after refunds</span><strong>{cash(total)}</strong></div></div>

    {note && <div className="inline-error" role="alert">{note}</div>}
    <div className="trip-layout">
      <div className="trip-main-column">
        <section className="expense-composer">
          <div className="composer-title"><span className="composer-icon"><Sparkles size={17} /></span><div><h2>Add an expense</h2><p className="section-caption">Describe it naturally or enter it yourself.</p></div></div>
          <label className="composer-person">Who are you adding this as?<select value={me} onChange={e => setMe(e.target.value)}><option value="">Choose your name</option>{trip.members.map(m => <option key={m.id} value={m.id}>I am {m.name}</option>)}</select></label>
          <div className="composer-row"><input value={text} onChange={e => setText(e.target.value)} placeholder="Akshay paid ₹3,000 for dinner for everyone" aria-label="Describe an expense" /><button className="button-primary" disabled={!text.trim() || busy || !me} onClick={parse}>Preview expense <ArrowRight size={16} /></button></div>
          <button className="composer-manual" disabled={busy} onClick={() => setDraft(blank())}><Plus size={15} /> Add manually</button>
        </section>
        {draft && <Editor draft={draft} trip={trip} busy={busy} onChange={setDraft} onSave={() => save(false)} onSaveAnyway={() => save(true)}
          onCancel={() => { setDraft(); setDuplicateWarning([]); setAiInstruction('') }} aiInstruction={aiInstruction} setAiInstruction={setAiInstruction}
          onAIEdit={runAIEdit} duplicateWarning={duplicateWarning} onDismissDuplicate={() => setDuplicateWarning([])} />}

        <section className="expenses-panel"><div className="trip-section-title"><div><p className="eyebrow">The shared ledger</p><h2>Expenses <span className="count-pill">{expenses.length}</span></h2></div></div>
          {!expenses.length && <div className="compact-empty"><span className="empty-icon"><ReceiptText size={18} /></span><p>No expenses yet. Add the first one above.</p></div>}
          {expenses.map(e => <div key={e._id} className="expense-row">
            <div className="expense-row-main"><span className="expense-mini-icon"><ReceiptText size={16} /></span><div className="expense-row-copy"><b>{e.description}</b><small>{name(e.paidBy)} paid · {e.date ? new Date(e.date).toLocaleDateString() : 'Date not set'}</small></div><strong className="expense-amount">{cash(e.amountInMinorUnits)}</strong>
              <div className="expense-actions"><button aria-label={`Edit ${e.description}`} title="Edit expense" disabled={busy} onClick={() => edit(e)}><Pencil size={16} /></button><button aria-label={`Delete ${e.description}`} title="Delete expense" disabled={busy} onClick={() => window.confirm('Delete this expense? It will leave the balances, with its history retained.') && run(() => api.delete(`/expenses/${e._id}`))}><Trash2 size={16} /></button></div>
            </div>
            {e.refundedInMinorUnits > 0 && <p className="expense-refund">{cash(e.refundedInMinorUnits)} refunded · {cash(e.amountInMinorUnits - e.refundedInMinorUnits)} counted</p>}
            {(e.refunds?.length > 0 || e.history?.length > 0) && <details className="expense-detail-disclosure"><summary>Refunds and change history</summary>
              {e.refunds?.map(r => <p key={r.id}>{cash(r.amountInMinorUnits)} refund · {new Date(r.createdAt).toLocaleString()}</p>)}
              {e.history?.map((h, i) => <div key={`${h.at}-${i}`} className="history-entry"><b>{h.actorName || 'A member'}</b> {h.action} this expense. Previous: {h.snapshot.description}, {name(h.snapshot.paidBy)} paid {cash(h.snapshot.amountInMinorUnits)} for {h.snapshot.participants.length} people.<time>{new Date(h.at).toLocaleString()}</time></div>)}
            </details>}
            {refundEditing === e._id ? <div className="inline-panel refund-form"><label>Refund amount<input type="number" min="0.01" max={(e.amountInMinorUnits - (e.refundedInMinorUnits || 0)) / 100} step="0.01" value={refundAmount} onChange={ev => setRefundAmount(ev.target.value)} /></label><button className="button-primary" disabled={busy || !refundAmount} onClick={() => run(async () => { await api.post(`/expenses/${e._id}/refunds`, { amount: refundAmount }); setRefundEditing(''); setRefundAmount('') })}>Record refund</button><button className="button-secondary" disabled={busy} onClick={() => setRefundEditing('')}>Cancel</button></div> : <button className="refund-link" disabled={busy || (e.refundedInMinorUnits || 0) >= e.amountInMinorUnits} onClick={() => { setRefundEditing(e._id); setRefundAmount('') }}>Record a refund</button>}
          </div>)}
        </section>

        <section className="activity-panel"><div className="trip-section-title"><div><p className="eyebrow">What changed</p><h2>Recent activity</h2></div></div>
          {!activity.length ? <p className="soft-empty">Trip activity will appear here.</p> : activity.map(item => <article key={item._id} className="activity-item"><span className="activity-dot" /><div><p><b>{item.actorName}</b> {item.description}</p><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time></div></article>)}
        </section>
      </div>

      <aside className="trip-side-column">
        <section className="settlement-panel"><div className="trip-section-title"><div><p className="eyebrow">Settle up</p><h2>Who pays whom</h2></div><span className="settlement-icon"><Users size={17} /></span></div>
          {!transfers.length && <div className="settled-state"><span><Check size={18} /></span><div><b>All settled</b><small>Everyone is square for now.</small></div></div>}
          {transfers.map(t => {
            const pending = payments.some(p => p.status === 'pending' && p.fromMember === t.from && p.toMember === t.to)
            return <div key={t.from + t.to} className="transfer-row"><div><b>{name(t.from)}</b><small>pays {name(t.to)}</small></div><strong>{cash(t.amount)}</strong>{myMember?.id === t.from && <button className="settle-action" disabled={busy || pending} onClick={() => pay(t)}>{pending ? 'Pending' : 'Record'}</button>}</div>
          })}
          {payTarget && <div className="inline-panel payment-compose"><label>Amount to {name(payTarget.to)}<input type="number" min="0.01" max={payTarget.amount / 100} step="0.01" value={payAmount} onChange={e => setPayAmount(e.target.value)} /></label><p>The receiver confirms after they receive the money. This only records it.</p><div><button className="button-primary" disabled={busy || !payAmount} onClick={requestPayment}>Request confirmation</button><button className="button-secondary" onClick={() => setPayTarget()}>Cancel</button></div></div>}
          {!!payments.length && <div className="payment-history"><p className="subsection-label">Payment requests</p>{payments.map(p => <div key={p._id} className="payment-row"><div><b>{name(p.fromMember)} → {name(p.toMember)}</b><small>{cash(p.amountInMinorUnits)} · {p.status === 'paid' ? 'Confirmed' : p.status === 'rejected' ? 'Rejected' : 'Awaiting confirmation'}</small></div>{p.status === 'pending' && myMember?.id === p.toMember && <div className="payment-buttons"><button className="confirm-button" disabled={busy} onClick={() => run(() => api.patch(`/settlements/${p._id}/paid`))}>Confirm</button><button className="reject-button" disabled={busy} onClick={() => run(() => api.post(`/settlements/${p._id}/reject`))}>Reject</button></div>}</div>)}</div>}
          {!myMember && <p className="section-caption">Join this trip with your account to request or confirm payments.</p>}
        </section>

        <section className="balances-panel"><div className="trip-section-title"><div><p className="eyebrow">Current position</p><h2>Balances</h2></div></div>
          {trip.members.map(m => <div key={m.id} className="balance-row"><span>{m.name}</span><span className={balances[m.id] < 0 ? 'balance-owes' : balances[m.id] ? 'balance-gets' : 'balance-even'}>{balances[m.id] < 0 ? `owes ${cash(-balances[m.id])}` : balances[m.id] ? `gets ${cash(balances[m.id])}` : 'settled'}</span></div>)}
        </section>

        <section className="members-panel"><div className="trip-section-title"><div><p className="eyebrow">The group</p><h2>Members <span className="count-pill">{trip.members.length}</span></h2></div><span className="members-icon"><Users size={17} /></span></div>
          {trip.members.map(m => <div key={m.id} className="member-row"><span className="person-label"><span className="person-dot">{m.name.slice(0, 1).toUpperCase()}</span><span>{m.name}</span></span>{m.userId ? <span className="joined-label"><Check size={13} /> Joined</span> : <span className="guest-label">Invited</span>}{isOwner && String(m.userId || '') !== String(currentUser?.id) && (removeTarget === m.id ? <span className="member-remove-confirm"><span>Remove {m.name}?</span><button className="button-secondary" disabled={busy} onClick={() => setRemoveTarget('')}>Cancel</button><button className="reject-button" disabled={busy} onClick={() => run(async () => { await api.delete(`/trips/${id}/members/${m.id}`); setRemoveTarget('') })}>Remove</button></span> : <button className="member-remove" title={`Remove ${m.name}`} aria-label={`Remove ${m.name}`} disabled={busy} onClick={() => setRemoveTarget(m.id)}><UserMinus size={15} /></button>)}</div>)}
          {isOwner && <div className="invite-tools"><label>Add a person<input maxLength="40" placeholder="Friend’s name" value={newName} onChange={e => setNewName(e.target.value)} /></label><button className="button-secondary" disabled={!newName.trim() || busy} onClick={() => run(async () => { await api.put(`/trips/${id}`, { addMembers: [newName] }); setNewName('') })}><Plus size={15} /> Add member</button>
            <label>Invitation expires<select value={expiryDays} onChange={e => setExpiryDays(Number(e.target.value))}><option value={1}>1 day</option><option value={7}>7 days</option><option value={30}>30 days</option></select></label><button className="invite-button" disabled={busy} onClick={() => run(async () => { const r = await api.post(`/trips/${id}/invitations`, { expiresInDays: expiryDays }); setInviteUrl(r.data.url); const list = await api.get(`/trips/${id}/invitations`); setInvitations(list.data) })}><Share2 size={15} /> Create invite link</button>
            {inviteUrl && <div className="share-link"><input readOnly aria-label="Invitation link" value={inviteUrl} onFocus={e => e.target.select()} /><button className="icon-button" aria-label="Copy invitation link" title={copied ? 'Copied' : 'Copy link'} onClick={async () => { try { await navigator.clipboard.writeText(inviteUrl); setCopied(true); setTimeout(() => setCopied(false), 1800) } catch { setCopied(false) } }}><Copy size={15} /></button></div>}
            {invitations.filter(i => !i.revokedAt && new Date(i.expiresAt) > new Date()).map(i => <div key={i._id} className="active-invite"><span>Link active until {new Date(i.expiresAt).toLocaleDateString()}</span><button className="member-remove" title="Revoke invitation" aria-label="Revoke invitation" onClick={() => run(async () => { await api.patch(`/trips/${id}/invitations/${i._id}/revoke`); setInvitations(invitations.map(x => x._id === i._id ? { ...x, revokedAt: new Date().toISOString() } : x)) })}><X size={15} /></button></div>)}
          </div>}
        </section>
      </aside>
    </div>
  </div>
}
