import assert from 'node:assert/strict'
import test from 'node:test'
import { createHmac } from 'node:crypto'
import { buildExpiredPaymentOrderFilter, buildOrderItems, CheckoutError, getRazorpay, summarizeOrder, validateCheckoutRequest, validateDeliveryAddress, validateRazorpayPayment, verifyRazorpaySignature } from '../src/controllers/checkoutController.js'
import { verifyRazorpayWebhookSignature } from '../src/controllers/razorpayWebhookController.js'
import { errorHandler } from '../src/middleware/errorHandler.js'
import { buildCodOrderConfirmation, buildOrderUpdateNotification, buildTwilioOrderNotification } from '../src/services/orderNotification.js'
import { validateOrderCancellation, validateOrderStatusRequest, validateOrderStatusTransition, validatePaymentStatusTransition } from '../src/controllers/orderController.js'
import { isIndianPincode, isPincodeServiceable, lookupIndianPincode } from '../src/delivery/indianPincode.js'

const validAddress = {
  fullName: 'Taylor Customer',
  phone: '+919876543210',
  houseBuilding: '12A',
  street: 'Market Road',
  city: 'Mumbai',
  state: 'Maharashtra',
  pincode: '400001',
  country: 'India',
}

test('expired payment holds are scoped by owner when requested and globally schedulable', () => {
  const now = new Date('2026-10-01T12:00:00.000Z')
  assert.deepEqual(buildExpiredPaymentOrderFilter({ userId: 'customer-1', now }), {
    user: 'customer-1',
    status: 'pending_payment',
    paymentExpiresAt: { $lte: now },
  })
  assert.deepEqual(buildExpiredPaymentOrderFilter({ now }), {
    status: 'pending_payment',
    paymentExpiresAt: { $lte: now },
  })
  assert.throws(() => buildExpiredPaymentOrderFilter({ now: new Date(Number.NaN) }), /valid Date/)
})

test('checkout accepts the supported payment methods and rejects malformed requests', () => {
  for (const paymentMethod of ['razorpay', 'upi', 'google_pay', 'cod']) {
    assert.equal(validateCheckoutRequest({ paymentMethod }).paymentMethod, paymentMethod)
  }
  assert.throws(() => validateCheckoutRequest({ paymentMethod: 'crypto' }), /supported payment method/)
  assert.throws(() => validateCheckoutRequest({ paymentMethod: 'cod', total: 1 }), /Unsupported checkout fields/)
  assert.throws(() => validateCheckoutRequest({ paymentMethod: 'cod', addressId: 'invalid-id' }), /valid saved delivery address/)
})

test('checkout validates all delivery address fields and E.164 phone', () => {
  assert.deepEqual(validateDeliveryAddress(validAddress), validAddress)
  assert.throws(() => validateDeliveryAddress({ ...validAddress, phone: '9876543210' }), /E.164 format/)
  assert.throws(() => validateDeliveryAddress({ ...validAddress, pincode: '1' }), /6-digit Indian pincode/)
  assert.throws(() => validateDeliveryAddress({ ...validAddress, pincode: '94103' }), /6-digit Indian pincode/)
  assert.throws(() => validateDeliveryAddress({ ...validAddress, country: 'United States' }), /within India only/)
  const missingCity = { ...validAddress }
  delete missingCity.city
  assert.throws(() => validateDeliveryAddress(missingCity), /city is required/)
})

