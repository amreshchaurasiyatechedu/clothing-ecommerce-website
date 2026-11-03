import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveApiBaseUrl } from '../src/lib/apiBaseUrl.js'

test('local API hostname follows the storefront hostname to keep refresh cookies same-site', () => {
  assert.equal(
    resolveApiBaseUrl('http://localhost:5000/api/v1', 'http://127.0.0.1:5173'),
    'http://127.0.0.1:5000/api/v1',
  )
  assert.equal(
    resolveApiBaseUrl('http://127.0.0.1:5000/api/v1', 'http://localhost:5173'),
    'http://localhost:5000/api/v1',
  )
})

test('configured remote API hosts and paths are preserved', () => {
  assert.equal(
    resolveApiBaseUrl('https://api.example.test/store/v2/', 'https://store.example.test'),
    'https://api.example.test/store/v2',
  )
})

test('unset local API configuration defaults to the current loopback host', () => {
  assert.equal(
    resolveApiBaseUrl('', 'http://127.0.0.1:5173'),
    'http://127.0.0.1:5000/api/v1',
  )
})
