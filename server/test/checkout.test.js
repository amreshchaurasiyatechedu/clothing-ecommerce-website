import assert from 'node:assert/strict'
import test from 'node:test'
import { createHmac } from 'node:crypto'
import { buildOrderItems, summarizeOrder, validateCheckoutRequest, validateDeliveryAddress, validateRazorpayPayment, verifyRazorpaySignature } from '../src/controllers/checkoutController.js'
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

test('order lines use current database prices, validate stock, and calculate INR totals', () => {
  const product = {
    productId: 'everyday-chino',
    name: 'Everyday Chino',
    images: ['chino.jpg'],
    sizes: ['S', 'M', 'L'],
    colors: ['Moss', 'Navy'],
    stock: 5,
    price: 5999,
    discountPrice: 4799,
  }
  const lines = buildOrderItems({ items: [{ productId: product.productId, size: 'M', color: 'Moss', quantity: 2 }] }, new Map([[product.productId, product]]))
  const withProducts = lines.map((line) => ({ ...line, _product: product }))
  assert.equal(lines[0].unitPrice, 4799)
  assert.equal(lines[0].image, 'chino.jpg')
  assert.deepEqual(summarizeOrder(withProducts), {
    originalSubtotal: 11998,
    subtotal: 9598,
    discount: 2400,
    deliveryCharge: 0,
    total: 9598,
  })
  assert.throws(() => buildOrderItems({ items: [{ productId: product.productId, size: 'XXL', color: 'Moss', quantity: 1 }] }, new Map([[product.productId, product]])), /available size/)
  assert.throws(() => buildOrderItems({ items: [{ productId: product.productId, size: 'M', color: 'Moss', quantity: 6 }] }, new Map([[product.productId, product]])), /Only 5/)
})

test('Razorpay payment signatures are verified against the server secret', () => {
  const orderId = 'order_gateway_123'
  const paymentId = 'pay_gateway_456'
  const secret = 'razorpay-test-secret'
  const signature = createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex')
  assert.equal(verifyRazorpaySignature(orderId, paymentId, signature, secret), true)
  assert.equal(verifyRazorpaySignature(orderId, paymentId, `${signature.slice(0, -2)}00`, secret), false)
  assert.equal(verifyRazorpaySignature(orderId, paymentId, signature, ''), false)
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

test('COD confirmation email includes the order, items, and amount due', () => {
  const email = buildCodOrderConfirmation({
    orderNumber: 'CF-ORDER-1001',
    shippingAddress: { fullName: 'Taylor Customer' },
    items: [{ name: 'Relaxed Oxford Shirt', size: 'M', color: 'Navy', quantity: 2 }],
    total: 15600,
  })
  assert.equal(email.subject, 'Order confirmed: CF-ORDER-1001')
  assert.match(email.text, /cash-on-delivery order is confirmed/)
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
  assert.match(body, /order CF-ORDER-1002 is confirmed/)
  assert.match(body, /Payment for order CF-ORDER-1002 is confirmed/)
  assert.match(body, /has shipped/)
  assert.match(body, /TRK-456/)
  assert.match(body, /out for delivery/)
  assert.match(body, /has been delivered/)
  assert.match(body, /has been cancelled/)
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