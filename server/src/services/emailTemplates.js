const formatPrice = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

export function formatOrderDate(value) {
  if (!value) return 'Not available'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Not available'
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'long',
    timeZone: 'Asia/Kolkata',
  }).format(date)
}

function formatPaymentMethod(value) {
  const methods = {
    cod: 'Cash on delivery (COD)',
    razorpay: 'Razorpay',
    upi: 'UPI',
    google_pay: 'Google Pay',
  }
  return methods[value] || value
}

function formatPaymentStatus(value) {
  return value ? value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) : 'Not available'
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character])
}

function createEmailTemplate({ subject, title, recipientName, paragraphs = [], details = [], footer }) {
  const greeting = `Hello ${recipientName || 'there'},`
  const text = [
    greeting,
    '',
    title,
    ...paragraphs,
    ...(details.length ? ['', ...details.map(([label, value]) => `${label}: ${value}`)] : []),
    '',
    footer,
  ].join('\n')
  const detailRows = details.map(([label, value]) => `<tr><td style="padding:8px 12px;border-bottom:1px solid #e8e9e4;color:#687168;font-size:14px">${escapeHtml(label)}</td><td style="padding:8px 12px;border-bottom:1px solid #e8e9e4;color:#26352d;font-size:14px;white-space:pre-line">${escapeHtml(value)}</td></tr>`).join('')
  const paragraphsHtml = paragraphs.map((paragraph) => `<p style="margin:0 0 14px;color:#4f5c53;font-size:14px;line-height:1.6;white-space:pre-line">${escapeHtml(paragraph)}</p>`).join('')
  return {
    subject,
    text,
    html: `<!doctype html><html><body style="margin:0;padding:24px;background:#f5f1e8;font-family:Arial,sans-serif;color:#171717"><table role="presentation" style="width:100%;max-width:600px;margin:0 auto;border-collapse:collapse;background:#fff"><tr><td style="padding:28px 32px;background:#171717;color:#fff;font-size:12px;font-weight:bold;letter-spacing:1px">YAARI FITS</td></tr><tr><td style="padding:30px 32px"><h1 style="margin:0 0 18px;color:#171717;font-size:22px">${escapeHtml(title)}</h1><p style="margin:0 0 18px;color:#171717;font-size:14px">${escapeHtml(greeting)}</p>${paragraphsHtml}${details.length ? `<table role="presentation" style="width:100%;margin:18px 0;border-collapse:collapse">${detailRows}</table>` : ''}<p style="margin:20px 0 0;color:#85817b;font-size:12px;line-height:1.6">${escapeHtml(footer)}</p></td></tr></table></body></html>`,
  }
}

export function buildOtpEmail({ code, purpose }) {
  const action = purpose === 'register' ? 'finish creating your account' : purpose === 'login' ? 'sign in' : 'reset your password'
  return createEmailTemplate({
    subject: 'Your Common Form verification code',
    title: 'Your verification code',
    paragraphs: [`Use this code to ${action}. It expires in 10 minutes.`],
    details: [['Verification code', code]],
    footer: 'If you did not request this code, you can ignore this email.',
  })
}

export function buildRegistrationEmail(user) {
  return createEmailTemplate({
    subject: 'Welcome to Common Form',
    title: 'Your account is ready',
    recipientName: user.name,
    paragraphs: ['Thanks for joining Common Form. Your account is ready to use.'],
    footer: 'If you did not create this account, please contact customer support.',
  })
}

export function buildOrderConfirmationEmail(order, { cashOnDelivery = false } = {}) {
  const items = (order.items ?? []).map((item) => `- ${item.name} (size ${item.size}, ${item.color}), quantity ${item.quantity}`).join('\n')
  const address = order.shippingAddress
    ? [order.shippingAddress.houseBuilding, order.shippingAddress.street, order.shippingAddress.city, order.shippingAddress.state, order.shippingAddress.pincode, order.shippingAddress.country].filter(Boolean).join(', ')
    : 'Not available'
  const quantity = (order.items ?? []).reduce((total, item) => total + item.quantity, 0)
  return createEmailTemplate({
    subject: 'Your YAARI FITS Order Has Been Confirmed!',
    title: 'Your order is confirmed',
    recipientName: order.shippingAddress?.fullName,
    paragraphs: [
      'Congratulations! Your order has been successfully placed.',
      'Thank you for shopping with YAARI FITS.',
      `Products:\n${items}`,
      'Your order is now being processed. We will notify you when it ships and is out for delivery.',
    ],
    details: [
      ['Order ID', order.orderNumber],
      ['Order date', formatOrderDate(order.createdAt)],
      ['Customer name', order.shippingAddress?.fullName || 'Customer'],
      ['Quantity', String(quantity)],
      ['Total amount', formatPrice.format(order.total)],
      ['Payment method', formatPaymentMethod(cashOnDelivery ? 'cod' : order.paymentMethod)],
      ['Payment status', formatPaymentStatus(order.paymentStatus)],
      ['Delivery address', address],
      ['Estimated delivery', `${formatOrderDate(order.estimatedDeliveryAt)} (estimate, not guaranteed)`],
    ],
    footer: 'Thank you for choosing YAARI FITS!\nHappy Shopping!\nTeam YAARI FITS',
  })
}

