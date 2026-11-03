import assert from 'node:assert/strict'
import { once } from 'node:events'
import express from 'express'
import test from 'node:test'
import app from '../src/app.js'
import { createAuthLimiter } from '../src/routes/authRoutes.js'

async function withServer(handler, application = app) {
  const server = application.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    await handler(`http://127.0.0.1:${server.address().port}`)
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  }
}

test('login throttling is separate from registration, OTP, and password recovery limits', async () => {
  await withServer(async (baseUrl) => {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      })
      assert.equal(response.status, 400)
    }

    const lockedLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    })
    assert.equal(lockedLogin.status, 429)
    assert.match(lockedLogin.headers.get('retry-after'), /^\d+$/)
    const lockout = await lockedLogin.json()
    assert.match(lockout.error, /Too many login attempts/)
    assert.ok(lockout.retryAfterSeconds > 0)

    const registration = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    })
    assert.equal(registration.status, 400)
    assert.doesNotMatch((await registration.json()).error, /Too many/)

    const otp = await fetch(`${baseUrl}/api/v1/auth/otp/request`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    })
    assert.equal(otp.status, 400)
    assert.doesNotMatch((await otp.json()).error, /Too many/)

    const registrationOtp = await fetch(`${baseUrl}/api/v1/auth/otp/request`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ channel: 'email', identifier: 'customer@example.com', purpose: 'register' }),
    })
    assert.equal(registrationOtp.status, 400)
    assert.match((await registrationOtp.json()).error, /purpose must be login or reset-password/)

    const recovery = await fetch(`${baseUrl}/api/v1/auth/forgot-password`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    })
    assert.equal(recovery.status, 400)
    assert.doesNotMatch((await recovery.json()).error, /Too many/)

    const adminLogin = await fetch(`${baseUrl}/api/v1/auth/admin/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    })
    assert.equal(adminLogin.status, 400)
    assert.doesNotMatch((await adminLogin.json()).error, /Too many/)
  })
})

test('auth limiter lockouts expire and return Retry-After', async () => {
  const application = express()
  application.get('/limited', createAuthLimiter({ limit: 1, windowMs: 100, message: 'Too many test requests.' }), (_request, response) => response.sendStatus(204))

  await withServer(async (baseUrl) => {
    assert.equal((await fetch(`${baseUrl}/limited`)).status, 204)
    const limited = await fetch(`${baseUrl}/limited`)
    assert.equal(limited.status, 429)
    assert.match(limited.headers.get('retry-after'), /^\d+$/)
    await new Promise((resolve) => setTimeout(resolve, 150))
    assert.equal((await fetch(`${baseUrl}/limited`)).status, 204)
  }, application)
})

test('successful requests do not consume failed-attempt rate-limit capacity', async () => {
  const application = express()
  let successful = false
  application.get('/login', createAuthLimiter({
    limit: 2,
    windowMs: 10_000,
    message: 'Too many login attempts.',
    skipSuccessfulRequests: true,
  }), (_request, response) => response.sendStatus(successful ? 200 : 401))

  await withServer(async (baseUrl) => {
    assert.equal((await fetch(`${baseUrl}/login`)).status, 401)
    successful = true
    assert.equal((await fetch(`${baseUrl}/login`)).status, 200)
    successful = false
    assert.equal((await fetch(`${baseUrl}/login`)).status, 401)
    assert.equal((await fetch(`${baseUrl}/login`)).status, 429)
  }, application)
})
