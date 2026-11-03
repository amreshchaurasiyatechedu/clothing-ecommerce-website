import mongoose from 'mongoose'
import Order from '../models/Order.js'
import Product from '../models/Product.js'
import { enqueueOrderNotifications } from '../services/orderNotificationQueue.js'
import { asyncHandler } from '../utils/asyncHandler.js'

const orderStatuses = new Set([
  'pending', 'pending_payment', 'confirmed', 'paid', 'processing', 'packed',
  'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'returned', 'refunded',
])
const statusTransitions = new Map([
  ['pending', new Set(['confirmed', 'cancelled'])],
  ['pending_payment', new Set(['cancelled'])],
  ['confirmed', new Set(['processing', 'cancelled'])],
  ['paid', new Set(['processing', 'cancelled'])],
  ['processing', new Set(['packed', 'cancelled'])],
  ['packed', new Set(['shipped', 'cancelled'])],
  ['shipped', new Set(['out_for_delivery', 'delivered'])],
  ['out_for_delivery', new Set(['delivered'])],
  ['delivered', new Set(['returned'])],
  ['cancelled', new Set(['refunded'])],
  ['returned', new Set(['refunded'])],
])
const paymentStatusTransitions = new Map([
  ['pending', new Set(['paid', 'failed'])],
  ['paid', new Set(['refunded'])],
  ['failed', new Set()],
  ['refunded', new Set()],
])
const updateFields = new Set(['orderStatus', 'paymentStatus', 'carrier', 'trackingNumber', 'trackingUrl'])

export class OrderManagementError extends Error {
  constructor(message, statusCode = 400) {
    super(message)
    this.name = 'OrderManagementError'
    this.statusCode = statusCode
  }
}

export function validateOrderStatusRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new OrderManagementError('Order status update must be an object.')
  }
  const fields = Object.keys(body)
  if (!fields.length || fields.some((field) => !updateFields.has(field))) {
    throw new OrderManagementError('Unsupported or empty order update fields.')
  }
  const updates = {}
  if (body.orderStatus !== undefined) {
    if (!orderStatuses.has(body.orderStatus)) throw new OrderManagementError('Choose a supported order status.')
    updates.orderStatus = body.orderStatus
  }
  if (body.paymentStatus !== undefined) {
    if (!['pending', 'paid', 'failed', 'refunded'].includes(body.paymentStatus)) {
      throw new OrderManagementError('Choose a supported payment status.')
    }
    updates.paymentStatus = body.paymentStatus
  }
  for (const field of ['carrier', 'trackingNumber']) {
    if (body[field] === undefined) continue
    if (typeof body[field] !== 'string' || body[field].trim().length > (field === 'carrier' ? 80 : 100)) {
      throw new OrderManagementError(`${field} must be a string within its length limit.`)
    }
    updates[field] = body[field].trim()
  }
  if (body.trackingUrl !== undefined) {
    if (typeof body.trackingUrl !== 'string' || body.trackingUrl.length > 2048) {
      throw new OrderManagementError('trackingUrl must be an HTTPS URL of 2048 characters or fewer.')
    }
    if (body.trackingUrl) {
      let trackingUrl
      try { trackingUrl = new URL(body.trackingUrl) } catch { throw new OrderManagementError('trackingUrl must be a valid HTTPS URL.') }
      if (trackingUrl.protocol !== 'https:') throw new OrderManagementError('trackingUrl must use HTTPS.')
    }
    updates.trackingUrl = body.trackingUrl.trim()
  }
  return updates
}

export function validateOrderStatusTransition(currentStatus, nextStatus, paymentStatus) {
  if (currentStatus === nextStatus) return
  if (currentStatus === 'pending_payment' && nextStatus === 'processing' && paymentStatus === 'paid') return
  if (!statusTransitions.get(currentStatus)?.has(nextStatus)) {
    throw new OrderManagementError(`Order cannot transition from ${currentStatus} to ${nextStatus}.`, 409)
  }
}

export function validatePaymentStatusTransition(currentStatus, nextStatus) {
  if (currentStatus === nextStatus) return
  if (!paymentStatusTransitions.get(currentStatus)?.has(nextStatus)) {
    throw new OrderManagementError(`Payment cannot transition from ${currentStatus} to ${nextStatus}.`, 409)
  }
}

export function validateOrderCancellation(currentStatus) {
  if (currentStatus === 'cancelled') throw new OrderManagementError('Order is already cancelled.', 409)
  validateOrderStatusTransition(currentStatus, 'cancelled')
}

