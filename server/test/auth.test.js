import assert from 'node:assert/strict'
import bcrypt from 'bcryptjs'
import test from 'node:test'
import { requestOtp } from '../src/controllers/authController.js'
import { deliverOtp, isLocalOtpConsoleEnabled, isOtpDeliveryConfigured } from '../src/services/otpDelivery.js'
import Order from '../src/models/Order.js'
import User, { hashPassword } from '../src/models/User.js'
import {
  hashOtp,
  normalizeIdentifier,
  safeHashEquals,
  validateLoginPassword,
  validatePassword,
  validateRegistrationDetails,
} from '../src/auth/authValidation.js'
import { requireAdmin } from '../src/middleware/authenticate.js'
import { hashRefreshToken, refreshCookieOptions } from '../src/services/tokenService.js'
import { errorHandler } from '../src/middleware/errorHandler.js'
import OtpChallenge from '../src/models/OtpChallenge.js'
import { verifyAndConsumeOtp } from '../src/services/otpService.js'

test('password hashing uses bcrypt and public user JSON omits the password', async () => {
  const password = 'a-long-test-password-42'
  const hashed = await hashPassword(password)
  assert.notEqual(hashed, password)
  assert.equal(await bcrypt.compare(password, hashed), true)
  assert.equal(User.schema.path('password').options.select, false)

  const user = new User({ name: 'Test Customer', email: 'test@example.com', password })
  assert.equal(user.toJSON().password, undefined)
  assert.equal(user.role, 'user')
  assert.deepEqual(User.schema.path('role').enumValues, ['user', 'admin'])

  const seededAdmin = new User({ name: 'Store Admin', email: 'admin@example.com', password, role: 'admin' })
  assert.equal(seededAdmin.role, 'admin')
})

test('normalizes email, requires E.164 phone, and enforces password length', () => {
  assert.equal(normalizeIdentifier('email', '  TEST@Example.com '), 'test@example.com')
  assert.equal(normalizeIdentifier('phone', '+14155550123'), '+14155550123')
  assert.throws(() => normalizeIdentifier('phone', '4155550123'), /E.164 format/)
  assert.throws(() => validatePassword('short'), /12 and 128 characters/)
  assert.equal(validatePassword('a-long-test-password-42'), 'a-long-test-password-42')
})

test('login accepts existing short passwords without truncation but enforces the maximum', () => {
  assert.equal(validateLoginPassword('legacy-pass'), 'legacy-pass')
  assert.equal(validateLoginPassword('x'.repeat(128)), 'x'.repeat(128))
  assert.throws(() => validateLoginPassword(''), /maximum 128 characters/)
  assert.throws(() => validateLoginPassword('x'.repeat(129)), /maximum 128 characters/)
  assert.throws(() => validatePassword('legacy-pass'), /12 and 128 characters/)
})

test('registration accepts only a valid email and strong password', async () => {
  const details = validateRegistrationDetails({
    email: '  TAYLOR@example.com ',
    password: 'a-long-test-password-42',
  })
  assert.deepEqual(details, {
    email: 'taylor@example.com',
    password: 'a-long-test-password-42',
  })

  assert.throws(() => validateRegistrationDetails({ email: 'not-an-email', password: 'a-long-test-password-42' }), /valid email/)
  assert.throws(() => validateRegistrationDetails({ email: 'taylor@example.com', password: '' }), /Password must be/)
  assert.throws(() => validateRegistrationDetails({ email: 'taylor@example.com', password: 'a-long-test-password-42', name: 'Taylor' }), /only email and password/)
  assert.throws(() => validateRegistrationDetails({ email: 'taylor@example.com', password: 'a-long-test-password-42', role: 'admin' }), /only email and password/)

  const customer = new User(details)
  await customer.validate()
  assert.equal(customer.name, undefined)
  assert.equal(customer.phone, undefined)
  assert.equal(customer.phoneVerified, false)
  assert.equal(customer.emailVerified, false)
  assert.equal(customer.role, 'user')
})

test('phone verification challenges use a separate protected-purpose OTP', () => {
  assert.ok(OtpChallenge.schema.path('purpose').enumValues.includes('verify-phone'))
})

