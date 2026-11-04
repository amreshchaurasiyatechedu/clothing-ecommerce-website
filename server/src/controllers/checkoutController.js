import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import mongoose from 'mongoose'
import Razorpay from 'razorpay'
import Cart from '../models/Cart.js'
import Order from '../models/Order.js'
import Product from '../models/Product.js'
import AdminSettings from '../models/AdminSettings.js'
import User from '../models/User.js'
import { calculateCartSummary, CartError, validateQuantity, validateVariant } from '../cart/cartLogic.js'
import { AuthError } from '../auth/AuthError.js'
import { normalizeIdentifier } from '../auth/authValidation.js'
import { enqueueOrderNotifications } from '../services/orderNotificationQueue.js'
import { asyncHandler } from '../utils/asyncHandler.js'
import { isIndianPincode, isPincodeServiceable } from '../delivery/indianPincode.js'

const paymentMethods = new Set(['razorpay', 'upi', 'google_pay', 'cod'])
const paymentHoldMs = 15 * 60 * 1000
const paymentHoldCleanupIntervalMs = 60 * 1000
const addressFields = new Set(['fullName', 'phone', 'houseBuilding', 'street', 'city', 'state', 'pincode', 'country'])
const requiredAddressFields = [...addressFields]

export class CheckoutError extends Error {
  constructor(message, statusCode = 400) {
    super(message)
    this.name = 'CheckoutError'
    this.statusCode = statusCode
  }
}

function configAmount(name, fallback) {
  const value = Number(process.env[name])
  return Number.isFinite(value) && value >= 0 ? value : fallback
}

function configDays(name, fallback) {
  const value = Number(process.env[name])
  return Number.isInteger(value) && value >= 1 && value <= 30 ? value : fallback
}

export function validateCheckoutRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new CheckoutError('Checkout information is required.')
  const unknownFields = Object.keys(body).filter((field) => !['addressId', 'deliveryAddress', 'paymentMethod'].includes(field))
  if (unknownFields.length) throw new CheckoutError(`Unsupported checkout fields: ${unknownFields.join(', ')}.`)
  if (!paymentMethods.has(body.paymentMethod)) throw new CheckoutError('Choose a supported payment method.')
  if (body.addressId !== undefined && (typeof body.addressId !== 'string' || !mongoose.isValidObjectId(body.addressId))) {
    throw new CheckoutError('Choose a valid saved delivery address.')
  }
  if (body.addressId !== undefined && body.deliveryAddress !== undefined) {
    throw new CheckoutError('Choose a saved address or enter a new address, not both.')
  }
  return body
}

export function validateDeliveryAddress(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new CheckoutError('A delivery address is required.')
  const unknownFields = Object.keys(input).filter((field) => !addressFields.has(field) && field !== 'label' && field !== 'isDefault')
  if (unknownFields.length) throw new CheckoutError(`Unsupported address fields: ${unknownFields.join(', ')}.`)
  const address = {}
  for (const field of requiredAddressFields) {
    const value = input[field]
    if (typeof value !== 'string' || !value.trim()) throw new CheckoutError(`${field} is required.`)
    address[field] = value.trim()
  }

  address.phone = normalizeIdentifier('phone', address.phone)
  if (address.fullName.length > 120) throw new CheckoutError('Full name must be 120 characters or fewer.')
  for (const field of ['houseBuilding', 'street']) {
    if (address[field].length > 160) throw new CheckoutError(`${field} must be 160 characters or fewer.`)
  }
  for (const field of ['city', 'state', 'country']) {
    if (address[field].length > 80) throw new CheckoutError(`${field} must be 80 characters or fewer.`)
  }
  if (!isIndianPincode(address.pincode)) throw new CheckoutError('Enter a valid 6-digit Indian pincode.')
  if (!['india', 'in'].includes(address.country.toLowerCase())) throw new CheckoutError('Delivery is currently available within India only.')
  address.country = 'India'
  if (!isPincodeServiceable(address.pincode)) throw new CheckoutError('Delivery is not available to this pincode yet.')
  return address
}