test('order lines use current prices and product availability without claiming quantity tracking', () => {
  const product = {
    productId: 'everyday-chino',
    name: 'Everyday Chino',
    images: ['chino.jpg'],
    sizes: ['S', 'M', 'L'],
    colors: ['Moss', 'Navy'],
    stock: 5,
    variantInventory: [
      { size: 'S', color: 'Moss', stock: 0 }, { size: 'S', color: 'Navy', stock: 0 },
      { size: 'M', color: 'Moss', stock: 5 }, { size: 'M', color: 'Navy', stock: 0 },
      { size: 'L', color: 'Moss', stock: 0 }, { size: 'L', color: 'Navy', stock: 0 },
    ],
    price: 5999,
    discountPrice: 4799,
    isVisible: true,
    isAvailable: true,
  }
  const lines = buildOrderItems({ items: [{ productId: product.productId, size: 'M', color: 'Moss', quantity: 2 }] }, new Map([[product.productId, product]]))
  const withProducts = lines.map((line) => ({ ...line, _product: product }))
  assert.equal(lines[0].unitPrice, 4799)
  assert.equal(lines[0].inventoryTracked, false)
  assert.equal(lines[0].image, 'chino.jpg')
  assert.deepEqual(summarizeOrder(withProducts), {
    originalSubtotal: 11998,
    subtotal: 9598,
    discount: 2400,
    deliveryCharge: 0,
    total: 9598,
  })
  assert.throws(() => buildOrderItems({ items: [{ productId: product.productId, size: 'XXL', color: 'Moss', quantity: 1 }] }, new Map([[product.productId, product]])), /available size/)
  assert.equal(buildOrderItems({ items: [{ productId: product.productId, size: 'M', color: 'Moss', quantity: 600 }] }, new Map([[product.productId, product]]))[0].quantity, 600)
  assert.throws(() => buildOrderItems({ items: [{ productId: product.productId, size: 'M', color: 'Moss', quantity: 1 }] }, new Map([[product.productId, {
    ...product,
    isAvailable: false,
  }]])), (error) => error.statusCode === 409 && /unavailable/.test(error.message))
  assert.throws(() => buildOrderItems({ items: [{ productId: product.productId, size: 'M', color: 'Moss', quantity: 1 }] }, new Map([[product.productId, { ...product, isVisible: false }]])), /no longer available/)
  assert.doesNotThrow(() => buildOrderItems({ items: [{ productId: product.productId, size: 'M', color: 'Moss', quantity: 1 }] }, new Map([[product.productId, { ...product, isVisible: undefined }]])))
  assert.doesNotThrow(() => buildOrderItems({ items: [{ productId: product.productId, size: 'M', color: 'Moss', quantity: 1 }] }, new Map([[product.productId, { ...product, variantInventory: [] }]])))
})

test('Razorpay payment signatures are verified against the server secret', () => {
  const orderId = 'order_gateway_123'
  const paymentId = 'pay_gateway_456'
  const secret = 'razorpay-test-secret'
  const signature = createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex')
  assert.equal(verifyRazorpaySignature(orderId, paymentId, signature, secret), true)
  assert.equal(verifyRazorpaySignature(orderId, paymentId, `${signature.slice(0, -2)}00`, secret), false)
  assert.equal(verifyRazorpaySignature(orderId, paymentId, signature, ''), false)
  assert.equal(verifyRazorpaySignature(orderId, paymentId, 'not-a-64-character-hex-signature', secret), false)
})

