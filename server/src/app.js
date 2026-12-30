import express from 'express'
import cors from 'cors'
import mongoose from 'mongoose'
import { randomUUID } from 'node:crypto'
import { Trip, Expense, Settlement, Invitation, Activity } from './models/index.js'
import { check, toMinor, makeShares, makeRefundShares, balances, settle } from './utils/money.js'
import { parseExpense, proposeExpenseEdit } from './services/gemini.js'
import { toDraft } from './services/draft.js'
import { isPossibleDuplicate } from './services/duplicates.js'
import { User, Session as AuthSession } from './models/index.js'
import { clearSessionCookie, createSession, hashPassword, hashToken, revokeSession, sendResetEmail, sessionCookie, sessionUser, token, verifyPassword } from './services/auth.js'

export const app = express()
const clientOrigin = (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, '')
app.disable('x-powered-by')
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff')
  res.set('Referrer-Policy', 'same-origin')
  res.set('X-Frame-Options', 'DENY')
  if (process.env.NODE_ENV === 'production') res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  next()
})
app.use(cors({ origin: clientOrigin, credentials: true }), express.json({ limit: '20kb' }))
app.use('/api', (req, res, next) => { req.body ||= {}; next() })
app.get('/health', (req, res) => res.status(mongoose.connection.readyState === 1 ? 200 : 503)
  .json({ status: mongoose.connection.readyState === 1 ? 'ok' : 'database-unavailable' }))
app.use('/api', (req, res, next) => {
  if (req.headers.origin && req.headers.origin !== clientOrigin) return res.status(403).json({ error: 'Origin is not allowed' })
  next()
})
app.use('/api', (req, res, next) => mongoose.connection.readyState === 1 ? next()
  : res.status(503).json({ error: 'Database is not connected' }))

const limits = new Map()
function rateLimit(max, windowMs, bucket) {
  return (req, res, next) => {
    const key = `${req.ip}:${bucket || req.path}`, now = Date.now(), current = limits.get(key)
    if (limits.size > 5000) {
      for (const [k, v] of limits) if (v.until <= now) limits.delete(k)
      while (limits.size > 5000) limits.delete(limits.keys().next().value)
    }
    if (!current || current.until <= now) limits.set(key, { count: 1, until: now + windowMs })
    else if (++current.count > max) return res.status(429).json({ error: 'Too many requests. Try again shortly.' })
    next()
  }
}
const authCookie = req => req.headers.cookie?.split(';').map(x => x.trim()).find(x => x.startsWith('splitmate_session='))?.slice('splitmate_session='.length)
const publicUser = u => ({ id: u._id, name: u.name, email: u.email })
const emailValue = value => typeof value === 'string' ? value.trim().toLowerCase() : ''
function validPassword(password) {
  check(typeof password === 'string' && password.length >= 10 && password.length <= 128,
    'Password must be 10 to 128 characters')
}
async function requireAuth(req, res, next) {
  try {
    const user = await sessionUser(authCookie(req))
    if (!user) return res.status(401).json({ error: 'Please log in to continue' })
    req.user = user
    next()
  } catch (e) { next(e) }
}

