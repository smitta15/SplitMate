import test from 'node:test'
import assert from 'node:assert/strict'
import { makeShares, makeRefundShares, balances, settle } from '../src/utils/money.js'
import { toDraft } from '../src/services/draft.js'
import { isPossibleDuplicate } from '../src/services/duplicates.js'

const ids = ['s', 'a', 'r', 'p', 'k', 'm']
const expense = (paidBy, amount, participants = ids, splitType = 'equal', customShares) => ({
  paidBy, amountInMinorUnits: amount * 100, shares: makeShares({ amount, participants, splitType, customShares }, ids) })
const amounts = e => e.shares.map(s => s.amount)

test('equal, excluded and rounding', () => {
  assert.deepEqual(amounts(expense('a', 3000)), Array(6).fill(50000))
  assert.deepEqual(expense('a', 900, ['s', 'r', 'p']).shares.map(s => s.member), ['s', 'r', 'p'])
  assert.deepEqual(amounts(expense('a', 100, ['p', 's', 'r'])), [3334, 3333, 3333])
})
test('unequal split must match the total', () => {
  assert.deepEqual(amounts(expense('a', 10, ['s', 'a'], 'custom', { s: 3, a: 7 })), [300, 700])
  assert.throws(() => expense('a', 10, ['s', 'a'], 'custom', { s: 3, a: 6 }))
  assert.throws(() => expense('a', 10, ['s', 'zz']))
})
test('multiple payers, deletion, payments', () => {
  const list = [expense('a', 600), expense('k', 300, ['s', 'r'])]
  assert.deepEqual(balances(ids, list), { s: -25000, a: 50000, r: -25000, p: -10000, k: 20000, m: -10000 })
  assert.equal(balances(ids, list.slice(0, 1)).k, -10000)
  const paid = { status: 'paid', fromMember: 's', toMember: 'a', amountInMinorUnits: 25000 }
  assert.equal(balances(ids, list, [paid]).s, 0)
  assert.equal(balances(ids, list, [{ ...paid, status: 'pending' }]).s, -25000)
  assert.equal(balances(ids, list, [{ ...paid, status: 'rejected' }]).s, -25000)
})
test('partial confirmed payments reduce debt; pending and rejected requests do not', () => {
  const e = expense('a', 20, ['a', 's'])
  const payment = { fromMember: 's', toMember: 'a', amountInMinorUnits: 400, status: 'paid' }
  assert.equal(balances(ids, [e], [payment]).s, -600)
  assert.equal(balances(ids, [e], [{ ...payment, status: 'pending' }]).s, -1000)
  assert.equal(balances(ids, [e], [{ ...payment, status: 'rejected' }]).s, -1000)
})
test('settlement matches the worked example', () => {
  assert.deepEqual(settle({ s: -1000, a: 2000, r: -500, p: -500, k: 500, m: -500 }).map(t => [t.from, t.to, t.amount]),
    [['s', 'a', 1000], ['r', 'a', 500], ['p', 'a', 500], ['m', 'k', 500]])
  assert.deepEqual(settle({ a: 0, b: 0 }), [])
})
test('AI output is validated', () => {
  const members = [{ id: 'a', name: 'Akshay' }, { id: 's', name: 'Sujana' }]
  const ai = { amount: 6000, payer: 'Akshay', participants: ['Sujana'], splitType: 'custom', customShares: { Sujana: 1500 }, payerCoversRest: true }
  assert.deepEqual(toDraft(ai, members, 'INR').draft.customShares, { s: 1500, a: 4500 })
  assert.match(toDraft({ ...ai, payer: 'Zed' }, members, 'INR').question, /Zed/)
  assert.match(toDraft({ ...ai, amount: null }, members, 'INR').question, /amount/)
})

test('partial refunds allocate deterministic shares and never exceed the expense', () => {
  const e = { amountInMinorUnits: 1000, shares: makeShares({ amount: 10, participants: ['s', 'a', 'r'], splitType: 'equal' }, ids) }
  const first = { amountInMinorUnits: 500, shares: makeRefundShares(e, [], 5) }
  assert.deepEqual(first.shares, [{ member: 's', amount: 168 }, { member: 'a', amount: 166 }, { member: 'r', amount: 166 }])
  const second = { amountInMinorUnits: 500, shares: makeRefundShares(e, [first], 5) }
  const returned = new Map([...first.shares, ...second.shares].map(s => [s.member, (first.shares.find(x => x.member === s.member)?.amount || 0) + (second.shares.find(x => x.member === s.member)?.amount || 0)]))
  assert.deepEqual([...returned.values()], [334, 333, 333])
  assert.throws(() => makeRefundShares(e, [first, second], 0.01), /refundable amount/)
})

test('duplicate warning requires similar description, amount, payer, and date', () => {
  const now = new Date('2026-06-12T12:00:00Z')
  const candidate = { description: 'Dinner at River Cafe', amountInMinorUnits: 12500, paidBy: 'a', date: null }
  const prior = { ...candidate, description: 'Dinner River Cafe', createdAt: now }
  assert.equal(isPossibleDuplicate(prior, candidate, now), true)
  assert.equal(isPossibleDuplicate({ ...prior, paidBy: 's' }, candidate, now), false)
  assert.equal(isPossibleDuplicate({ ...prior, amountInMinorUnits: 20000 }, candidate, now), false)
  assert.equal(isPossibleDuplicate({ ...prior, createdAt: new Date(now.getTime() - 3 * 86400000) }, candidate, now), false)
})
