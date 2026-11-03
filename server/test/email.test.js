import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildCancellationEmail,
  buildDeliveryConfirmationEmail,
  buildOrderConfirmationEmail,
  buildOtpEmail,
  buildPasswordResetEmail,
  buildPaymentConfirmationEmail,
  buildRegistrationEmail,
  buildShippingUpdateEmail,
  formatOrderDate,
} from '../src/services/emailTemplates.js'

const order = {
  orderNumber: 'CF-ORDER-2001',
  total: 2500,
  paymentMethod: 'razorpay',
  paymentStatus: 'paid',
  paymentId: 'pay-123',
  status: 'shipped',
  carrier: 'ParcelCo',
  trackingNumber: 'TRK-456',
  trackingUrl: 'https://carrier.example/track/TRK-456',
  shippingAddress: { fullName: 'Taylor Customer' },
  items: [{ name: 'Relaxed Oxford Shirt', size: 'M', color: 'Navy', quantity: 1 }],
}

test('OTP, registration, and password reset emails share safe text and HTML templates', () => {
  const otp = buildOtpEmail({ code: '123456', purpose: 'reset-password' })
  const registration = buildRegistrationEmail({ name: '<Taylor>' })
  const reset = buildPasswordResetEmail({ name: 'Taylor Customer' })
  assert.equal(otp.subject, 'Your Common Form verification code')
  assert.match(otp.text, /123456/)
  assert.match(otp.text, /reset your password/)
  assert.match(registration.subject, /Welcome/)
  assert.match(registration.html, /&lt;Taylor&gt;/)
  assert.doesNotMatch(registration.html, /<Taylor>/)
  assert.match(reset.subject, /password was changed/)
})

test('order and payment lifecycle emails include order, item, total, and tracking details', () => {
  const confirmation = buildOrderConfirmationEmail(order)
  const codConfirmation = buildOrderConfirmationEmail(order, { cashOnDelivery: true })
  const payment = buildPaymentConfirmationEmail(order)
  const shipping = buildShippingUpdateEmail(order)
  const delivery = buildDeliveryConfirmationEmail(order)
  const cancellation = buildCancellationEmail(order)

  assert.match(confirmation.text, /CF-ORDER-2001/)
  assert.match(confirmation.text, /Relaxed Oxford Shirt \(size M, Navy\), quantity 1/)
  assert.match(confirmation.text, /₹2,500\.00/)
  assert.match(confirmation.text, /Payment method: Razorpay/)
  assert.match(codConfirmation.text, /Payment method: Cash on delivery \(COD\)/i)
  assert.match(codConfirmation.text, /Payment status: Paid/)
  assert.match(payment.text, /pay-123/)
  assert.match(shipping.text, /TRK-456/)
  assert.match(shipping.html, /https:\/\/carrier\.example\/track\/TRK-456/)
  assert.match(delivery.text, /has been delivered/)
  assert.match(cancellation.text, /was cancelled/)
})

test('customer-facing order dates use India Standard Time', () => {
  assert.equal(formatOrderDate('2026-01-01T18:31:00.000Z'), '2 January 2026')
})