test('OTP hashes are context-bound and refresh tokens are stored as digests', () => {
  const originalPepper = process.env.OTP_PEPPER
  process.env.OTP_PEPPER = 'test-only-otp-pepper-with-enough-length'
  try {
    const hash = hashOtp('123456', 'test@example.com', 'reset-password')
    assert.equal(safeHashEquals(hash, hashOtp('123456', 'test@example.com', 'reset-password')), true)
    assert.equal(safeHashEquals(hash, hashOtp('123456', 'test@example.com', 'login')), false)
    assert.equal(hashRefreshToken('refresh-token'), hashRefreshToken('refresh-token'))
    assert.notEqual(hashRefreshToken('refresh-token'), 'refresh-token')
  } finally {
    if (originalPepper === undefined) delete process.env.OTP_PEPPER
    else process.env.OTP_PEPPER = originalPepper
  }
})

test('concurrent invalid OTP checks cannot exceed the five-attempt limit', async () => {
  const originalPepper = process.env.OTP_PEPPER
  const originalFindOne = OtpChallenge.findOne
  const originalFindOneAndUpdate = OtpChallenge.findOneAndUpdate
  const originalDeleteOne = OtpChallenge.deleteOne
  const identifier = 'otp-limit@example.com'
  const purpose = 'reset-password'
  let attempts = 0
  let exhaustedChallengesDeleted = 0
  process.env.OTP_PEPPER = 'test-only-otp-pepper-with-enough-length'
  OtpChallenge.findOne = () => ({
    select() { return this },
    sort() {
      return Promise.resolve({
        _id: 'challenge-id',
        attempts,
        codeHash: hashOtp('123456', identifier, purpose),
      })
    },
  })
  OtpChallenge.findOneAndUpdate = async (filter, update) => {
    assert.deepEqual(filter.attempts, { $lt: 5 })
    if (attempts >= 5) return null
    attempts += update.$inc.attempts
    return { _id: 'challenge-id', attempts }
  }
  OtpChallenge.deleteOne = async (filter) => {
    if (filter.attempts?.$gte === 5) exhaustedChallengesDeleted += 1
  }

  try {
    const results = await Promise.all(Array.from({ length: 20 }, () =>
      verifyAndConsumeOtp({ channel: 'email', identifier, purpose, code: '000000' }).catch((error) => error),
    ))
    assert.equal(results.every((result) => result.statusCode === 401), true)
    assert.equal(attempts, 5)
    assert.equal(exhaustedChallengesDeleted, 1)
  } finally {
    OtpChallenge.findOne = originalFindOne
    OtpChallenge.findOneAndUpdate = originalFindOneAndUpdate
    OtpChallenge.deleteOne = originalDeleteOne
    if (originalPepper === undefined) delete process.env.OTP_PEPPER
    else process.env.OTP_PEPPER = originalPepper
  }
})

test('admin authorization accepts admin role only', () => {
  const response = {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this },
    json(body) { this.body = body; return this },
  }
  let passed = false
  requireAdmin({ user: { role: 'user' } }, response, () => { passed = true })
  assert.equal(response.statusCode, 403)
  assert.equal(passed, false)

  requireAdmin({ user: { role: 'admin' } }, response, () => { passed = true })
  assert.equal(passed, true)
})

test('users can persist multiple complete saved addresses', async () => {
  const address = {
    fullName: 'Taylor Customer',
    phone: '+14155550123',
    houseBuilding: '12A',
    street: 'Market Street',
    city: 'San Francisco',
    state: 'CA',
    pincode: '94103',
    country: 'US',
  }
  const user = new User({
    name: 'Taylor Customer',
    email: 'taylor@example.com',
    password: 'a-long-test-password-42',
    addresses: [{ ...address, label: 'Home', isDefault: true }, { ...address, label: 'Work', houseBuilding: '40' }],
  })
  await user.validate()
  assert.equal(user.addresses.length, 2)
  assert.deepEqual(Object.keys(address).filter((field) => !User.schema.path(`addresses.${field}`)), [])
  assert.equal(user.addresses[0].isDefault, true)
})

test('orders store user-owned items, delivery details, status, and timestamps', async () => {
  const order = new Order({
    orderNumber: 'CF-ORDER-1001',
    user: new User()._id,
    items: [{ productId: 'relaxed-oxford', name: 'Relaxed Oxford Shirt', quantity: 2, unitPrice: 78 }],
    shippingAddress: {
      fullName: 'Taylor Customer', phone: '+14155550123', houseBuilding: '12A', street: 'Market Street',
      city: 'San Francisco', state: 'CA', pincode: '94103', country: 'US',
    },
    subtotal: 156,
    shipping: 0,
    total: 156,
    paymentMethod: 'cod',
  })
  await order.validate()
  assert.equal(order.status, 'pending_payment')
  assert.equal(order.paymentStatus, 'pending')
  order.status = 'confirmed'
  await order.validate()
  assert.equal(order.status, 'confirmed')
  assert.equal(order.orderId, order.orderNumber)
  assert.equal(order.orderStatus, 'confirmed')
  assert.equal(order.products.length, 1)
  assert.equal(order.shippingCharge, 0)
  assert.equal(order.totalAmount, 156)
  assert.ok(Order.schema.options.timestamps)
})

