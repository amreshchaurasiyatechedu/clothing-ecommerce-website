import mongoose from 'mongoose'

const otpChallengeSchema = new mongoose.Schema({
  channel: { type: String, enum: ['email', 'phone'], required: true },
  identifier: { type: String, required: true, trim: true, lowercase: true },
  purpose: { type: String, enum: ['register', 'login', 'reset-password', 'verify-phone'], required: true },
  codeHash: { type: String, required: true, select: false },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
}, { timestamps: true })

otpChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })
otpChallengeSchema.index({ channel: 1, identifier: 1, purpose: 1, createdAt: -1 })

const OtpChallenge = mongoose.models.OtpChallenge || mongoose.model('OtpChallenge', otpChallengeSchema)

export default OtpChallenge