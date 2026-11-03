import { createHmac, timingSafeEqual } from 'node:crypto'
import mongoose from 'mongoose'
import Order from '../models/Order.js'
import PaymentWebhookEvent from '../models/PaymentWebhookEvent.js'
import User from '../models/User.js'
import { enqueueOrderNotifications } from '../services/orderNotificationQueue.js'
import { asyncHandler } from '../utils/asyncHandler.js'

export function verifyRazorpayWebhookSignature(rawBody, signature, secret) {
  if (!Buffer.isBuffer(rawBody) || typeof signature !== 'string'
    || !/^[a-f\d]{64}$/i.test(signature) || typeof secret !== 'string' || !secret) return false
  const expected = createHmac('sha256', secret).update(rawBody).digest()
  const supplied = Buffer.from(signature, 'hex')
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}

function parseWebhookBody(rawBody) {
  if (!Buffer.isBuffer(rawBody)) return null
  try {
    const body = JSON.parse(rawBody.toString('utf8'))
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null
  } catch {
    return null
  }
}

function makeEventRecord({ eventId, eventType, paymentId = '', orderNumber = '', status, reason = '' }) {
  return new PaymentWebhookEvent({ _id: eventId, eventType, paymentId, orderNumber, status, reason })
}

export const receiveRazorpayWebhook = asyncHandler(async (request, response) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET
  if (!secret) return response.status(503).json({ error: 'Razorpay webhook is not configured.' })

  const rawBody = request.body
  const signature = request.get('x-razorpay-signature')
  if (!verifyRazorpayWebhookSignature(rawBody, signature, secret)) {
    return response.status(401).json({ error: 'Razorpay webhook signature is invalid.' })
  }

  const eventId = request.get('x-razorpay-event-id')
  if (!eventId || eventId.length > 200) {
    return response.status(400).json({ error: 'Razorpay event ID is required.' })
  }
  const webhook = parseWebhookBody(rawBody)
  if (!webhook || typeof webhook.event !== 'string' || webhook.event.length > 100) {
    return response.status(400).json({ error: 'Razorpay webhook payload is invalid.' })
  }

  const payment = webhook.payload?.payment?.entity
  const session = await mongoose.startSession()
  try {
    await session.withTransaction(async () => {
      if (webhook.event !== 'payment.captured') {
        await makeEventRecord({
          eventId,
          eventType: webhook.event,
          paymentId: typeof payment?.id === 'string' ? payment.id : '',
          status: 'ignored',
          reason: 'Event does not change order payment state.',
        }).save({ session })
        return
      }

      if (!payment || typeof payment.id !== 'string' || typeof payment.order_id !== 'string') {
        await makeEventRecord({
          eventId,
          eventType: webhook.event,
          status: 'review_required',
          reason: 'Captured payment details are missing.',
        }).save({ session })
        return
      }

      const order = await Order.findOne({
        paymentGatewayOrderId: payment.order_id,
        paymentMethod: { $in: ['razorpay', 'upi', 'google_pay'] },
      }).session(session)
      if (!order) {
        await makeEventRecord({
          eventId,
          eventType: webhook.event,
          paymentId: payment.id,
          status: 'review_required',
          reason: 'No matching store order was found.',
        }).save({ session })
        return
      }

      const eventRecord = (status, reason = '') => makeEventRecord({
        eventId,
        eventType: webhook.event,
        paymentId: payment.id,
        orderNumber: order.orderNumber,
        status,
        reason,
      })

      if (payment.status !== 'captured'
        || payment.amount !== Math.round(order.total * 100)
        || payment.currency !== order.currency) {
        await eventRecord('review_required', 'Captured payment amount, currency, or status does not match the order.').save({ session })
        return
      }

      if (order.paymentStatus === 'paid') {
        const samePayment = order.paymentId === payment.id
        await eventRecord(samePayment ? 'processed' : 'review_required',
          samePayment ? '' : 'A different payment is already recorded for this order.').save({ session })
        return
      }

      const canFulfill = order.status === 'pending_payment' && order.paymentStatus === 'pending'
      order.paymentId = payment.id
      order.paymentStatus = 'paid'
      order.paymentExpiresAt = null
      if (canFulfill) order.status = 'processing'
      await order.save({ session })

      if (canFulfill) {
        const user = await User.findById(order.user).session(session)
        await enqueueOrderNotifications({
          order,
          user,
          events: ['order_confirmation', 'payment_confirmation'],
          session,
        })
        await eventRecord('processed').save({ session })
        return
      }

      await eventRecord('review_required', 'Payment was captured after the order became ineligible for fulfillment.').save({ session })
    })
  } catch (error) {
    if (error.code === 11000) return response.status(200).json({ received: true, duplicate: true })
    throw error
  } finally {
    await session.endSession()
  }

  return response.status(200).json({ received: true })
})