function resolveAddress(user, body) {
  if (body.addressId) {
    const savedAddress = user.addresses.id(body.addressId)
    if (!savedAddress) throw new CheckoutError('Saved delivery address was not found.', 404)
    return validateDeliveryAddress({
      fullName: savedAddress.fullName,
      phone: savedAddress.phone,
      houseBuilding: savedAddress.houseBuilding,
      street: savedAddress.street,
      city: savedAddress.city,
      state: savedAddress.state,
      pincode: savedAddress.pincode,
      country: savedAddress.country,
    })
  }
  return validateDeliveryAddress(body.deliveryAddress)
}

export function buildOrderItems(cart, productsById) {
  if (!cart?.items.length) throw new CheckoutError('Your cart is empty.', 409)
  return cart.items.map((item) => {
    const product = productsById.get(item.productId)
    if (!product || product.isVisible === false || product.isArchived === true) throw new CheckoutError(`Product ${item.productId} is no longer available.`, 409)
    validateVariant(product, item.size, item.color)
    validateQuantity(item.quantity, null)
    const unitPrice = product.discountPrice ?? product.price
    return {
      productId: product.productId,
      name: product.name,
      image: product.images?.[0] ?? '',
      size: item.size,
      color: item.color,
      quantity: item.quantity,
      unitPrice,
      inventoryTracked: false,
    }
  })
}

export function summarizeOrder(items) {
  const pricedItems = items.map((item) => {
    const product = item._product
    return { regularPrice: product.price, unitPrice: item.unitPrice, quantity: item.quantity }
  })
  return calculateCartSummary(pricedItems, {
    freeShippingThreshold: configAmount('FREE_SHIPPING_THRESHOLD', 5000),
    deliveryCharge: configAmount('DELIVERY_CHARGE', 149),
  })
}

export function getRazorpay() {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    throw new CheckoutError('Razorpay checkout is not configured.', 503)
  }
  if ((process.env.PAYMENT_CURRENCY || 'INR').toUpperCase() !== 'INR') {
    throw new CheckoutError('UPI and Google Pay checkout currently require INR.', 503)
  }
  return new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET })
}

function orderResponse(order) {
  return order.toJSON()
}

export function verifyRazorpaySignature(orderId, paymentId, signature, secret) {
  if (![orderId, paymentId, signature, secret].every((value) => typeof value === 'string' && value.length > 0)) return false
  if (!/^[a-f\d]{64}$/i.test(signature)) return false
  const expected = createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest()
  const supplied = Buffer.from(signature, 'hex')
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}

function validateRazorpayPaymentDetails(payment, order) {
  if (!payment || payment.order_id !== order.paymentGatewayOrderId) {
    throw new CheckoutError('Razorpay payment does not match this order.', 400)
  }
  if (payment.amount !== Math.round(order.total * 100) || payment.currency !== order.currency) {
    throw new CheckoutError('Razorpay payment amount or currency does not match this order.', 400)
  }
}

export function validateRazorpayPayment(payment, order) {
  validateRazorpayPaymentDetails(payment, order)
  if (payment.status !== 'captured') {
    throw new CheckoutError('Razorpay has not captured this payment yet.', 409)
  }
}

async function releaseOrderInventory(order, session) {
  for (const item of order.items) {
    if (!item.inventoryTracked) continue
    const product = await Product.findOne({ productId: item.productId }).select('variantInventory').session(session)
    const isVariantTracked = product?.variantInventory?.length > 0
    const filter = { productId: item.productId }
    const increment = { stock: item.quantity }
    if (isVariantTracked) {
      filter.variantInventory = { $elemMatch: { size: item.size, color: item.color } }
      increment['variantInventory.$.stock'] = item.quantity
    }
    const result = await Product.updateOne(filter, { $inc: increment }, { session })
    if (result.modifiedCount !== 1) throw new CartError(`Could not restore inventory for ${item.productId} (${item.size}, ${item.color}).`, 409)
  }
}