app.post('/api/auth/signup', rateLimit(10, 15 * 60 * 1000), async (req, res) => {
  const name = text(req.body.name, 40), email = emailValue(req.body.email), password = req.body.password
  check(name, 'Name is required')
  check(email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Enter a valid email address')
  validPassword(password)
  const user = await User.create({ name, email, passwordHash: await hashPassword(password) })
  const session = await createSession(user._id)
  sessionCookie(res, session.raw, session.expiresAt)
  res.status(201).json({ user: publicUser(user) })
})
app.post('/api/auth/login', rateLimit(10, 15 * 60 * 1000), async (req, res) => {
  const email = emailValue(req.body.email), password = req.body.password
  const user = await User.findOne({ email }).select('+passwordHash')
  const matches = await verifyPassword(typeof password === 'string' ? password : '', user?.passwordHash || `dummy:${'0'.repeat(128)}`)
  if (!user || !matches)
    return res.status(401).json({ error: 'Email or password is incorrect' })
  const session = await createSession(user._id)
  sessionCookie(res, session.raw, session.expiresAt)
  res.json({ user: publicUser(user) })
})
app.post('/api/auth/logout', async (req, res) => {
  await revokeSession(authCookie(req)); clearSessionCookie(res); res.status(204).end()
})
app.post('/api/auth/forgot-password', rateLimit(5, 15 * 60 * 1000), async (req, res) => {
  if (!process.env.RESEND_API_KEY || !process.env.RESET_FROM_EMAIL)
    throw Object.assign(new Error('Password reset email is not configured yet'), { status: 503 })
  const email = emailValue(req.body.email)
  const user = await User.findOne({ email }).select('+resetTokenHash +resetExpiresAt')
  if (user) {
    const raw = token()
    user.resetTokenHash = hashToken(raw); user.resetExpiresAt = new Date(Date.now() + 30 * 60 * 1000)
    await user.save()
    try { await sendResetEmail(user, raw) } catch (e) { console.error('Reset email delivery:', e.message) }
  }
  res.json({ message: 'If that email has an account, password reset instructions have been sent.' })
})
app.post('/api/auth/reset-password', rateLimit(10, 15 * 60 * 1000), async (req, res) => {
  const raw = req.body.token, password = req.body.password
  check(typeof raw === 'string' && raw.length >= 40 && raw.length <= 100, 'Reset link is invalid or expired')
  validPassword(password)
  const user = await User.findOneAndUpdate(
    { resetTokenHash: hashToken(raw), resetExpiresAt: { $gt: new Date() } },
    { $set: { passwordHash: await hashPassword(password) }, $unset: { resetTokenHash: 1, resetExpiresAt: 1 } },
    { new: true }
  )
  check(user, 'Reset link is invalid or expired')
  await AuthSession.deleteMany({ userId: user._id })
  res.json({ message: 'Password updated. Please log in again.' })
})
// Invitation details are safe to preview without an account. Joining remains authenticated below.
app.get('/api/invitations/:token', async (req, res) => {
  const invite = await Invitation.findOne({ tokenHash: hashToken(req.params.token), revokedAt: null, expiresAt: { $gt: new Date() } })
  check(invite, 'Invitation is invalid or expired')
  const trip = await Trip.findById(invite.tripId)
  check(trip, 'Invitation is invalid or expired')
  res.json({ trip: { id: trip._id, name: trip.name, destination: trip.destination }, memberCount: trip.members.length })
})
app.use('/api', requireAuth)
app.get('/api/auth/me', (req, res) => res.json({ user: publicUser(req.user) }))
app.patch('/api/auth/profile', async (req, res) => {
  const name = text(req.body.name, 40)
  check(name, 'Name is required')
  const user = await User.findById(req.user._id)
  user.name = name
  await user.save()
  res.json({ user: publicUser(user) })
})

const text = (v, max = 80) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const forbid = message => { throw Object.assign(new Error(message), { status: 403 }) }
async function find(Model, value, user) {
  check(mongoose.isValidObjectId(value), 'Invalid ID')
  const doc = await Model.findById(value)
  if (!doc) throw Object.assign(new Error('Not found'), { status: 404 })
  if (Model === Trip && user) {
    const allowed = String(doc.ownerId || '') === String(user._id) || doc.members.some(m => String(m.userId || '') === String(user._id))
    if (!allowed) forbid('You do not have access to this trip')
  }
  return doc
}
function addMembers(current, names) {
  check(Array.isArray(names), 'Members must be a list')
  const all = [...current]
  for (const raw of names) {
    const name = text(raw, 40)
    check(name && !all.some(m => m.name.toLowerCase() === name.toLowerCase()), 'Member names must be filled in and unique')
    all.push({ id: randomUUID(), name })
  }
  check(all.length >= 2 && all.length <= 100, 'A trip needs 2 to 100 members')
  return all
}
function tripFields(b) {
  check(text(b.name), 'Trip name is required')
  check(!b.startDate || !b.endDate || b.endDate >= b.startDate, 'End date is before start date')
  return { name: text(b.name), destination: text(b.destination), startDate: b.startDate || null, endDate: b.endDate || null }
}
async function summary(trip) {
  const [expenses, payments] = await Promise.all([
    Expense.find({ tripId: trip._id, deletedAt: null }).sort({ createdAt: -1 }), Settlement.find({ tripId: trip._id })])
  const effective = expenses.map(e => {
    const refunds = e.refunds || []
    const refunded = e.refundedInMinorUnits ?? refunds.reduce((sum, r) => sum + r.amountInMinorUnits, 0)
    const refundedShares = new Map()
    for (const refund of refunds) for (const s of refund.shares)
      refundedShares.set(s.member, (refundedShares.get(s.member) || 0) + s.amount)
    return { paidBy: e.paidBy, amountInMinorUnits: e.amountInMinorUnits - refunded,
      shares: e.shares.map(s => ({ member: s.member, amount: s.amount - (refundedShares.get(s.member) || 0) })) }
  })
  const net = balances(trip.members.map(m => m.id), effective, payments)
  return { trip, expenses, payments, balances: net, transfers: settle(net),
    total: expenses.reduce((s, e) => s + e.amountInMinorUnits - (e.refundedInMinorUnits ?? 0), 0) }
}

const snapshotExpense = e => ({ description: e.description, amountInMinorUnits: e.amountInMinorUnits,
  paidBy: e.paidBy, participants: [...e.participants], splitType: e.splitType,
  shares: e.shares.map(s => ({ member: s.member, amount: s.amount })), date: e.date,
  originalNaturalLanguageInput: e.originalNaturalLanguageInput,
  refundedInMinorUnits: e.refundedInMinorUnits || 0,
  refunds: e.refunds.map(r => r.toObject ? r.toObject() : r) })
const recordActivity = (tripId, user, action, description, entityId) => Activity.create({
  tripId, actorId: user._id, actorName: user.name, action, description, entityId
})
const displayMoney = (minor, currency) => new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format(minor / 100)
async function withTripFinancialLock(tripId, action) {
  const lockId = randomUUID(), now = new Date()
  const locked = await Trip.findOneAndUpdate({ _id: tripId, $or: [
    { paymentLockUntil: { $exists: false } }, { paymentLockUntil: { $lt: now } }
  ] }, { paymentLockId: lockId, paymentLockUntil: new Date(now.getTime() + 30000) }, { new: true })
  if (!locked) throw Object.assign(new Error('Another financial update is underway. Try again shortly.'), { status: 409 })
  try { return await action() }
  finally { await Trip.updateOne({ _id: tripId, paymentLockId: lockId }, { $unset: { paymentLockId: 1, paymentLockUntil: 1 } }) }
}

app.post('/api/trips', async (req, res) => {
  check(Array.isArray(req.body.members), 'Members must be a list')
  const includesOwner = req.body.members.some(n => text(n, 40).toLowerCase() === req.user.name.toLowerCase())
  const members = addMembers([], includesOwner ? req.body.members : [...req.body.members, req.user.name])
  const own = members.find(m => m.name.toLowerCase() === req.user.name.toLowerCase())
  own.userId = req.user._id
  const trip = await Trip.create({ ...tripFields(req.body), ownerId: req.user._id, currency: req.body.currency, members })
  await recordActivity(trip._id, req.user, 'trip_created', `Created trip “${trip.name}”`, String(trip._id))
  res.status(201).json(trip)
})
app.get('/api/trips', async (req, res) =>
  res.json(await Promise.all((await Trip.find({ $or: [{ ownerId: req.user._id }, { 'members.userId': req.user._id }] }).sort({ createdAt: -1 })).map(summary))))
app.post('/api/trips/:id/invitations', rateLimit(20, 15 * 60 * 1000, 'trip-invitations'), async (req, res) => {
  const trip = await find(Trip, req.params.id, req.user)
  if (String(trip.ownerId || '') !== String(req.user._id)) forbid('Only the trip creator can invite members')
  const days = Number(req.body.expiresInDays ?? 7)
  check([1, 7, 30].includes(days), 'Invitation expiry must be 1, 7, or 30 days')
  const raw = token(), expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000)
  const invite = await Invitation.create({ tripId: trip._id, createdBy: req.user._id, tokenHash: hashToken(raw), expiresAt })
  res.status(201).json({ id: invite._id, url: `${clientOrigin}/invite/${raw}`, expiresAt })
})
app.get('/api/trips/:id/invitations', async (req, res) => {
  const trip = await find(Trip, req.params.id, req.user)
  if (String(trip.ownerId || '') !== String(req.user._id)) forbid('Only the trip creator can manage invitations')
  res.json(await Invitation.find({ tripId: trip._id }).select('-tokenHash').sort({ createdAt: -1 }))
})
app.patch('/api/trips/:id/invitations/:invitationId/revoke', async (req, res) => {
  const trip = await find(Trip, req.params.id, req.user)
  if (String(trip.ownerId || '') !== String(req.user._id)) forbid('Only the trip creator can manage invitations')
  const invite = await Invitation.findOneAndUpdate({ _id: req.params.invitationId, tripId: trip._id, revokedAt: null },
    { revokedAt: new Date() }, { new: true }).select('-tokenHash')
  check(invite, 'Invitation is not active')
  res.json(invite)
})
app.post('/api/invitations/:token/join', async (req, res) => {
  const invite = await Invitation.findOneAndUpdate({ tokenHash: hashToken(req.params.token), revokedAt: null, expiresAt: { $gt: new Date() } },
    { $inc: { uses: 1 } }, { new: true })
  check(invite, 'Invitation is invalid or expired')
  const trip = await Trip.findById(invite.tripId)
  check(trip, 'Invitation is invalid or expired')
  if (trip.members.some(m => String(m.userId || '') === String(req.user._id))) return res.json({ tripId: trip._id, alreadyJoined: true })
  check(trip.members.length < 100, 'This trip has reached its 100 member limit')
  const sameName = trip.members.find(m => m.name.toLowerCase() === req.user.name.toLowerCase())
  if (sameName) {
    const result = await Trip.updateOne({ _id: trip._id, members: { $elemMatch: { id: sameName.id, userId: { $exists: false } } } },
      { $set: { 'members.$.userId': req.user._id } })
    if (!result.modifiedCount) {
      const latest = await Trip.findById(trip._id)
      if (!latest.members.some(m => String(m.userId || '') === String(req.user._id)))
        throw Object.assign(new Error('A member with your name already exists. Ask the trip creator to resolve the name conflict.'), { status: 409 })
    }
  } else {
    const result = await Trip.updateOne({ _id: trip._id, 'members.userId': { $ne: req.user._id },
      members: { $not: { $elemMatch: { name: { $regex: `^${req.user.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } } } },
    }, { $push: { members: { id: randomUUID(), name: req.user.name, userId: req.user._id } } })
    if (!result.modifiedCount) {
      const latest = await Trip.findById(trip._id)
      if (!latest.members.some(m => String(m.userId || '') === String(req.user._id)))
        throw Object.assign(new Error('A member with your name already exists. Ask the trip creator to resolve the name conflict.'), { status: 409 })
    }
  }
  await recordActivity(trip._id, req.user, 'member_joined', `${req.user.name} joined the trip`, String(req.user._id))
  res.json({ tripId: trip._id, alreadyJoined: false })
})
app.get('/api/trips/:id', async (req, res) => res.json(await summary(await find(Trip, req.params.id, req.user))))
app.get('/api/trips/:id/activity', async (req, res) => {
  const trip = await find(Trip, req.params.id, req.user)
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100)
  res.json(await Activity.find({ tripId: trip._id }).sort({ createdAt: -1, _id: -1 }).limit(limit))
})
app.delete('/api/trips/:id/members/:memberId', async (req, res) => {
  const trip = await find(Trip, req.params.id, req.user)
  if (String(trip.ownerId || '') !== String(req.user._id)) forbid('Only the trip creator can manage members')
  check(trip.members.length > 2, 'A trip must have at least two members')
  const member = trip.members.find(m => m.id === req.params.memberId)
  check(member, 'Member not found')
  check(String(member.userId || '') !== String(req.user._id), 'The trip creator cannot be removed')
  const [expenses, payments] = await Promise.all([
    Expense.countDocuments({ tripId: trip._id, $or: [{ paidBy: member.id }, { participants: member.id }] }),
    Settlement.countDocuments({ tripId: trip._id, $or: [{ fromMember: member.id }, { toMember: member.id }] })
  ])
  check(!expenses && !payments, 'This member has financial history and cannot be removed')
  trip.members = trip.members.filter(m => m.id !== member.id)
  await trip.save()
  await recordActivity(trip._id, req.user, 'member_removed', `Removed ${member.name} from the trip`, member.id)
  res.status(204).end()
})
app.put('/api/trips/:id', async (req, res) => {
  const trip = await find(Trip, req.params.id, req.user)
  if (String(trip.ownerId || '') !== String(req.user._id)) forbid('Only the trip creator can edit trip settings')
  trip.set(tripFields({ ...trip.toObject(), ...req.body }))
  if (req.body.addMembers) trip.members = addMembers(trip.toObject().members, req.body.addMembers)
  const updated = await trip.save()
  for (const member of (req.body.addMembers || []).map(n => text(n, 40)))
    await recordActivity(trip._id, req.user, 'member_joined', `Added ${member} to the trip`, member)
  res.json(updated)
})
app.delete('/api/trips/:id', async (req, res) => {
  const trip = await find(Trip, req.params.id, req.user)
  if (String(trip.ownerId || '') !== String(req.user._id)) forbid('Only the trip creator can delete this trip')
  await Promise.all([Expense.deleteMany({ tripId: trip._id }), Settlement.deleteMany({ tripId: trip._id }),
    Invitation.deleteMany({ tripId: trip._id }), Activity.deleteMany({ tripId: trip._id }), trip.deleteOne()])
  res.status(204).end()
})
for (const [path, key] of [['expenses', 'expenses'], ['balances', 'balances'], ['settlements', 'transfers']])
  app.get(`/api/trips/:id/${path}`, async (req, res) => {
    const data = await summary(await find(Trip, req.params.id, req.user))
    res.json(path === 'settlements' ? { suggested: data[key], recorded: data.payments } : data[key])
  })

app.post('/api/expenses/parse', rateLimit(30, 15 * 60 * 1000, 'expense-parse'), async (req, res) => {
  const trip = await find(Trip, req.body.tripId, req.user), input = text(req.body.text, 500)
  check(input, 'Type an expense first')
  const me = trip.members.find(m => m.id === req.body.meId)?.name
  const ai = await parseExpense(input, trip.members.map(m => m.name), me, trip.currency)
  res.json(toDraft(ai, trip.members, trip.currency))
})
function expenseFields(b, trip) {
  const ids = trip.members.map(m => m.id)
  check(ids.includes(b.paidBy), 'Choose who paid')
  const shares = makeShares(b, ids)
  return { tripId: trip._id, currency: trip.currency, description: text(b.description, 100) || 'Expense',
    amountInMinorUnits: toMinor(b.amount), paidBy: b.paidBy, participants: shares.map(s => s.member),
    splitType: b.splitType, shares, date: b.date || null, originalNaturalLanguageInput: text(b.input, 500) }
}
app.post('/api/expenses/duplicates', async (req, res) => {
  const trip = await find(Trip, req.body.tripId, req.user)
  const candidate = expenseFields(req.body, trip)
  const query = { tripId: trip._id, paidBy: candidate.paidBy, deletedAt: null }
  if (req.body.excludeExpenseId) query._id = { $ne: req.body.excludeExpenseId }
  const items = await Expense.find(query).sort({ createdAt: -1 }).limit(200)
  const matches = items.filter(e => isPossibleDuplicate(e, candidate)).slice(0, 5).map(e => ({ id: e._id, description: e.description, amountInMinorUnits: e.amountInMinorUnits,
    paidBy: trip.members.find(m => m.id === e.paidBy)?.name || 'Member', date: e.date || e.createdAt }))
  res.json({ possibleDuplicates: matches })
})
app.post('/api/expenses/:id/ai-edit', rateLimit(30, 15 * 60 * 1000, 'expense-ai-edit'), async (req, res) => {
  const expense = await find(Expense, req.params.id)
  const trip = await find(Trip, expense.tripId, req.user)
  check(!expense.deletedAt, 'Deleted expenses cannot be edited')
  const instruction = text(req.body.instruction, 500)
  check(instruction, 'Describe the change you want')
  const memberName = id => trip.members.find(m => m.id === id)?.name || ''
  const current = { amount: expense.amountInMinorUnits / 100, currency: expense.currency,
    description: expense.description, payer: memberName(expense.paidBy),
    participants: expense.participants.map(memberName), splitType: expense.splitType,
    customShares: Object.fromEntries(expense.shares.map(s => [memberName(s.member), s.amount / 100])),
    date: expense.date ? new Date(expense.date).toISOString().slice(0, 10) : null }
  const parsed = await proposeExpenseEdit(instruction, current, trip.members.map(m => m.name), trip.currency)
  const ai = { ...current, ...parsed, customShares: parsed.customShares ?? current.customShares,
    participants: parsed.participants ?? current.participants }
  const result = toDraft(ai, trip.members, trip.currency)
  res.json({ draft: { ...result.draft, _id: expense._id, input: instruction }, question: result.question })
})
app.post('/api/expenses', rateLimit(120, 15 * 60 * 1000, 'expense-create'), async (req, res) => {
  const trip = await find(Trip, req.body.tripId, req.user)
  const expense = await withTripFinancialLock(trip._id, async () => {
    const created = await Expense.create(expenseFields(req.body, trip))
    await recordActivity(trip._id, req.user, 'expense_added',
      `Added expense “${created.description}” for ${displayMoney(created.amountInMinorUnits, trip.currency)}`, String(created._id))
    return created
  })
  res.status(201).json(expense)
})
app.put('/api/expenses/:id', async (req, res) => {
  const existing = await find(Expense, req.params.id)
  const trip = await find(Trip, existing.tripId, req.user)
  const updated = await withTripFinancialLock(trip._id, async () => {
    const e = await find(Expense, req.params.id)
    check(!e.deletedAt, 'Deleted expenses cannot be edited')
    const fields = expenseFields(req.body, trip)
    check(fields.amountInMinorUnits >= (e.refundedInMinorUnits || 0), 'Expense amount cannot be lower than refunds already recorded')
    e.history.push({ action: 'edited', actorId: req.user._id, actorName: req.user.name, at: new Date(), snapshot: snapshotExpense(e) })
    if (e.refundedInMinorUnits) {
      let prior = []
      e.refunds = e.refunds.map(refund => {
        const shares = makeRefundShares({ amountInMinorUnits: fields.amountInMinorUnits, shares: fields.shares }, prior,
          refund.amountInMinorUnits / 100)
        const updatedRefund = { ...refund.toObject(), shares }
        prior.push({ amountInMinorUnits: refund.amountInMinorUnits, shares })
        return updatedRefund
      })
    }
    e.set(fields)
    const saved = await e.save()
    await recordActivity(trip._id, req.user, 'expense_edited', `Edited expense “${saved.description}”`, String(saved._id))
    return saved
  })
  res.json(updated)
})
app.delete('/api/expenses/:id', async (req, res) => {
  const expense = await find(Expense, req.params.id)
  const trip = await find(Trip, expense.tripId, req.user)
  await withTripFinancialLock(trip._id, async () => {
    const current = await find(Expense, req.params.id)
    check(!current.deletedAt, 'Expense is already deleted')
    current.history.push({ action: 'deleted', actorId: req.user._id, actorName: req.user.name, at: new Date(), snapshot: snapshotExpense(current) })
    current.deletedAt = new Date(); current.deletedBy = req.user._id
    await current.save()
    await recordActivity(trip._id, req.user, 'expense_deleted', `Deleted expense “${current.description}”`, String(current._id))
  })
  res.status(204).end()
})
app.get('/api/expenses/:id/history', async (req, res) => {
  const expense = await find(Expense, req.params.id)
  await find(Trip, expense.tripId, req.user)
  res.json({ history: expense.history, refunds: expense.refunds, deletedAt: expense.deletedAt || null })
})
app.post('/api/expenses/:id/refunds', rateLimit(60, 15 * 60 * 1000, 'expense-refund'), async (req, res) => {
  const expense = await find(Expense, req.params.id)
  const trip = await find(Trip, expense.tripId, req.user)
  const updated = await withTripFinancialLock(trip._id, async () => {
    const current = await find(Expense, req.params.id)
    check(!current.deletedAt, 'Deleted expenses cannot receive refunds')
    const amountInMinorUnits = toMinor(req.body.amount)
    const shares = makeRefundShares(current, current.refunds, req.body.amount)
    const refund = { id: randomUUID(), amountInMinorUnits, shares, actorId: req.user._id, createdAt: new Date() }
    const result = await Expense.findOneAndUpdate({ _id: current._id, deletedAt: null,
      refundedInMinorUnits: current.refundedInMinorUnits || 0 },
    { $inc: { refundedInMinorUnits: amountInMinorUnits, __v: 1 }, $push: { refunds: refund } }, { new: true })
    check(result, 'Expense changed while recording refund. Reload and try again.')
    await recordActivity(trip._id, req.user, 'refund_recorded',
      `Recorded ${displayMoney(amountInMinorUnits, trip.currency)} refund for “${current.description}”`, String(current._id))
    return result
  })
  res.status(201).json(updated.refunds.at(-1))
})

async function checkPayment(tripId, from, to, amount, user, ignoreId) {
  const trip = await find(Trip, tripId, user)
  const members = new Map(trip.members.map(m => [m.id, m]))
  check(from !== to && members.has(from) && members.has(to), 'Choose valid payment members')
  const { balances: net } = await summary(trip)
  const query = { tripId: trip._id, status: 'pending' }
  if (ignoreId) query._id = { $ne: ignoreId }
  const pending = await Settlement.find(query).select('fromMember toMember amountInMinorUnits')
  const outgoing = pending.filter(p => p.fromMember === from).reduce((s, p) => s + p.amountInMinorUnits, 0)
  const incoming = pending.filter(p => p.toMember === to).reduce((s, p) => s + p.amountInMinorUnits, 0)
  const remainingOwed = -net[from] - outgoing, remainingReceivable = net[to] - incoming
  check(remainingOwed > 0 && remainingReceivable > 0 && amount <= Math.min(remainingOwed, remainingReceivable),
    'Payment is more than what is outstanding')
  return { trip, members }
}
app.post('/api/settlements', rateLimit(60, 15 * 60 * 1000, 'payment-request'), async (req, res) => {
  const { tripId, fromMember, toMember } = req.body, amount = toMinor(req.body.amount)
  const trip = await find(Trip, tripId, req.user)
  const key = req.get('Idempotency-Key') || randomUUID()
  check(key.length >= 8 && key.length <= 128, 'Invalid idempotency key')
  const payment = await withTripFinancialLock(trip._id, async () => {
    const repeated = await Settlement.findOne({ idempotencyKey: key })
    if (repeated) {
      check(String(repeated.tripId) === String(trip._id) && repeated.fromMember === fromMember && repeated.toMember === toMember &&
        repeated.amountInMinorUnits === amount && String(repeated.requestedBy || '') === String(req.user._id),
      'Idempotency key was already used for another payment')
      return repeated
    }
    const { members } = await checkPayment(trip._id, fromMember, toMember, amount, req.user)
    check(String(members.get(fromMember).userId || '') === String(req.user._id), 'Only the person who owes can request this payment')
    check(members.get(toMember).userId, 'The receiver must join the trip to confirm payments')
    const created = await Settlement.create({ tripId: trip._id, fromMember, toMember, amountInMinorUnits: amount,
      status: 'pending', requestedBy: req.user._id, idempotencyKey: key })
    await recordActivity(trip._id, req.user, 'payment_requested',
      `${req.user.name} requested ${displayMoney(amount, trip.currency)} from ${members.get(toMember).name}`, String(created._id))
    return created
  })
  res.status(201).json(payment)
})
async function decidePayment(req, status) {
  const initial = await find(Settlement, req.params.id)
  const trip = await find(Trip, initial.tripId, req.user)
  return withTripFinancialLock(trip._id, async () => {
    const payment = await find(Settlement, req.params.id)
    check(payment.status === 'pending', 'This payment request has already been decided')
    const receiver = trip.members.find(m => m.id === payment.toMember)
    if (String(receiver?.userId || '') !== String(req.user._id)) forbid('Only the receiver can respond to this payment request')
    if (status === 'paid') await checkPayment(trip._id, payment.fromMember, payment.toMember, payment.amountInMinorUnits, req.user, payment._id)
    const fields = status === 'paid' ? { status: 'paid', paidAt: new Date(), confirmedBy: req.user._id }
      : { status: 'rejected', rejectedAt: new Date(), rejectedBy: req.user._id }
    const result = await Settlement.findOneAndUpdate({ _id: payment._id, status: 'pending' }, { $set: fields }, { new: true })
    check(result, 'This payment request has already been decided')
    await recordActivity(trip._id, req.user, status === 'paid' ? 'payment_confirmed' : 'payment_rejected',
      `${req.user.name} ${status === 'paid' ? 'confirmed' : 'rejected'} ${displayMoney(payment.amountInMinorUnits, trip.currency)} from ${trip.members.find(m => m.id === payment.fromMember)?.name || 'a member'}`,
      String(payment._id))
    return result
  })
}
app.patch('/api/settlements/:id/paid', async (req, res) => res.json(await decidePayment(req, 'paid')))
app.post('/api/settlements/:id/reject', async (req, res) => res.json(await decidePayment(req, 'rejected')))

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }))
app.use((err, req, res, next) => {
  const status = err.status || (err.code === 11000 ? 409 : ['ValidationError', 'CastError'].includes(err.name) ? 400 : 500)
  if (status === 500) console.error(err)
  const duplicateMessage = err.keyPattern?.email ? 'An account with this email already exists' : 'A matching record already exists'
  res.status(status).json({ error: status === 500 ? 'Something went wrong' : err.code === 11000 ? duplicateMessage : err.message })
})

app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'SplitMate API is running successfully!'
  });
});
