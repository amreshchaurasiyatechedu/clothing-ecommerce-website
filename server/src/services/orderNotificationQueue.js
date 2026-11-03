import OrderNotification from '../models/OrderNotification.js'
import { createHash } from 'node:crypto'
import { sendTemplatedEmail } from './emailDelivery.js'
import { buildOrderEventEmail, formatOrderDate } from './emailTemplates.js'
import { sendConfiguredTwilioSms, sendConfiguredTwilioWhatsApp } from './twilioMessaging.js'
import { buildTwilioOrderNotification } from './orderNotification.js'

const MAX_ATTEMPTS = 5
const LEASE_MS = 2 * 60 * 1000
const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 30 * 60_000, 2 * 60 * 60_000]
const eventNames = new Set([
  'order_confirmation', 'payment_confirmation', 'order_processing', 'order_shipped',
  'out_for_delivery', 'order_delivered', 'order_cancelled', 'refund_initiated',
])
const whatsappEventMessages = {
  order_confirmation: 'Your order has been confirmed.',
  payment_confirmation: 'Payment for your order has been confirmed.',
  order_processing: 'Your order is being processed.',
  order_shipped: 'Your order has shipped and is on its way.',
  out_for_delivery: 'Your order is out for delivery.',
  order_delivered: 'Your order has been delivered.',
  order_cancelled: 'Your order has been cancelled.',
  refund_initiated: 'A refund has been initiated for your order.',
}

class NotificationConfigurationError extends Error {
  constructor(message) {
    super(message)
    this.name = 'NotificationConfigurationError'
  }
}

function orderSnapshot(order, user) {
  const source = typeof order.toObject === 'function' ? order.toObject() : order
  return {
    orderNumber: source.orderNumber,
    createdAt: source.createdAt,
    estimatedDeliveryAt: source.estimatedDeliveryAt,
    items: (source.items ?? []).map(({ name, size, color, quantity }) => ({ name, size, color, quantity })),
    total: source.total,
    paymentMethod: source.paymentMethod,
    paymentStatus: source.paymentStatus,
    status: source.status,
    carrier: source.carrier,
    trackingNumber: source.trackingNumber,
    trackingUrl: source.trackingUrl,
    shippingAddress: source.shippingAddress,
    customerName: user?.name || source.shippingAddress?.fullName || '',
  }
}

export function notificationChannels(user, event) {
  const channels = []
  if (user?.email) channels.push({ channel: 'email', recipient: user.email })
  if (user?.phoneVerified && /^\+[1-9]\d{7,14}$/.test(user.phone)) {
    if (event !== 'payment_confirmation') channels.push({ channel: 'sms', recipient: user.phone })
    if (event !== 'payment_confirmation' && user.whatsappOptIn) channels.push({ channel: 'whatsapp', recipient: user.phone })
  }
  return channels
}

export async function enqueueOrderNotifications({ order, user, events, session }) {
  const uniqueEvents = [...new Set(events)].filter((event) => eventNames.has(event))
  if (!uniqueEvents.length) return
  const payload = orderSnapshot(order, user)
  const snapshotKey = createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 20)
  const notifications = uniqueEvents.flatMap((event) => notificationChannels(user, event).map(({ channel, recipient }) => ({
    order: order._id,
    orderNumber: order.orderNumber,
    event,
    eventKey: `${event}:${snapshotKey}`,
    channel,
    recipient,
    payload,
  })))
  if (!notifications.length) return
  try {
    await OrderNotification.bulkWrite(notifications.map((notification) => ({
      updateOne: {
        filter: { order: notification.order, eventKey: notification.eventKey, channel: notification.channel },
        update: { $setOnInsert: notification },
        upsert: true,
      },
    })), { session, ordered: true })
  } catch (error) {
    if (error.code === 11000) return
    throw error
  }
}

export function buildWhatsAppContentVariables(notification) {
  const order = notification.payload
  return {
    1: order.customerName || 'Customer',
    2: whatsappEventMessages[notification.event] || 'There is an update to your order.',
    3: order.orderNumber,
    4: new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(order.total),
    5: `${formatOrderDate(order.estimatedDeliveryAt)} (estimate, not guaranteed)`,
    6: order.trackingUrl ? `Track your order: ${order.trackingUrl}` : 'Tracking details will be shared when available.',
  }
}

