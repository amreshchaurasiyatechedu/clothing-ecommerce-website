import { sendConfiguredTwilioNotifications } from './twilioMessaging.js'
import { sendNotificationEmail } from './emailDelivery.js'
import {
  buildCancellationEmail,
  buildDeliveryConfirmationEmail,
  buildGenericOrderUpdateEmail,
  buildOrderConfirmationEmail,
  buildPasswordResetEmail,
  buildPaymentConfirmationEmail,
  buildRegistrationEmail,
  buildShippingUpdateEmail,
  formatOrderDate,
} from './emailTemplates.js'

const formatPrice = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

export function buildCodOrderConfirmation(order) {
  return buildOrderConfirmationEmail(order, { cashOnDelivery: true })
}

export async function sendCodOrderConfirmation(email, order) {
  return sendNotificationEmail(email, buildCodOrderConfirmation(order), 'COD order confirmation')
}

export function buildOrderUpdateNotification(order, changes = {}) {
  return buildGenericOrderUpdateEmail(order, changes)
}

export async function sendOrderUpdateNotification(email, order, changes) {
  const templates = []
  if (changes.orderStatus && order.status === 'confirmed') templates.push(buildOrderConfirmationEmail(order, { cashOnDelivery: order.paymentMethod === 'cod' }))
  if (changes.orderStatus && order.status === 'processing' && order.paymentStatus === 'paid') templates.push(buildOrderConfirmationEmail(order))
  if (changes.paymentStatus && order.paymentStatus === 'paid') templates.push(buildPaymentConfirmationEmail(order))
  if ((changes.orderStatus && ['shipped', 'out_for_delivery'].includes(order.status)) || (changes.shipment && ['shipped', 'out_for_delivery'].includes(order.status))) {
    templates.push(buildShippingUpdateEmail(order))
  }
  if (changes.orderStatus && order.status === 'delivered') templates.push(buildDeliveryConfirmationEmail(order))
  if (changes.orderStatus && order.status === 'cancelled') templates.push(buildCancellationEmail(order))
  if (!templates.length) templates.push(buildOrderUpdateNotification(order, changes))
  const results = await Promise.all(templates.map((template) => sendNotificationEmail(email, template, `order ${order.orderNumber}`)))
  return results.some(Boolean)
}

export function sendOrderConfirmationEmail(email, order) {
  return sendNotificationEmail(email, buildOrderConfirmationEmail(order), `order confirmation ${order.orderNumber}`)
}

export function sendPaymentConfirmationEmail(email, order) {
  return sendNotificationEmail(email, buildPaymentConfirmationEmail(order), `payment confirmation ${order.orderNumber}`)
}

export function sendOrderCancellationEmail(email, order) {
  return sendNotificationEmail(email, buildCancellationEmail(order), `order cancellation ${order.orderNumber}`)
}

export function sendRegistrationEmail(email, user) {
  return sendNotificationEmail(email, buildRegistrationEmail(user), 'registration')
}

export function sendPasswordResetEmail(email, user) {
  return sendNotificationEmail(email, buildPasswordResetEmail(user), 'password reset')
}

export function buildTwilioOrderNotification(order, events) {
  const customerName = (order.customerName || order.shippingAddress?.fullName)?.replace(/\s+/g, ' ').trim() || 'customer'
  const lines = ['YAARI FITS']
  for (const event of events) {
    if (event === 'order_confirmation') {
      lines.push('Your order has been confirmed!')
      lines.push(`Order ID: ${order.orderNumber}`)
      lines.push(`Amount: ${formatPrice.format(order.total)}`)
      lines.push(`Expected delivery: ${formatOrderDate(order.estimatedDeliveryAt)} (estimate)`)
      lines.push('Thank you for shopping with us!')
      continue
    }
    if (event === 'payment_confirmation') lines.push(`Payment for order ${order.orderNumber} is confirmed.`)
    if (event === 'order_processing') lines.push(`Your order ${order.orderNumber} is being prepared.`)
    if (event === 'order_shipped') {
      lines.push(`Your order ${order.orderNumber} has shipped.`)
      if (order.carrier) lines.push(`Carrier: ${order.carrier}.`)
      if (order.trackingNumber) lines.push(`Tracking number: ${order.trackingNumber}.`)
      if (order.trackingUrl) lines.push(`Track: ${order.trackingUrl}`)
      lines.push(`Expected delivery: ${formatOrderDate(order.estimatedDeliveryAt)} (estimate, not guaranteed)`)
    }
    if (event === 'out_for_delivery') {
      lines.push(`Order ${order.orderNumber} is out for delivery.`)
      lines.push(`Estimated delivery: ${formatOrderDate(order.estimatedDeliveryAt)} (estimate, not guaranteed)`)
      if (order.trackingUrl) lines.push(`Track: ${order.trackingUrl}`)
    }
    if (event === 'order_delivered') lines.push(`Order ${order.orderNumber} has been delivered. Thank you for shopping with YAARI FITS.`)
    if (event === 'order_cancelled') lines.push(`Order ${order.orderNumber} has been cancelled.`)
    if (event === 'refund_initiated') lines.push(`A refund has been initiated for order ${order.orderNumber}.`)
  }
  if (!events.includes('order_confirmation')) {
    lines.splice(1, 0, `Hello ${customerName},`)
  }
  if (events.some((event) => ['payment_confirmation', 'order_processing', 'refund_initiated'].includes(event))) {
    lines.push(`Order total: ${formatPrice.format(order.total)}.`)
  }
  return lines.join('\n')
}

export async function sendTwilioOrderNotification(order, events) {
  const body = buildTwilioOrderNotification(order, events)
  try {
    return await sendConfiguredTwilioNotifications({ to: order.shippingAddress?.phone, body })
  } catch (error) {
    console.error(`Twilio notification failed for ${order.orderNumber}:`, error.message)
    return false
  }
}