test('Razorpay SDK initialization rejects missing credentials without contacting Razorpay', () => {
  const originalKeyId = process.env.RAZORPAY_KEY_ID
  const originalKeySecret = process.env.RAZORPAY_KEY_SECRET
  try {
    delete process.env.RAZORPAY_KEY_ID
    delete process.env.RAZORPAY_KEY_SECRET
    assert.throws(() => getRazorpay(), (error) => error instanceof CheckoutError
      && error.statusCode === 503
      && /not configured/.test(error.message))

    process.env.RAZORPAY_KEY_ID = 'rzp_test_mock'
    process.env.RAZORPAY_KEY_SECRET = 'mock-secret'
    const instance = getRazorpay()
    assert.ok(instance)
  } finally {
    if (originalKeyId === undefined) delete process.env.RAZORPAY_KEY_ID
    else process.env.RAZORPAY_KEY_ID = originalKeyId
    if (originalKeySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET
    else process.env.RAZORPAY_KEY_SECRET = originalKeySecret
  }
})

test('Razorpay webhook signatures authenticate the exact raw request body', () => {
  const rawBody = Buffer.from('{"event":"payment.captured","payload":{}}')
  const secret = 'razorpay-webhook-test-secret'
  const signature = createHmac('sha256', secret).update(rawBody).digest('hex')
  assert.equal(verifyRazorpayWebhookSignature(rawBody, signature, secret), true)
  assert.equal(verifyRazorpayWebhookSignature(Buffer.from(`${rawBody.toString()} `), signature, secret), false)
  assert.equal(verifyRazorpayWebhookSignature(rawBody, `${signature.slice(0, -2)}zz`, secret), false)
  assert.equal(verifyRazorpayWebhookSignature(rawBody, signature, ''), false)
  assert.equal(verifyRazorpayWebhookSignature(rawBody.toString(), signature, secret), false)
})

test('Razorpay payment records must match the order and be captured', () => {
  const order = { paymentGatewayOrderId: 'order_gateway_123', total: 9598, currency: 'INR' }
  const payment = { order_id: 'order_gateway_123', amount: 959800, currency: 'INR', status: 'captured' }
  assert.doesNotThrow(() => validateRazorpayPayment(payment, order))
  assert.throws(() => validateRazorpayPayment({ ...payment, order_id: 'order_other' }, order), /does not match this order/)
  assert.throws(() => validateRazorpayPayment({ ...payment, amount: 959801 }, order), /amount or currency/)
  assert.throws(() => validateRazorpayPayment({ ...payment, currency: 'USD' }, order), /amount or currency/)
  assert.throws(() => validateRazorpayPayment({ ...payment, status: 'authorized' }, order), /not captured/)
})

test('checkout configuration errors retain their safe, actionable messages', () => {
  const response = {
    statusCode: 0,
    body: null,
    status(code) { this.statusCode = code; return this },
    json(payload) { this.body = payload; return this },
  }
  errorHandler(new CheckoutError('Razorpay checkout is not configured.', 503), {}, response, () => {})
  assert.equal(response.statusCode, 503)
  assert.equal(response.body.error, 'Razorpay checkout is not configured.')
})

test('COD confirmation email includes the order, items, and amount due', () => {
  const email = buildCodOrderConfirmation({
    orderNumber: 'CF-ORDER-1001',
    shippingAddress: { fullName: 'Taylor Customer' },
    items: [{ name: 'Relaxed Oxford Shirt', size: 'M', color: 'Navy', quantity: 2 }],
    total: 15600,
  })
  assert.equal(email.subject, 'Your YAARI FITS Order Has Been Confirmed!')
  assert.match(email.text, /Order date:/)
  assert.match(email.text, /Payment method: Cash on delivery/)
  assert.match(email.text, /Estimated delivery: Not available/)
  assert.match(email.text, /Relaxed Oxford Shirt \(size M, Navy\), quantity 2/)
  assert.match(email.text, /15,600\.00/)
})

test('Twilio order notification covers confirmation, payment, shipment, delivery, and cancellation events', () => {
  const order = {
    orderNumber: 'CF-ORDER-1002',
    total: 2500,
    shippingAddress: { fullName: 'Taylor Customer', phone: '+919876543210' },
    carrier: 'ParcelCo',
    trackingNumber: 'TRK-456',
    trackingUrl: 'https://carrier.example/track/TRK-456',
  }
  const body = buildTwilioOrderNotification(order, [
    'order_confirmation', 'payment_confirmation', 'order_shipped',
    'out_for_delivery', 'order_delivered', 'order_cancelled',
  ])
  assert.match(body, /Your order has been confirmed!/)
  assert.match(body, /Order ID: CF-ORDER-1002/)
  assert.match(body, /Payment for order CF-ORDER-1002 is confirmed/)
  assert.match(body, /has shipped/)
  assert.match(body, /TRK-456/)
  assert.match(body, /out for delivery/)
  assert.match(body, /has been delivered/)
  assert.match(body, /has been cancelled/)
  assert.match(body, /Estimated delivery: .*estimate, not guaranteed/)
})

test('order status updates accept supported statuses and preserve fulfillment transitions', () => {
  assert.deepEqual(validateOrderStatusRequest({ orderStatus: 'packed' }), { orderStatus: 'packed' })
  assert.deepEqual(validateOrderStatusRequest({ paymentStatus: 'paid' }), { paymentStatus: 'paid' })
  assert.throws(() => validateOrderStatusRequest({ orderStatus: 'lost' }), /supported order status/)
  assert.throws(() => validateOrderStatusRequest({ paymentStatus: 'authorized' }), /supported payment status/)
  assert.throws(() => validateOrderStatusRequest({ orderStatus: 'shipped', totalAmount: 1 }), /Unsupported or empty/)
  assert.doesNotThrow(() => validateOrderStatusTransition('processing', 'packed'))
  assert.doesNotThrow(() => validateOrderStatusTransition('packed', 'packed'))
  assert.doesNotThrow(() => validateOrderStatusTransition('packed', 'shipped'))
  assert.doesNotThrow(() => validateOrderStatusTransition('shipped', 'delivered'))
  assert.doesNotThrow(() => validateOrderStatusTransition('pending_payment', 'processing', 'paid'))
  assert.doesNotThrow(() => validateOrderStatusTransition('processing', 'cancelled'))
  assert.doesNotThrow(() => validateOrderCancellation('processing'))
  assert.throws(() => validateOrderCancellation('cancelled'), /already cancelled/)
  assert.throws(() => validateOrderStatusTransition('pending_payment', 'processing'), /cannot transition/)
  assert.throws(() => validateOrderStatusTransition('delivered', 'processing'), /cannot transition/)
  assert.doesNotThrow(() => validatePaymentStatusTransition('pending', 'paid'))
  assert.doesNotThrow(() => validatePaymentStatusTransition('paid', 'refunded'))
  assert.throws(() => validatePaymentStatusTransition('pending', 'refunded'), /Payment cannot transition/)
  assert.deepEqual(validateOrderStatusRequest({ carrier: ' ParcelCo ', trackingNumber: 'TRK-123', trackingUrl: 'https://carrier.example/track/TRK-123' }), {
    carrier: 'ParcelCo', trackingNumber: 'TRK-123', trackingUrl: 'https://carrier.example/track/TRK-123',
  })
  assert.throws(() => validateOrderStatusRequest({ trackingUrl: 'javascript:alert(1)' }), /must use HTTPS/)
})

test('order update notification includes changed statuses and shipment tracking', () => {
  const notification = buildOrderUpdateNotification({
    orderNumber: 'CF-ORDER-1002',
    status: 'shipped',
    paymentStatus: 'paid',
    shippingAddress: { fullName: 'Taylor Customer' },
    carrier: 'ParcelCo',
    trackingNumber: 'TRK-456',
    trackingUrl: 'https://carrier.example/track/TRK-456',
    total: 2500,
  }, { orderStatus: true, paymentStatus: true })
  assert.equal(notification.subject, 'Order update: CF-ORDER-1002')
  assert.match(notification.text, /Order status: shipped/)
  assert.match(notification.text, /Payment status: paid/)
  assert.match(notification.text, /TRK-456/)
})

test('Indian pincode validation and configured serviceability prefixes are strict', () => {
  assert.equal(isIndianPincode('400001'), true)
  assert.equal(isIndianPincode('012345'), false)
  assert.equal(isIndianPincode('40001'), false)
  assert.equal(isPincodeServiceable('400001', ['40']), true)
  assert.equal(isPincodeServiceable('400001', ['11']), false)
  assert.equal(isPincodeServiceable('400001', []), true)
})

test('pincode lookup returns Indian Post district/state and respects carrier prefixes', async () => {
  const originalFetch = globalThis.fetch
  const originalPrefixes = process.env.DELIVERY_PINCODE_PREFIXES
  globalThis.fetch = async (url) => {
    assert.equal(url, 'https://api.postalpincode.in/pincode/400001')
    return new Response(JSON.stringify([{ Status: 'Success', PostOffice: [{ Name: 'Mumbai GPO', District: 'Mumbai', State: 'Maharashtra' }] }]), { status: 200 })
  }
  try {
    process.env.DELIVERY_PINCODE_PREFIXES = '40,41'
    assert.deepEqual(await lookupIndianPincode('400001'), {
      pincode: '400001', available: true, city: 'Mumbai', state: 'Maharashtra',
      postOffice: 'Mumbai GPO', message: 'Delivery is available to this pincode.',
    })
    process.env.DELIVERY_PINCODE_PREFIXES = '11'
    assert.equal((await lookupIndianPincode('400001')).available, false)
  } finally {
    globalThis.fetch = originalFetch
    if (originalPrefixes === undefined) delete process.env.DELIVERY_PINCODE_PREFIXES
    else process.env.DELIVERY_PINCODE_PREFIXES = originalPrefixes
  }
})