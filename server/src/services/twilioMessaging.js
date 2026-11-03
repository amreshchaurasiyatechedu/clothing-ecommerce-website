import twilio from 'twilio'

const asWhatsAppAddress = (address) => address.startsWith('whatsapp:') ? address : `whatsapp:${address}`

function getTwilioClient() {
  if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN) {
    throw new Error('Twilio account credentials are not configured.')
  }
  return twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN)
}

export async function sendConfiguredTwilioSms({ to, body }) {
  if (!process.env.TWILIO_FROM_NUMBER) throw new Error('TWILIO_FROM_NUMBER is not configured.')
  if (!to || !body) throw new Error('SMS recipient and message are required.')
  await getTwilioClient().messages.create({ from: process.env.TWILIO_FROM_NUMBER, to, body })
}

export async function sendConfiguredTwilioWhatsApp({ to, contentSid, contentVariables }) {
  if (!process.env.TWILIO_WHATSAPP_FROM || !contentSid) {
    throw new Error('Twilio WhatsApp sender and approved content template are not configured.')
  }
  if (!to) throw new Error('WhatsApp recipient is required.')
  await getTwilioClient().messages.create({
    from: asWhatsAppAddress(process.env.TWILIO_WHATSAPP_FROM),
    to: asWhatsAppAddress(to),
    contentSid,
    contentVariables: JSON.stringify(contentVariables),
  })
}

export async function sendConfiguredTwilioNotifications({ to, body }) {
  if (!to || !body) return false

  const senders = []
  if (process.env.TWILIO_FROM_NUMBER) senders.push({ channel: 'SMS', from: process.env.TWILIO_FROM_NUMBER })
  if (process.env.TWILIO_WHATSAPP_FROM) senders.push({ channel: 'WhatsApp', from: asWhatsAppAddress(process.env.TWILIO_WHATSAPP_FROM) })
  if (!senders.length) {
    console.warn('Twilio notification skipped: no SMS or WhatsApp sender is configured.')
    return false
  }
  if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN) {
    console.warn('Twilio notification skipped: account credentials are not configured.')
    return false
  }

  const client = getTwilioClient()
  const results = await Promise.allSettled(senders.map(({ channel, from }) => {
    const message = { from, to: channel === 'WhatsApp' ? asWhatsAppAddress(to) : to }
    if (channel === 'WhatsApp' && process.env.TWILIO_WHATSAPP_CONTENT_SID) {
      message.contentSid = process.env.TWILIO_WHATSAPP_CONTENT_SID
      message.contentVariables = JSON.stringify({ 1: body })
    } else {
      message.body = body
    }
    return client.messages.create(message)
  }))
  results.forEach((result, index) => {
    if (result.status === 'rejected') console.error(`Twilio ${senders[index].channel} notification failed:`, result.reason?.message || 'Unknown delivery error.')
  })
  return results.some((result) => result.status === 'fulfilled')
}