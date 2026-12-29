import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { Session, User } from '../models/index.js'

const scrypt = promisify(scryptCb)
const SESSION_MS = 30 * 24 * 60 * 60 * 1000
const hashToken = value => createHash('sha256').update(value).digest('hex')
const token = () => randomBytes(32).toString('base64url')

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex')
  const derived = await scrypt(password, salt, 64)
  return `${salt}:${derived.toString('hex')}`
}

export async function verifyPassword(password, stored) {
  if (typeof stored !== 'string' || !stored.includes(':')) return false
  const [salt, hex] = stored.split(':')
  const expected = Buffer.from(hex, 'hex')
  const actual = await scrypt(password, salt, 64)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

export async function createSession(userId) {
  const raw = token(), expiresAt = new Date(Date.now() + SESSION_MS)
  await Session.create({ userId, tokenHash: hashToken(raw), expiresAt })
  return { raw, expiresAt }
}

export async function sessionUser(raw) {
  if (!raw) return null
  const session = await Session.findOne({ tokenHash: hashToken(raw), expiresAt: { $gt: new Date() } })
  return session ? User.findById(session.userId).select('name email') : null
}

export async function revokeSession(raw) {
  if (raw) await Session.deleteOne({ tokenHash: hashToken(raw) })
}

export function sessionCookie(res, raw, expiresAt) {
  res.cookie('splitmate_session', raw, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'none',
    path: '/api',
    expires: expiresAt
  });
}

export function clearSessionCookie(res) {
  res.clearCookie('splitmate_session', {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/api'
  })
}

export async function sendResetEmail(user, raw) {
  const key = process.env.RESEND_API_KEY, from = process.env.RESET_FROM_EMAIL
  if (!key || !from) throw Object.assign(new Error('Password reset email is not configured'), { status: 503 })
  const base = process.env.CLIENT_URL || 'http://localhost:5173'
  const link = `${base}/reset-password?token=${encodeURIComponent(raw)}`
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [user.email], subject: 'Reset your SplitMate password',
      text: `Use this link to reset your SplitMate password. It expires in 30 minutes.\n\n${link}\n\nIf you did not request this, you can ignore this email.` }),
    signal: AbortSignal.timeout(10000)
  })
  if (!response.ok) throw Object.assign(new Error('Password reset email could not be sent'), { status: 503 })
}

export { hashToken, token }