export function buildOrderEventEmail(event, order) {
  if (event === 'order_confirmation') return buildOrderConfirmationEmail(order, { cashOnDelivery: order.paymentMethod === 'cod' })
  if (event === 'payment_confirmation') return buildPaymentConfirmationEmail(order)
  if (event === 'order_processing') {
    return createEmailTemplate({
      subject: `Your YAARI FITS order ${order.orderNumber} is being prepared`,
      title: 'Your order is being processed',
      recipientName: order.customerName || order.shippingAddress?.fullName,
      paragraphs: ['We are preparing your pieces for dispatch.'],
      details: [['Order ID', order.orderNumber], ['Estimated delivery', `${formatOrderDate(order.estimatedDeliveryAt)} (estimate)`]],
      footer: 'Thank you for shopping with YAARI FITS!',
    })
  }
  if (event === 'order_shipped' || event === 'out_for_delivery') return buildShippingUpdateEmail(order)
  if (event === 'order_delivered') return buildDeliveryConfirmationEmail(order)
  if (event === 'order_cancelled') return buildCancellationEmail(order)
  if (event === 'refund_initiated') {
    return createEmailTemplate({
      subject: `Refund initiated for YAARI FITS order ${order.orderNumber}`,
      title: 'Your refund has been initiated',
      recipientName: order.customerName || order.shippingAddress?.fullName,
      paragraphs: ['A refund has been initiated for your order. The time it takes to appear depends on your payment provider.'],
      details: [['Order ID', order.orderNumber], ['Refund amount', formatPrice.format(order.total)], ['Payment status', order.paymentStatus]],
      footer: 'Thank you for your patience. Team YAARI FITS',
    })
  }
  return null
}

export function buildPaymentConfirmationEmail(order) {
  return createEmailTemplate({
    subject: `Payment received: ${order.orderNumber}`,
    title: 'Payment confirmed',
    recipientName: order.shippingAddress?.fullName,
    paragraphs: ['We have received payment for your order.'],
    details: [
      ['Order number', order.orderNumber],
      ['Payment method', formatPaymentMethod(order.paymentMethod)],
      ['Payment reference', order.paymentId || 'Confirmed'],
      ['Amount', formatPrice.format(order.total)],
      ['Estimated delivery', `${formatOrderDate(order.estimatedDeliveryAt)} (estimate, not guaranteed)`],
    ],
    footer: 'Your order is now being prepared.',
  })
}

export function buildShippingUpdateEmail(order) {
  return createEmailTemplate({
    subject: `Shipping update: ${order.orderNumber}`,
    title: order.status === 'out_for_delivery' ? 'Your order is out for delivery' : 'Your order has shipped',
    recipientName: order.shippingAddress?.fullName,
    paragraphs: ['Your order is on its way.'],
    details: [
      ['Order number', order.orderNumber],
      ['Carrier', order.carrier || 'Carrier details will be updated soon'],
      ['Tracking number', order.trackingNumber || 'Tracking details will be updated soon'],
      ...(order.trackingUrl ? [['Track your order', order.trackingUrl]] : []),
      ['Estimated delivery', `${formatOrderDate(order.estimatedDeliveryAt)} (estimate, not guaranteed)`],
    ],
    footer: 'Thank you for shopping with YAARI FITS.',
  })
}

export function buildDeliveryConfirmationEmail(order) {
  return createEmailTemplate({
    subject: `Delivered: ${order.orderNumber}`,
    title: 'Your order has been delivered',
    recipientName: order.shippingAddress?.fullName,
    paragraphs: ['We hope everything is just right.'],
    details: [['Order number', order.orderNumber], ['Total', formatPrice.format(order.total)]],
    footer: 'Thank you for shopping with YAARI FITS.',
  })
}

export function buildCancellationEmail(order) {
  return createEmailTemplate({
    subject: `Order cancelled: ${order.orderNumber}`,
    title: 'Your order was cancelled',
    recipientName: order.shippingAddress?.fullName,
    paragraphs: ['The order has been cancelled. If a payment was captured, any applicable refund will be handled separately.'],
    details: [['Order number', order.orderNumber], ['Payment status', order.paymentStatus], ['Order total', formatPrice.format(order.total)]],
    footer: 'Contact customer support if you have questions about this cancellation. Team YAARI FITS',
  })
}

export function buildPasswordResetEmail(user) {
  return createEmailTemplate({
    subject: 'Your Common Form password was changed',
    title: 'Password updated',
    recipientName: user.name,
    paragraphs: ['The password for your Common Form account was successfully changed.'],
    footer: 'If you did not make this change, contact customer support immediately.',
  })
}

export function buildGenericOrderUpdateEmail(order, changes = {}) {
  const updates = []
  if (changes.orderStatus) updates.push(`Order status: ${order.status.replaceAll('_', ' ')}.`)
  if (changes.paymentStatus) updates.push(`Payment status: ${order.paymentStatus}.`)
  if (changes.shipment) updates.push('Shipment details were updated.')
  const details = [['Order number', order.orderNumber], ['Order total', formatPrice.format(order.total)]]
  if (['shipped', 'out_for_delivery'].includes(order.status)) {
    if (order.carrier) details.push(['Carrier', order.carrier])
    if (order.trackingNumber) details.push(['Tracking number', order.trackingNumber])
    if (order.trackingUrl) details.push(['Tracking link', order.trackingUrl])
  }
  return createEmailTemplate({
    subject: `Order update: ${order.orderNumber}`,
    title: 'There is an update to your order',
    recipientName: order.shippingAddress?.fullName,
    paragraphs: updates,
    details,
    footer: 'Thank you for shopping with YAARI FITS.',
  })
}