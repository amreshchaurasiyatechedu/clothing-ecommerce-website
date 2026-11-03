import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import app from '../src/app.js'

test('health route responds and protected product/admin routes require authentication', async () => {
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  const baseUrl = `http://127.0.0.1:${address.port}`

  try {
    const health = await fetch(`${baseUrl}/api/v1/health`)
    assert.equal(health.status, 200)
    assert.deepEqual(await health.json(), { status: 'ok' })

    const invalidDeliveryPincode = await fetch(`${baseUrl}/api/v1/delivery/pincode/01234`)
    assert.equal(invalidDeliveryPincode.status, 400)
    assert.deepEqual(await invalidDeliveryPincode.json(), { error: 'Enter a valid 6-digit Indian pincode.' })

    const untrustedRefresh = await fetch(`${baseUrl}/api/v1/auth/refresh`, { method: 'POST' })
    assert.equal(untrustedRefresh.status, 403)
    assert.deepEqual(await untrustedRefresh.json(), { error: 'A trusted origin is required for this session request.' })

    const trustedRefresh = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { origin: 'http://localhost:5173' },
    })
    assert.equal(trustedRefresh.status, 401)
    assert.deepEqual(await trustedRefresh.json(), { error: 'Refresh session is not valid.' })
    assert.equal(trustedRefresh.headers.get('set-cookie'), null)

    const rejectedOrigin = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { origin: 'https://untrusted.example' },
    })
    assert.equal(rejectedOrigin.status, 403)
    assert.deepEqual(await rejectedOrigin.json(), { error: 'Origin is not allowed by CORS.' })

    const write = await fetch(`${baseUrl}/api/v1/products`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Test shirt' }),
    })
    assert.equal(write.status, 401)
    assert.deepEqual(await write.json(), { error: 'Authentication is required.' })

    const admin = await fetch(`${baseUrl}/api/v1/admin/me`)
    assert.equal(admin.status, 401)
    assert.deepEqual(await admin.json(), { error: 'Authentication is required.' })

    const overview = await fetch(`${baseUrl}/api/v1/admin/overview`)
    assert.equal(overview.status, 401)
    assert.deepEqual(await overview.json(), { error: 'Authentication is required.' })

    const adminProducts = await fetch(`${baseUrl}/api/v1/admin/products`)
    assert.equal(adminProducts.status, 401)
    assert.deepEqual(await adminProducts.json(), { error: 'Authentication is required.' })

    const productImages = await fetch(`${baseUrl}/api/v1/admin/products/images`, { method: 'POST' })
    assert.equal(productImages.status, 401)
    assert.deepEqual(await productImages.json(), { error: 'Authentication is required.' })

    const submitReview = await fetch(`${baseUrl}/api/v1/products/test-product/reviews`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ rating: 5, comment: 'Great fit.' }),
    })
    assert.equal(submitReview.status, 401)
    assert.deepEqual(await submitReview.json(), { error: 'Authentication is required.' })

    const reviewEligibility = await fetch(`${baseUrl}/api/v1/users/me/reviews/test-product`)
    assert.equal(reviewEligibility.status, 401)
    assert.deepEqual(await reviewEligibility.json(), { error: 'Authentication is required.' })

    const updateOrderStatus = await fetch(`${baseUrl}/api/v1/admin/orders/CF-ORDER/status`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ orderStatus: 'packed' }),
    })
    assert.equal(updateOrderStatus.status, 401)
    assert.deepEqual(await updateOrderStatus.json(), { error: 'Authentication is required.' })

    const dashboard = await fetch(`${baseUrl}/api/v1/users/me/dashboard`)
    assert.equal(dashboard.status, 401)
    assert.deepEqual(await dashboard.json(), { error: 'Authentication is required.' })

    const requestPhoneVerification = await fetch(`${baseUrl}/api/v1/users/me/phone/request`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phone: '+14155550123' }),
    })
    assert.equal(requestPhoneVerification.status, 401)
    assert.deepEqual(await requestPhoneVerification.json(), { error: 'Authentication is required.' })

    const verifyProfilePhone = await fetch(`${baseUrl}/api/v1/users/me/phone/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phone: '+14155550123', code: '000000' }),
    })
    assert.equal(verifyProfilePhone.status, 401)
    assert.deepEqual(await verifyProfilePhone.json(), { error: 'Authentication is required.' })

    const cart = await fetch(`${baseUrl}/api/v1/cart`)
    assert.equal(cart.status, 401)
    assert.deepEqual(await cart.json(), { error: 'Authentication is required.' })

    const mergeGuestCart = await fetch(`${baseUrl}/api/v1/cart/merge-guest`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ migrationId: '00000000-0000-4000-8000-000000000000', items: [] }),
    })
    assert.equal(mergeGuestCart.status, 401)
    assert.deepEqual(await mergeGuestCart.json(), { error: 'Authentication is required.' })

    const wishlist = await fetch(`${baseUrl}/api/v1/users/me/wishlist`)
    assert.equal(wishlist.status, 401)
    assert.deepEqual(await wishlist.json(), { error: 'Authentication is required.' })

    const addWishlistItem = await fetch(`${baseUrl}/api/v1/users/me/wishlist/relaxed-oxford`, { method: 'PUT' })
    assert.equal(addWishlistItem.status, 401)
    assert.deepEqual(await addWishlistItem.json(), { error: 'Authentication is required.' })

    const checkout = await fetch(`${baseUrl}/api/v1/checkout/orders`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ paymentMethod: 'cod' }),
    })
    assert.equal(checkout.status, 401)
    assert.deepEqual(await checkout.json(), { error: 'Authentication is required.' })

    const verifyPayment = await fetch(`${baseUrl}/api/v1/checkout/orders/CF-ORDER/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ razorpay_order_id: 'order', razorpay_payment_id: 'payment', razorpay_signature: 'signature' }),
    })
    assert.equal(verifyPayment.status, 401)
    assert.deepEqual(await verifyPayment.json(), { error: 'Authentication is required.' })
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  }
})

test('preflight permits only the configured local storefront origins with credentials', async () => {
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  const baseUrl = `http://127.0.0.1:${address.port}`

  try {
    for (const origin of ['http://localhost:5173', 'http://127.0.0.1:5173']) {
      const preflight = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
        method: 'OPTIONS',
        headers: {
          origin,
          'access-control-request-method': 'POST',
          'access-control-request-headers': 'content-type',
        },
      })
      assert.equal(preflight.status, 204)
      assert.equal(preflight.headers.get('access-control-allow-origin'), origin)
      assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true')
    }

    const rejected = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'OPTIONS',
      headers: {
        origin: 'https://untrusted.example',
        'access-control-request-method': 'POST',
      },
    })
    assert.equal(rejected.status, 403)
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  }
})