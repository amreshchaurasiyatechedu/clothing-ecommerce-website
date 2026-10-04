import sgMail from '@sendgrid/mail'

export async function sendTemplatedEmail(email, template, eventName = 'notification') {
  if (!email) return false
  if (!process.env.SENDGRID_API_KEY || !process.env.SENDGRID_FROM_EMAIL) {
    console.warn(`${eventName} email skipped: SendGrid is not configured.`)
    return false
  }

  sgMail.setApiKey(process.env.SENDGRID_API_KEY)
  await sgMail.send({
    to: email,
    from: process.env.SENDGRID_FROM_EMAIL,
    ...template,
  })
  return true
}

export async function sendNotificationEmail(email, template, eventName) {
  try {
    return await sendTemplatedEmail(email, template, eventName)
  } catch (error) {
    console.error(`Could not send ${eventName} email:`, error.message)
    return false
  }
}