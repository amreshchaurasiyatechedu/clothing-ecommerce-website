import twilio from 'twilio'
import { AuthError } from '../auth/AuthError.js'
import { sendTemplatedEmail } from './emailDelivery.js'
import { buildOtpEmail } from './emailTemplates.js'

export function isLocalOtpConsoleEnabled() {
  return process.env.NODE_ENV === 'development' && process.env.OTP_DELIVERY_MODE === 'console'
}

export function isOtpDeliveryConfigured(channel) {
  if (isLocalOtpConsoleEnabled()) return true
  if (channel === 'email') return Boolean(process.env.SENDGRID_API_KEY && process.env.SENDGRID_FROM_EMAIL)
  return Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER)
}

export async function deliverOtp({ channel, identifier, code, purpose }) {
  if (isLocalOtpConsoleEnabled()) {
    console.info(`[DEV OTP] ${channel} ${identifier} (${purpose}): ${code}`)
    return
  }
  const reason = purpose === 'register'
    ? 'finish creating your account'
    : purpose === 'login'
      ? 'sign in'
      : purpose === 'verify-phone'
        ? 'verify your phone number'
        : 'reset your password'
  const message = `Your Common Form verification code is ${code}. It expires in 10 minutes. Use it to ${reason}. If you did not request this, ignore this message.`

  if (channel === 'email') {
    if (!isOtpDeliveryConfigured(channel)) {
      throw new AuthError('Email OTP delivery is not configured.', 503)
    }
    await sendTemplatedEmail(identifier, buildOtpEmail({ code, purpose }), 'OTP')
    return
  }

  if (!isOtpDeliveryConfigured(channel)) throw new AuthError('Phone OTP delivery is not configured.', 503)
  const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN)
  await client.messages.create({
    body: message,
    from: process.env.TWILIO_FROM_NUMBER,
    to: identifier,
  })
}