async function restoreCartFromOrder(order, session) {
  let cart = await Cart.findOne({ user: order.user }).session(session)
  if (!cart) cart = new Cart({ user: order.user, items: [] })
  for (const orderItem of order.items) {
    const existing = cart.items.find((item) => item.productId === orderItem.productId
      && item.size === orderItem.size && item.color === orderItem.color)
    if (existing) existing.quantity += orderItem.quantity
    else cart.items.push({
      productId: orderItem.productId,
      size: orderItem.size,
      color: orderItem.color,
      quantity: orderItem.quantity,
    })
  }
  await cart.save({ session })
}

async function cancelPendingOrder(userId, orderNumber, paymentStatus = 'failed') {
  const session = await mongoose.startSession()
  let cancelled = false
  try {
    await session.withTransaction(async () => {
      const order = await Order.findOne({
        user: userId,
        orderNumber,
        paymentStatus: 'pending',
        $or: [
          { status: 'pending_payment' },
          { paymentMethod: 'cod', status: { $in: ['confirmed', 'processing'] } },
        ],
      }).session(session)
      if (!order) return
      const originalStatus = order.status
      await releaseOrderInventory(order, session)
      await restoreCartFromOrder(order, session)
      order.status = 'cancelled'
      if (order.paymentMethod !== 'cod') order.paymentStatus = paymentStatus
      order.paymentExpiresAt = null
      await order.save({ session })
      if (originalStatus !== 'pending_payment') {
        const user = await User.findById(order.user).session(session)
        await enqueueOrderNotifications({ order, user, events: ['order_cancelled'], session })
      }
      cancelled = true
    })
  } finally {
    await session.endSession()
  }
  return cancelled
}

export function buildExpiredPaymentOrderFilter({ userId, now = new Date() } = {}) {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) throw new TypeError('now must be a valid Date.')
  return {
    ...(userId ? { user: userId } : {}),
    status: 'pending_payment',
    paymentExpiresAt: { $lte: now },
  }
}

export async function releaseExpiredOrders(userId) {
  const expired = await Order.find(buildExpiredPaymentOrderFilter({ userId })).select('orderNumber user')
  for (const order of expired) await cancelPendingOrder(order.user, order.orderNumber)
}

export function startExpiredPaymentCleanupJob({ intervalMs = paymentHoldCleanupIntervalMs } = {}) {
  let running = false
  const cleanup = async () => {
    if (running) return
    running = true
    try {
      await releaseExpiredOrders()
    } catch (error) {
      console.error('Expired payment hold cleanup failed:', error.message)
    } finally {
      running = false
    }
  }
  void cleanup()
  const timer = setInterval(() => { void cleanup() }, intervalMs)
  timer.unref?.()
  return timer
}

