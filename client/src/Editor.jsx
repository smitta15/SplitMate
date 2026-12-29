import { makeShares } from '../../server/src/utils/money.js'
import { money } from './api'

export default function Editor({ draft: d, trip, onChange, onSave, onCancel, busy, aiInstruction, setAiInstruction, onAIEdit, duplicateWarning, onSaveAnyway, onDismissDuplicate }) {
  const set = patch => onChange({ ...d, ...patch })
  let shares = [], problem = d.paidBy ? '' : 'Choose who paid'
  try { shares = makeShares(d, trip.members.map(m => m.id)) } catch (e) { problem = e.message }
  return <section className="expense-editor">
    <div className="editor-heading"><div><p className="eyebrow">Review and confirm</p><h2>{d._id ? 'Edit expense' : 'New expense'}</h2></div><span className="editor-badge">Draft</span></div>
    {d.input && <p className="editor-source">“{d.input}”</p>}
    {d._id && <div className="space-y-2 rounded-xl bg-stone-50 p-3">
      <label className="block text-sm font-medium">Ask AI to change this expense<textarea className="mt-1 w-full" rows="2" value={aiInstruction} onChange={e => setAiInstruction(e.target.value)} placeholder="Change the dinner amount to ₹2,000" /></label>
      <button className="button-secondary" disabled={busy || !aiInstruction.trim()} onClick={onAIEdit}>Preview AI changes</button>
    </div>}
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="editor-field">Description<input aria-label="Description" placeholder="Dinner" value={d.description} onChange={e => set({ description: e.target.value })} /></label>
      <label className="editor-field">Amount<input aria-label="Amount" placeholder="0.00" type="number" min="0.01" step="0.01" value={d.amount} onChange={e => set({ amount: e.target.value })} /></label>
      <label className="editor-field">Paid by<select aria-label="Paid by" value={d.paidBy} onChange={e => set({ paidBy: e.target.value })}>
        <option value="">Who paid?</option>{trip.members.map(m => <option key={m.id} value={m.id}>{m.name} paid</option>)}</select>
      </label><label className="editor-field">Split method<select aria-label="Split" value={d.splitType} onChange={e => set({ splitType: e.target.value })}>
        <option value="equal">Split equally</option><option value="custom">Custom amounts</option></select></label>
    </div>
    {trip.members.map(m => {
      const on = d.participants.includes(m.id), share = shares.find(s => s.member === m.id)
      return <div key={m.id} className="participant-row">
        <label className="participant-select"><input type="checkbox" checked={on} onChange={() => set({ participants: on ? d.participants.filter(x => x !== m.id) : [...d.participants, m.id] })} /><span>{m.name}</span></label>
        {on && d.splitType === 'custom'
          ? <input className="custom-share-input" type="number" min="0.01" step="0.01" aria-label={`${m.name}’s share`} value={d.customShares[m.id] ?? ''} onChange={e => set({ customShares: { ...d.customShares, [m.id]: e.target.value } })} />
          : <span className="participant-share">{share ? money(share.amount, trip.currency) : 'Excluded'}</span>}
      </div>
    })}
    {problem && <p className="split-error" role="alert">{problem}</p>}
    {!!duplicateWarning?.length && <div role="status" className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm">
      <p className="font-medium">This may match an existing expense. Review before saving.</p>
      {duplicateWarning.map(e => <p key={e.id}>{e.description} · {money(e.amountInMinorUnits, trip.currency)} · paid by {e.paidBy} · {new Date(e.date).toLocaleDateString()}</p>)}
      <div className="flex gap-2"><button className="primary" disabled={busy} onClick={onSaveAnyway}>Save anyway</button><button disabled={busy} onClick={onDismissDuplicate}>Review expense</button></div>
    </div>}
    <div className="editor-actions"><button className="button-secondary" onClick={onCancel}>Cancel</button><button className="button-primary" disabled={!!problem || busy} onClick={onSave}>{d._id ? 'Save changes' : 'Confirm expense'}</button></div>
  </section>
}
