import test from 'node:test'
import assert from 'node:assert/strict'
import { hashPassword, verifyPassword } from '../src/services/auth.js'

test('password hashes verify only the original password', async () => {
  const encoded = await hashPassword('correct horse battery staple')
  assert.notEqual(encoded, 'correct horse battery staple')
  assert.equal(await verifyPassword('correct horse battery staple', encoded), true)
  assert.equal(await verifyPassword('incorrect password', encoded), false)
})