test('user wishlist persists product IDs in MongoDB user records', async () => {
  const user = new User({
    name: 'Wishlist Customer',
    email: 'wishlist@example.com',
    password: 'a-long-test-password-42',
    wishlist: ['relaxed-oxford', 'field-jacket'],
  })
  await user.validate()
  assert.deepEqual(user.wishlist, ['relaxed-oxford', 'field-jacket'])
  assert.equal(User.schema.path('wishlist').instance, 'Array')
})

test('OTP requests report missing delivery configuration instead of claiming codes were sent', async () => {
  const envNames = ['SENDGRID_API_KEY', 'SENDGRID_FROM_EMAIL', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM_NUMBER']
  const previous = Object.fromEntries(envNames.map((name) => [name, process.env[name]]))
  envNames.forEach((name) => { delete process.env[name] })
  try {
    assert.equal(isOtpDeliveryConfigured('email'), false)
    assert.equal(isOtpDeliveryConfigured('phone'), false)
    const error = await new Promise((resolve) => requestOtp({
      body: { channel: 'email', identifier: 'customer@example.com', purpose: 'login' },
    }, {}, resolve))
    assert.equal(error.statusCode, 503)
    assert.match(error.message, /Email verification is unavailable/)
  } finally {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  }
})

test('OTP console delivery is available only in explicit development mode', async () => {
  const previousNodeEnv = process.env.NODE_ENV
  const previousMode = process.env.OTP_DELIVERY_MODE
  const originalInfo = console.info
  let output = ''
  try {
    process.env.NODE_ENV = 'development'
    process.env.OTP_DELIVERY_MODE = 'console'
    console.info = (message) => { output = message }
    assert.equal(isLocalOtpConsoleEnabled(), true)
    assert.equal(isOtpDeliveryConfigured('email'), true)
    await deliverOtp({ channel: 'email', identifier: 'customer@example.com', code: '381204', purpose: 'reset-password' })
    assert.match(output, /\[DEV OTP\].*381204/)
    process.env.NODE_ENV = 'production'
    assert.equal(isLocalOtpConsoleEnabled(), false)
    assert.equal(isOtpDeliveryConfigured('email'), false)
  } finally {
    console.info = originalInfo
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = previousNodeEnv
    if (previousMode === undefined) delete process.env.OTP_DELIVERY_MODE
    else process.env.OTP_DELIVERY_MODE = previousMode
  }
})

test('refresh cookies are HttpOnly, scoped to auth routes, and Secure for SameSite=None', () => {
  const previousNodeEnv = process.env.NODE_ENV
  const previousSameSite = process.env.REFRESH_COOKIE_SAME_SITE
  try {
    process.env.NODE_ENV = 'development'
    delete process.env.REFRESH_COOKIE_SAME_SITE
    assert.deepEqual(refreshCookieOptions(), {
      httpOnly: true, secure: false, sameSite: 'lax', path: '/api/v1/auth', maxAge: 604800000,
    })

    process.env.NODE_ENV = 'production'
    assert.deepEqual(refreshCookieOptions(), {
      httpOnly: true, secure: true, sameSite: 'none', path: '/api/v1/auth', maxAge: 604800000,
    })

    process.env.REFRESH_COOKIE_SAME_SITE = 'invalid'
    assert.throws(() => refreshCookieOptions(), /must be strict, lax, or none/)
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = previousNodeEnv
    if (previousSameSite === undefined) delete process.env.REFRESH_COOKIE_SAME_SITE
    else process.env.REFRESH_COOKIE_SAME_SITE = previousSameSite
  }
})

test('duplicate customer email or phone errors return account-specific messages', () => {
  const response = {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this },
    json(body) { this.body = body; return this },
  }

  errorHandler({ code: 11000, keyPattern: { email: 1 } }, {}, response, () => {})
  assert.equal(response.statusCode, 409)
  assert.match(response.body.error, /account already exists/)

  errorHandler({ code: 11000, keyPattern: { productId: 1 } }, {}, response, () => {})
  assert.equal(response.statusCode, 409)
  assert.match(response.body.error, /productId already exists/)
})