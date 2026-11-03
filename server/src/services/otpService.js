import OtpChallenge from '../models/OtpChallenge.js'
import { AuthError } from '../auth/AuthError.js'
import { createOtp, hashOtp, safeHashEquals } from '../auth/authValidation.js'
import { deliverOtp } from './otpDelivery.js'

const OTP_TTL_MS = 10 * 60 * 1000
const MAX_OTP_ATTEMPTS = 5

export async function createOtpChallenge({ channel, identifier, purpose }) {
  const code = createOtp()
  await OtpChallenge.deleteMany({ channel, identifier, purpose })
  const challenge = await OtpChallenge.create({
    channel,
    identifier,
    purpose,
    codeHash: hashOtp(code, identifier, purpose),
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
  })

  try {
    await deliverOtp({ channel, identifier, code, purpose })
  } catch (error) {
    await OtpChallenge.deleteOne({ _id: challenge._id })
    if (error instanceof AuthError) throw error
    console.error('OTP delivery failed for a configured provider.')
    throw new AuthError('Could not send a verification code right now. Please try again later.', 503)
  }
}

export async function verifyAndConsumeOtp({ channel, identifier, purpose, code }) {
  const invalidCode = new AuthError('Invalid or expired verification code.', 401)
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw invalidCode

  const now = new Date()
  const challenge = await OtpChallenge.findOne({
    channel,
    identifier,
    purpose,
    expiresAt: { $gt: now },
  }).select('+codeHash').sort({ createdAt: -1 })

  if (!challenge || challenge.attempts >= MAX_OTP_ATTEMPTS) throw invalidCode

  const candidateHash = hashOtp(code, identifier, purpose)
  if (!safeHashEquals(candidateHash, challenge.codeHash)) {
    const updated = await OtpChallenge.findOneAndUpdate(
      { _id: challenge._id, attempts: { $lt: MAX_OTP_ATTEMPTS }, expiresAt: { $gt: now } },
      { $inc: { attempts: 1 } },
      { new: true },
    )
    if (updated?.attempts >= MAX_OTP_ATTEMPTS) {
      await OtpChallenge.deleteOne({ _id: updated._id, attempts: { $gte: MAX_OTP_ATTEMPTS } })
    }
    throw invalidCode
  }

  const consumed = await OtpChallenge.findOneAndDelete({
    _id: challenge._id,
    codeHash: challenge.codeHash,
    attempts: challenge.attempts,
    expiresAt: { $gt: new Date() },
  })
  if (!consumed) throw invalidCode
}