import mongoose from 'mongoose'

const authSessionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  refreshTokenHash: { type: String, required: true, unique: true, select: false },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
}, { timestamps: true })

authSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

const AuthSession = mongoose.models.AuthSession || mongoose.model('AuthSession', authSessionSchema)

export default AuthSession