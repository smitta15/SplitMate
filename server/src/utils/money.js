// All money is integer minor units (paise).
export class Invalid extends Error { status = 400 }
export const check = (ok, message) => { if (!ok) throw new Invalid(message) }

export function toMinor(value) {
  const n = Number(value), m = Math.round(n * 100)
  check(Number.isFinite(n) && m > 0 && m <= 1e11 && Math.abs(n * 100 - m) < 1e-4,
    'Enter an amount above zero with at most 2 decimals')
  return m
}

export function makeShares({ amount, participants, splitType, customShares }, memberIds) {
  const total = toMinor(amount)
  const chosen = memberIds.filter(id => participants?.includes(id)) // member order = stable rounding
  check(chosen.length && chosen.length === participants.length, 'Choose valid, unique participants')
  if (splitType === 'equal') {
    const base = Math.floor(total / chosen.length), extra = total % chosen.length
    return chosen.map((member, i) => ({ member, amount: base + (i < extra ? 1 : 0) }))
  }
  check(splitType === 'custom', 'Unknown split type')
  const shares = chosen.map(member => ({ member, amount: toMinor(customShares?.[member]) }))
  check(shares.reduce((s, x) => s + x.amount, 0) === total, 'Custom shares must add up to the total')
  return shares
}

export function balances(memberIds, expenses, payments = []) {
  const net = Object.fromEntries(memberIds.map(id => [id, 0]))
  for (const e of expenses) {
    net[e.paidBy] += e.amountInMinorUnits
    for (const s of e.shares) net[s.member] -= s.amount
  }
  for (const p of payments.filter(p => p.status === 'paid')) {
    net[p.fromMember] += p.amountInMinorUnits
    net[p.toMember] -= p.amountInMinorUnits
  }
  return net
}

// Allocate a partial merchant refund proportionally to the original shares.
// BigInt keeps the intermediate multiplication exact for large paise values.
export function makeRefundShares(expense, priorRefunds, amount) {
  const refundTotal = toMinor(amount)
  const refunded = priorRefunds.reduce((sum, r) => sum + r.amountInMinorUnits, 0)
  const remainingTotal = expense.amountInMinorUnits - refunded
  check(refundTotal <= remainingTotal, 'Refund exceeds the refundable amount')
  const remaining = expense.shares.map(s => ({
    member: s.member,
    amount: s.amount - priorRefunds.reduce((sum, r) => sum + (r.shares.find(x => x.member === s.member)?.amount || 0), 0)
  }))
  check(remaining.every(s => s.amount >= 0) && remaining.reduce((sum, s) => sum + s.amount, 0) === remainingTotal,
    'Recorded refunds do not match the original shares')
  const shares = remaining.map(s => ({
    member: s.member,
    amount: Number((BigInt(refundTotal) * BigInt(s.amount)) / BigInt(remainingTotal))
  }))
  let left = refundTotal - shares.reduce((sum, s) => sum + s.amount, 0)
  while (left > 0) {
    let progressed = false
    for (let i = 0; left > 0 && i < shares.length; i++) {
      if (shares[i].amount < remaining[i].amount) { shares[i].amount++; left--; progressed = true }
    }
    check(progressed, 'Refund shares could not be allocated')
  }
  return shares.filter(s => s.amount > 0)
}

// Greedy: largest debtor pays largest creditor. At most n-1 transfers.
export function settle(net) {
  const list = Object.entries(net).map(([id, v]) => ({ id, v }))
  check(list.reduce((s, x) => s + x.v, 0) === 0, 'Balances do not sum to zero')
  const transfers = []
  for (;;) {
    const from = list.reduce((a, b) => (b.v < a.v ? b : a), { v: 0 })
    const to = list.reduce((a, b) => (b.v > a.v ? b : a), { v: 0 })
    if (!from.v || !to.v) return transfers
    const amount = Math.min(-from.v, to.v)
    transfers.push({ from: from.id, to: to.id, amount })
    from.v += amount
    to.v -= amount
  }
}
