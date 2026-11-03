import assert from 'node:assert/strict'
import test from 'node:test'
import { getOrderNotificationEvents } from '../src/controllers/orderController.js'
import {
  buildWhatsAppContentVariables,
  deliverOrderNotification,
  notificationChannels,
} from '../src/services/orderNotificationQueue.js'

const orderPayload = {
  customerName: 'Taylor Customer',
  orderNumber: 'CF-ORDER-3001',
  total: 2500,
  estimatedDeliveryAt: '2026-11-08T00:00:00.000Z',
  trackingUrl: 'https://carrier.example/track/CF-ORDER-3001',
}

test('notification channels require a verified E.164 phone and WhatsApp opt-in', () => {
  const emailOnly = notificationChannels({
    email: 'customer@example.invalid',
    phone: '+911234567890',
    phoneVerified: false,
    whatsappOptIn: true,
  }, 'order_confirmation')
  assert.deepEqual(emailOnly, [{ channel: 'email', recipient: 'customer@example.invalid' }])

  const invalidNumber = notificationChannels({
    email: 'customer@example.invalid',
    phone: '1234567890',
    phoneVerified: true,
    whatsappOptIn: true,
  }, 'order_confirmation')
  assert.deepEqual(invalidNumber, [{ channel: 'email', recipient: 'customer@example.invalid' }])

  const verified = notificationChannels({
    email: 'customer@example.invalid',
    phone: '+911234567890',
    phoneVerified: true,
    whatsappOptIn: true,
  }, 'order_confirmation')
  assert.deepEqual(verified, [
    { channel: 'email', recipient: 'customer@example.invalid' },
    { channel: 'sms', recipient: '+911234567890' },
    { channel: 'whatsapp', recipient: '+911234567890' },
  ])
  assert.deepEqual(notificationChannels({
    email: 'customer@example.invalid',
    phone: '+911234567890',
    phoneVerified: true,
    whatsappOptIn: true,
  }, 'payment_confirmation'), [{ channel: 'email', recipient: 'customer@example.invalid' }])
})

test('WhatsApp template variables describe the actual order event and tracking details', () => {
  const variables = buildWhatsAppContentVariables({
    event: 'order_shipped',
    payload: orderPayload,
  })
  assert.equal(variables[1], 'Taylor Customer')
  assert.match(variables[2], /has shipped/)
  assert.equal(variables[3], 'CF-ORDER-3001')
  assert.match(variables[4], /₹/)
  assert.match(variables[5], /estimate, not guaranteed/)
  assert.equal(variables[6], `Track your order: ${orderPayload.trackingUrl}`)

  const delivered = buildWhatsAppContentVariables({
    event: 'order_delivered',
    payload: { ...orderPayload, trackingUrl: '' },
  })
  assert.match(delivered[2], /delivered/)
  assert.match(delivered[6], /shared when available/)
})

test('admin order transitions map to all supported customer notification events', () => {
  const events = [
    ['confirmed', { orderStatus: true }, 'order_confirmation'],
    ['processing', { orderStatus: true }, 'order_processing'],
    ['shipped', { orderStatus: true }, 'order_shipped'],
    ['out_for_delivery', { orderStatus: true }, 'out_for_delivery'],
    ['delivered', { orderStatus: true }, 'order_delivered'],
    ['cancelled', { orderStatus: true }, 'order_cancelled'],
  ]
  for (const [status, changes, expected] of events) {
    assert.deepEqual(getOrderNotificationEvents({ status, paymentStatus: 'pending' }, changes), [expected])
  }
  assert.deepEqual(getOrderNotificationEvents(
    { status: 'cancelled', paymentStatus: 'refunded' },
    { paymentStatus: true },
  ), ['refund_initiated'])
  assert.deepEqual(getOrderNotificationEvents(
    { status: 'processing', paymentStatus: 'paid' },
    { orderStatus: false, paymentStatus: false, shipment: false },
  ), [])
})

test('missing provider settings return explicit configuration failures', async () => {
  const keys = [
    'SENDGRID_API_KEY', 'SENDGRID_FROM_EMAIL',
    'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM_NUMBER',
    'TWILIO_WHATSAPP_FROM', 'TWILIO_WHATSAPP_CONTENT_SID',
  ]
  const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]))
  for (const key of keys) delete process.env[key]
  try {
    await assert.rejects(deliverOrderNotification({
      event: 'order_confirmation',
      channel: 'email',
      recipient: 'customer@example.invalid',
      payload: orderPayload,
    }), /SENDGRID_API_KEY and SENDGRID_FROM_EMAIL/)
    await assert.rejects(deliverOrderNotification({
      event: 'order_confirmation',
      channel: 'sms',
      recipient: '+911234567890',
      payload: orderPayload,
    }), /TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN/)

    process.env.TWILIO_ACCOUNT_SID = 'synthetic-account'
    process.env.TWILIO_AUTH_TOKEN = 'synthetic-token'
    await assert.rejects(deliverOrderNotification({
      event: 'order_confirmation',
      channel: 'sms',
      recipient: '+911234567890',
      payload: orderPayload,
    }), /TWILIO_FROM_NUMBER/)
    await assert.rejects(deliverOrderNotification({
      event: 'order_confirmation',
      channel: 'whatsapp',
      recipient: '+911234567890',
      payload: orderPayload,
    }), /TWILIO_WHATSAPP_FROM and TWILIO_WHATSAPP_CONTENT_SID/)
  } finally {
    for (const key of keys) {
      if (original[key] === undefined) delete process.env[key]
      else process.env[key] = original[key]
    }
  }
})