async function cancelOrderAndRestoreInventory(orderNumber, updates) {
  const session = await mongoose.startSession()
  let cancelledOrder
  try {
    await session.withTransaction(async () => {
      const order = await Order.findOne({ orderNumber })
        .populate('user', 'name email phone phoneVerified whatsappOptIn')
        .session(session)
      if (!order) throw new OrderManagementError('Order not found.', 404)
      validateOrderCancellation(order.status)
      if (updates.paymentStatus !== undefined) validatePaymentStatusTransition(order.paymentStatus, updates.paymentStatus)
      if (updates.paymentStatus === 'failed' && (order.status !== 'pending_payment' || order.paymentMethod === 'cod')) {
        throw new OrderManagementError('Only an unpaid online order can be marked failed and cancelled.')
      }
      if (updates.paymentStatus === 'paid' && order.paymentMethod === 'cod' && order.status !== 'delivered') {
        throw new OrderManagementError('Cash-on-delivery orders can only be marked paid after delivery.')
      }
      if (updates.paymentStatus === 'paid') {
        throw new OrderManagementError('A cancelled order cannot be marked paid.')
      }

      const quantities = new Map()
      for (const item of order.items) quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity)
      for (const [productId, quantity] of quantities) {
        await Product.updateOne({ productId }, { $inc: { stock: quantity } }, { session })
      }

      const originalStatus = order.status
      const originalPaymentStatus = order.paymentStatus
      order.status = 'cancelled'
      order.paymentExpiresAt = null
      if (updates.paymentStatus !== undefined) order.paymentStatus = updates.paymentStatus
      else if (originalStatus === 'pending_payment' && order.paymentMethod !== 'cod' && order.paymentStatus === 'pending') order.paymentStatus = 'failed'
      for (const field of ['carrier', 'trackingNumber', 'trackingUrl']) {
        if (updates[field] !== undefined) order[field] = updates[field]
      }
      await order.save({ session })
      const changes = {
        orderStatus: originalStatus !== order.status,
        paymentStatus: originalPaymentStatus !== order.paymentStatus,
      }
      await enqueueOrderNotifications({ order, user: order.user, events: getOrderNotificationEvents(order, changes), session })
      cancelledOrder = order
    })
  } finally {
    await session.endSession()
  }
  return cancelledOrder
}

export const updateOrderStatus = asyncHandler(async (request, response) => {
  const updates = validateOrderStatusRequest(request.body)
  if (updates.orderStatus === 'cancelled' || updates.paymentStatus === 'failed') {
    const order = await cancelOrderAndRestoreInventory(request.params.orderNumber, updates)
    return response.json({ order: order.toJSON() })
  }

  const session = await mongoose.startSession()
  let order
  try {
    await session.withTransaction(async () => {
      order = await Order.findOne({ orderNumber: request.params.orderNumber })
        .populate('user', 'name email phone phoneVerified whatsappOptIn')
        .session(session)
      if (!order) throw new OrderManagementError('Order not found.', 404)
      if (updates.orderStatus !== undefined) validateOrderStatusTransition(order.status, updates.orderStatus, updates.paymentStatus)
      if (updates.paymentStatus !== undefined) validatePaymentStatusTransition(order.paymentStatus, updates.paymentStatus)
      if (updates.orderStatus === 'refunded' && updates.paymentStatus !== 'refunded' && order.paymentStatus !== 'refunded') {
        throw new OrderManagementError('Mark the payment refunded before marking the order refunded.')
      }
      if (updates.paymentStatus === 'paid' && order.paymentMethod === 'cod' && order.status !== 'delivered') {
        throw new OrderManagementError('Cash-on-delivery orders can only be marked paid after delivery.')
      }
      if (updates.paymentStatus === 'refunded' && !['cancelled', 'returned', 'refunded'].includes(order.status)) {
        throw new OrderManagementError('Cancel or return the order before marking its payment refunded.')
      }

      const originalStatus = order.status
      const originalPaymentStatus = order.paymentStatus
      const originalShipment = `${order.carrier}|${order.trackingNumber}|${order.trackingUrl}`

      if (updates.orderStatus !== undefined) {
        order.status = updates.orderStatus
        if (updates.orderStatus === 'delivered' && !order.deliveredAt) order.deliveredAt = new Date()
      }
      if (updates.paymentStatus !== undefined) {
        order.paymentStatus = updates.paymentStatus
        if (updates.paymentStatus === 'paid' && order.status === 'pending_payment') order.status = 'processing'
        if (updates.paymentStatus === 'paid') order.paymentExpiresAt = null
      }
      for (const field of ['carrier', 'trackingNumber', 'trackingUrl']) {
        if (updates[field] !== undefined) order[field] = updates[field]
      }
      await order.save({ session })
      const changed = {
        orderStatus: order.status !== originalStatus,
        paymentStatus: order.paymentStatus !== originalPaymentStatus,
        shipment: ['shipped', 'out_for_delivery'].includes(order.status)
          && originalShipment !== `${order.carrier}|${order.trackingNumber}|${order.trackingUrl}`,
      }
      await enqueueOrderNotifications({ order, user: order.user, events: getOrderNotificationEvents(order, changed), session })
    })
  } finally {
    await session.endSession()
  }
  return response.json({ order: order.toJSON() })
})

export function getOrderNotificationEvents(order, changes) {
  if (!changes.orderStatus && !changes.paymentStatus && !changes.shipment) return []
  const events = []
  if (changes.orderStatus && order.status === 'confirmed') events.push('order_confirmation')
  if (changes.orderStatus && order.status === 'processing') events.push('order_processing')
  if (changes.paymentStatus && order.paymentStatus === 'paid') events.push('payment_confirmation')
  if ((changes.orderStatus || changes.shipment) && order.status === 'shipped') events.push('order_shipped')
  if (changes.orderStatus && order.status === 'out_for_delivery') events.push('out_for_delivery')
  if (changes.orderStatus && order.status === 'delivered') events.push('order_delivered')
  if (changes.orderStatus && order.status === 'cancelled') events.push('order_cancelled')
  if (changes.paymentStatus && order.paymentStatus === 'refunded') events.push('refund_initiated')
  return events
}