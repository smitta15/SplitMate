import { makeShares, toMinor } from '../utils/money.js'

// Turns untrusted AI output into an editable draft, or a question.
export function toDraft(ai, members, currency) {
  const unknown = []
  const find = name => {
    const m = members.find(m => m.name.toLowerCase() === String(name).trim().toLowerCase())
    if (!m && name) unknown.push(name)
    return m?.id
  }
  const draft = {
    amount: ai.amount ?? '', description: String(ai.description || 'Expense').slice(0, 100),
    paidBy: (ai.payer && find(ai.payer)) || '',
    participants: [...new Set((Array.isArray(ai.participants) ? ai.participants : []).map(find).filter(Boolean))],
    splitType: ai.splitType === 'custom' ? 'custom' : 'equal', customShares: {}, date: ai.date || ''
  }
  for (const [name, v] of Object.entries(ai.customShares || {})) {
    const id = find(name)
    if (id) draft.customShares[id] = Number(v)
  }
  let question = unknown.length ? `I don't know ${unknown.join(', ')}. Choose the right member.`
    : ai.requiresClarification ? String(ai.clarificationQuestion || 'Please check the details.')
    : !draft.amount ? 'What was the amount?' : !draft.paidBy ? 'Who paid?'
    : ai.currency && ai.currency !== currency ? `This trip uses ${currency}. Enter the converted amount.` : null
  try {
    if (!question) {
      if (draft.splitType === 'custom' && ai.payerCoversRest) {
        const used = Object.values(draft.customShares).reduce((s, v) => s + toMinor(v), 0)
        const rest = toMinor(draft.amount) - used
        if (rest > 0) {
          draft.customShares[draft.paidBy] = (rest + Math.round((draft.customShares[draft.paidBy] || 0) * 100)) / 100
          if (!draft.participants.includes(draft.paidBy)) draft.participants.push(draft.paidBy)
        }
      }
      makeShares(draft, members.map(m => m.id))
    }
  } catch (e) { question = e.message }
  return { draft, question }
}