export async function deliverOrderNotification(notification) {
  const { event, channel, recipient, payload } = notification
  if (channel === 'email') {
    if (!process.env.SENDGRID_API_KEY || !process.env.SENDGRID_FROM_EMAIL) {
      throw new NotificationConfigurationError('Configure SENDGRID_API_KEY and SENDGRID_FROM_EMAIL.')
    }
    const template = buildOrderEventEmail(event, payload)
    if (!template) throw new NotificationConfigurationError(`No email template is configured for ${event}.`)
    await sendTemplatedEmail(recipient, template, `${event} ${payload.orderNumber}`)
    return
  }
  if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN) {
    throw new NotificationConfigurationError('Configure TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN.')
  }
  if (channel === 'sms') {
    if (!process.env.TWILIO_FROM_NUMBER) throw new NotificationConfigurationError('Configure TWILIO_FROM_NUMBER.')
    await sendConfiguredTwilioSms({ to: recipient, body: buildTwilioOrderNotification(payload, [event]) })
    return
  }
  if (!process.env.TWILIO_WHATSAPP_FROM || !process.env.TWILIO_WHATSAPP_CONTENT_SID) {
    throw new NotificationConfigurationError('Configure TWILIO_WHATSAPP_FROM and TWILIO_WHATSAPP_CONTENT_SID with an approved event-aware template.')
  }
  await sendConfiguredTwilioWhatsApp({
    to: recipient,
    contentSid: process.env.TWILIO_WHATSAPP_CONTENT_SID,
    contentVariables: buildWhatsAppContentVariables(notification),
  })
}

function retryDelay(attempts) {
  return RETRY_DELAYS_MS[Math.min(attempts - 1, RETRY_DELAYS_MS.length - 1)]
}

export async function processNextOrderNotification(now = new Date(), deliver = deliverOrderNotification) {
  const notification = await OrderNotification.findOneAndUpdate({
    $or: [
      { status: 'queued', nextAttemptAt: { $lte: now } },
      { status: 'processing', leaseUntil: { $lte: now } },
    ],
  }, {
    $set: { status: 'processing', leaseUntil: new Date(now.getTime() + LEASE_MS) },
    $inc: { attempts: 1 },
  }, { sort: { nextAttemptAt: 1, createdAt: 1 }, new: true })
  if (!notification) return false

  try {
    await deliver(notification)
    await OrderNotification.updateOne({ _id: notification._id, status: 'processing' }, {
      $set: { status: 'sent', sentAt: new Date(), lastError: '' },
      $unset: { leaseUntil: 1, payload: 1, recipient: 1 },
    })
  } catch (error) {
    const terminal = error instanceof NotificationConfigurationError || notification.attempts >= MAX_ATTEMPTS
    const failureReason = error instanceof NotificationConfigurationError
      ? error.message
      : 'Notification provider delivery failed.'
    const update = {
      status: terminal ? 'failed' : 'queued',
      lastError: failureReason,
      ...(terminal ? {} : { nextAttemptAt: new Date(Date.now() + retryDelay(notification.attempts)) }),
    }
    await OrderNotification.updateOne({ _id: notification._id, status: 'processing' }, {
      $set: update,
      $unset: { leaseUntil: 1, ...(terminal ? { payload: 1, recipient: 1 } : {}) },
    })
    console.error(`Order notification ${notification.event}/${notification.channel} for ${notification.orderNumber} ${terminal ? 'failed' : 'will retry'}: ${failureReason}`)
  }
  return true
}

let workerTimer
let workerRunning = false

export function startOrderNotificationWorker({ pollIntervalMs = 1000 } = {}) {
  if (workerTimer) return
  const poll = async () => {
    if (workerRunning) return
    workerRunning = true
    try {
      for (let count = 0; count < 10; count += 1) {
        if (!(await processNextOrderNotification())) break
      }
    } catch (error) {
      console.error('Order notification queue processing failed:', error.message)
    } finally {
      workerRunning = false
    }
  }
  workerTimer = setInterval(() => { void poll() }, pollIntervalMs)
  workerTimer.unref()
  void poll()
}