export const createCheckoutOrder = asyncHandler(async (request, response) => {
  const input = validateCheckoutRequest(request.body)
  await releaseExpiredOrders(request.user.id)
  const now = new Date()
  const pending = await Order.findOne({ user: request.user.id, status: 'pending_payment', paymentExpiresAt: { $gt: now } }).select('orderNumber')
  if (pending) throw new CheckoutError('Finish or cancel your existing payment before starting another checkout.', 409)

  const onlinePayment = input.paymentMethod !== 'cod'
  const razorpay = onlinePayment ? getRazorpay() : null
  const holdUntil = onlinePayment ? new Date(Date.now() + paymentHoldMs) : null
  const session = await mongoose.startSession()
  let order
  let orderItems
  let summary

  try {
    await session.withTransaction(async () => {
      const [user, cart] = await Promise.all([
        User.findById(request.user.id).session(session),
        Cart.findOne({ user: request.user.id }).session(session),
      ])
      if (!user) throw new CheckoutError('User account was not found.', 404)
      const shippingAddress = resolveAddress(user, input)
      if (!input.addressId) {
        user.addresses.push({ ...shippingAddress, label: 'Checkout address', isDefault: user.addresses.length === 0 })
        await user.save({ session })
      }
      if (!cart?.items.length) throw new CheckoutError('Your cart is empty.', 409)

      const productIds = [...new Set(cart.items.map((item) => item.productId))]
      const products = await Product.find({ productId: { $in: productIds } }).session(session)
      const productsById = new Map(products.map((product) => [product.productId, product]))
      orderItems = buildOrderItems(cart, productsById).map((item) => ({ ...item, _product: productsById.get(item.productId) }))
      const adminSettings = await AdminSettings.findOne({ key: 'store' }).session(session)
      summary = summarizeOrder(orderItems)
      if (summary.total <= 0) throw new CheckoutError('Order total must be greater than zero.')

      for (const item of orderItems) {
        const product = productsById.get(item.productId)
        const filter = {
          productId: item.productId,
          isAvailable: true,
          isVisible: { $ne: false },
          isArchived: { $ne: true },
        }
        let update
        if (item.inventoryTracked) {
          const isVariantTracked = product.variantInventory?.length > 0
          filter.stock = { $gte: item.quantity }
          update = { $inc: { stock: -item.quantity } }
          if (isVariantTracked) {
            filter.variantInventory = { $elemMatch: { size: item.size, color: item.color, stock: { $gte: item.quantity } } }
            update.$inc['variantInventory.$.stock'] = -item.quantity
          }
        } else {
          update = { $set: { isAvailable: true } }
        }
        const result = await Product.updateOne(filter, update, { session })
        if (result.matchedCount !== 1) {
          const reason = item.inventoryTracked ? `Not enough stock for ${item.name} in size ${item.size}, color ${item.color}. Review your cart.` : `${item.name} is no longer available.`
          throw new CartError(reason, 409)
        }
      }

      const orderNumber = `CF-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`
      const [created] = await Order.create([{
        orderNumber,
        user: user._id,
        items: orderItems.map(({ _product, ...item }) => item),
        shippingAddress,
        subtotal: summary.originalSubtotal,
        discount: summary.discount,
        shipping: summary.deliveryCharge,
        total: summary.total,
        status: onlinePayment ? 'pending_payment' : 'confirmed',
        paymentStatus: 'pending',
        paymentMethod: input.paymentMethod,
        currency: 'INR',
        paymentExpiresAt: holdUntil,
        estimatedDeliveryAt: new Date(Date.now() + (adminSettings?.expectedDeliveryDays ?? configDays('EXPECTED_DELIVERY_DAYS', 5)) * 24 * 60 * 60 * 1000),
      }], { session })
      order = created
      if (!onlinePayment) {
        await enqueueOrderNotifications({ order, user, events: ['order_confirmation'], session })
      }
      cart.items = []
      await cart.save({ session })
    })
  } finally {
    await session.endSession()
  }

  if (!onlinePayment) {
    return response.status(201).json({ order: orderResponse(order) })
  }

  try {
    const gatewayOrder = await razorpay.orders.create({
      amount: Math.round(summary.total * 100),
      currency: 'INR',
      receipt: order.orderNumber,
      notes: { orderNumber: order.orderNumber, userId: request.user.id, preferredMethod: input.paymentMethod },
    })
    order.paymentGatewayOrderId = gatewayOrder.id
    await order.save()
    return response.status(201).json({
      order: orderResponse(order),
      payment: {
        provider: 'razorpay',
        keyId: process.env.RAZORPAY_KEY_ID,
        orderId: gatewayOrder.id,
        amount: gatewayOrder.amount,
        currency: gatewayOrder.currency,
        preferredMethod: input.paymentMethod,
      },
    })
  } catch (error) {
    await cancelPendingOrder(request.user.id, order.orderNumber)
    if (error instanceof CheckoutError) throw error
    console.error('Could not create Razorpay order:', error.message)
    throw new CheckoutError('Could not start payment. Your cart has been restored; please try again.', 502)
  }
})

