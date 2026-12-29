import mongoose from 'mongoose'
const { Schema, model } = mongoose
const id = { type: String, required: true }
const tripId = { type: Schema.Types.ObjectId, ref: 'Trip', required: true, index: true }
const money = { type: Number, required: true, min: 1, validate: Number.isInteger }
const opts = { timestamps: true }

export const User = model('User', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 40 },
  email: { type: String, required: true, lowercase: true, trim: true, unique: true },
  passwordHash: { type: String, required: true, select: false },
  resetTokenHash: { type: String, select: false },
  resetExpiresAt: { type: Date, select: false }
}, opts))
export const Session = model('Session', new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, expires: 0 }
}, opts))
export const Invitation = model('Invitation', new Schema({
  tripId, createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true }, revokedAt: Date, uses: { type: Number, default: 0 }
}, opts).index({ tripId: 1, createdAt: -1 }))
export const Activity = model('Activity', new Schema({
  tripId, actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  actorName: { type: String, required: true },
  action: { type: String, enum: ['trip_created', 'member_joined', 'member_removed', 'expense_added', 'expense_edited', 'expense_deleted', 'refund_recorded', 'payment_requested', 'payment_confirmed', 'payment_rejected'], required: true },
  description: { type: String, required: true, maxlength: 240 }, entityId: String,
  createdAt: { type: Date, default: Date.now, immutable: true }
}, { versionKey: false }).index({ tripId: 1, createdAt: -1 }))
export const Trip = model('Trip', new Schema({
  ownerId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  name: { ...id, trim: true, maxlength: 80 }, destination: String, startDate: Date, endDate: Date,
  currency: { type: String, enum: ['INR', 'USD', 'EUR', 'GBP'], default: 'INR' },
  paymentLockId: { type: String, select: false }, paymentLockUntil: { type: Date, select: false },
  members: [{ _id: false, id, name: id, userId: { type: Schema.Types.ObjectId, ref: 'User' } }]
}, opts).index({ 'members.userId': 1 }))
export const Expense = model('Expense', new Schema({
  tripId, description: id, amountInMinorUnits: money, currency: id, paidBy: id, participants: [String],
  splitType: { type: String, enum: ['equal', 'custom'] },
  shares: [{ _id: false, member: id, amount: money }], date: Date, originalNaturalLanguageInput: String,
  refundedInMinorUnits: { type: Number, default: 0, min: 0, validate: Number.isInteger },
  refunds: [{ _id: false, id, amountInMinorUnits: money, shares: [{ _id: false, member: id, amount: money }], actorId: { type: Schema.Types.ObjectId, ref: 'User' }, createdAt: Date }],
  history: [{ _id: false, action: { type: String, enum: ['edited', 'deleted'] }, actorId: { type: Schema.Types.ObjectId, ref: 'User' }, actorName: String, at: Date, snapshot: Schema.Types.Mixed }],
  deletedAt: Date, deletedBy: { type: Schema.Types.ObjectId, ref: 'User' }
}, { ...opts, optimisticConcurrency: true }))
export const Settlement = model('Settlement', new Schema({
  tripId, fromMember: id, toMember: id, amountInMinorUnits: money,
  status: { type: String, enum: ['pending', 'paid', 'rejected'], default: 'pending' },
  requestedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  confirmedBy: { type: Schema.Types.ObjectId, ref: 'User' }, rejectedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  idempotencyKey: { type: String, unique: true, sparse: true },
  paidAt: Date, rejectedAt: Date
}, opts).index({ tripId: 1, fromMember: 1, toMember: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } }))
