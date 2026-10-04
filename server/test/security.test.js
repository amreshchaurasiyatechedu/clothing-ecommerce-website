import assert from 'node:assert/strict'
import test from 'node:test'
import { sanitizeMongoInput, sanitizeMongoValue } from '../src/middleware/sanitizeMongoInput.js'
import { isTrustedOrigin, requireTrustedOrigin } from '../src/middleware/requireTrustedOrigin.js'

test('Mongo sanitization removes operator, dotted, and prototype keys recursively', () => {
  const input = {
    name: 'Taylor',
    '$where': 'return true',
    profile: { '$set': { role: 'admin' }, 'name.first': 'Taylor', city: 'Mumbai' },
    items: [{ '$gt': 0 }, { quantity: 2 }],
    constructor: { prototype: { polluted: true } },
  }
  assert.deepEqual(sanitizeMongoValue(input), {
    name: 'Taylor',
    profile: { city: 'Mumbai' },
    items: [{}, { quantity: 2 }],
  })
})

test('Mongo middleware replaces Express query data with its sanitized copy', () => {
  const request = { body: { '$inc': { stock: 1 } }, params: { 'order.id': 'bad' } }
  Object.defineProperty(request, 'query', {
    configurable: true,
    get: () => ({ filter: { '$ne': null }, 'sort.field': 'name' }),
  })
  let continued = false
  sanitizeMongoInput(request, {}, () => { continued = true })
  assert.equal(continued, true)
  assert.deepEqual(request.body, {})
  assert.deepEqual(request.params, {})
  assert.deepEqual(request.query, { filter: {}, })
})

test('cookie-authenticated requests require an explicitly allowlisted origin', () => {
  const originalOrigins = process.env.CLIENT_ORIGINS
  process.env.CLIENT_ORIGINS = 'https://shop.example, https://admin.example'
  try {
    assert.equal(isTrustedOrigin('https://shop.example'), true)
    assert.equal(isTrustedOrigin('https://evil.example'), false)
    assert.equal(isTrustedOrigin(undefined), false)

    const response = {
      statusCode: 200,
      body: null,
      status(code) { this.statusCode = code; return this },
      json(body) { this.body = body; return this },
    }
    let passed = false
    requireTrustedOrigin({ get: () => undefined }, response, () => { passed = true })
    assert.equal(response.statusCode, 403)
    assert.equal(passed, false)

    requireTrustedOrigin({ get: () => 'https://admin.example' }, response, () => { passed = true })
    assert.equal(passed, true)
  } finally {
    if (originalOrigins === undefined) delete process.env.CLIENT_ORIGINS
    else process.env.CLIENT_ORIGINS = originalOrigins
  }
})