export const verifyCheckoutPayment = asyncHandler(async (request, response) => {
  const { razorpay_order_id: gatewayOrderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = request.body ?? {}
  if (![gatewayOrderId, paymentId, signature].every((value) => typeof value === 'string' && value.length > 0)) {
    throw new CheckoutError('Payment verification details are incomplete.')
  }

  const order = await Order.findOne({
    user: request.user.id,
    orderNumber: request.params.orderNumber,
    paymentGatewayOrderId: gatewayOrderId,
  })
  if (!order) throw new CheckoutError('This payment session is invalid or expired.', 409)
  const secret = process.env.RAZORPAY_KEY_SECRET
  if (!secret) throw new CheckoutError('Razorpay checkout is not configured.', 503)
  if (!verifyRazorpaySignature(gatewayOrderId, paymentId, signature, secret)) {
    throw new CheckoutError('Payment signature could not be verified.', 400)
  }
  if (order.paymentStatus === 'paid' && order.paymentId === paymentId) {
    return response.json({ order: orderResponse(order) })
  }
  if (order.status !== 'pending_payment' || !order.paymentExpiresAt || order.paymentExpiresAt <= new Date()) {
    throw new CheckoutError('This payment session is invalid or expired.', 409)
  }

  let gatewayPayment
  try {
    const razorpay = getRazorpay()
    gatewayPayment = await razorpay.payments.fetch(paymentId)
    validateRazorpayPaymentDetails(gatewayPayment, order)
    if (gatewayPayment.status === 'authorized') {
      try {
        gatewayPayment = await razorpay.payments.capture(paymentId, Math.round(order.total * 100), order.currency)
      } catch {
        gatewayPayment = await razorpay.payments.fetch(paymentId)
      }
    }
  } catch (error) {
    if (error instanceof CheckoutError) throw error
    throw new CheckoutError('Could not confirm payment with Razorpay. Please retry shortly.', 502)
  }
  validateRazorpayPayment(gatewayPayment, order)

  order.paymentId = paymentId
  const session = await mongoose.startSession()
  let confirmedOrder
  try {
    await session.withTransaction(async () => {
      const currentOrder = await Order.findOne({
        user: request.user.id,
        orderNumber: request.params.orderNumber,
        paymentGatewayOrderId: gatewayOrderId,
        status: 'pending_payment',
        paymentStatus: 'pending',
      }).session(session)
      if (!currentOrder) {
        const alreadyConfirmed = await Order.findOne({
          user: request.user.id,
          orderNumber: request.params.orderNumber,
          paymentGatewayOrderId: gatewayOrderId,
          paymentId,
          paymentStatus: 'paid',
        }).session(session)
        if (alreadyConfirmed) {
          confirmedOrder = alreadyConfirmed
          return
        }
        throw new CheckoutError('This payment session has already been completed or is no longer valid.', 409)
      }
      currentOrder.paymentId = paymentId
      currentOrder.paymentStatus = 'paid'
      currentOrder.status = 'processing'
      currentOrder.paymentExpiresAt = null
      await currentOrder.save({ session })
      const user = await User.findById(currentOrder.user).session(session)
      await enqueueOrderNotifications({
        order: currentOrder,
        user,
        events: ['order_confirmation', 'payment_confirmation'],
        session,
      })
      confirmedOrder = currentOrder
    })
  } finally {
    await session.endSession()
  }
  return response.json({ order: orderResponse(confirmedOrder) })
})

export const cancelCheckoutOrder = asyncHandler(async (request, response) => {
  const cancelled = await cancelPendingOrder(request.user.id, request.params.orderNumber)
  if (!cancelled) throw new CheckoutError('This order can no longer be cancelled.', 409)
  response.status(204).end()
})