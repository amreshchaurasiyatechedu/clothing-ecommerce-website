import assert from 'node:assert/strict'
import test from 'node:test'
import { buildOrderRetentionFilter, getOrderRetentionDays } from '../src/services/orderRetention.js'

test('order retention defaults to 15 days and supports disabling cleanup', () => {
  assert.equal(getOrderRetentionDays(undefined), 15)
  assert.equal(getOrderRetentionDays('30'), 30)
  assert.equal(getOrderRetentionDays('0'), 0)
  assert.throws(() => getOrderRetentionDays('1.5'), /whole number/)
  assert.throws(() => getOrderRetentionDays('-1'), /whole number/)
})

test('retention filter uses deliveredAt and the configured cutoff', () => {
  const now = new Date('2026-10-01T00:00:00.000Z')
  assert.deepEqual(buildOrderRetentionFilter({ now, retentionDays: 15 }), {
    deliveredAt: { $lte: new Date('2026-09-16T00:00:00.000Z') },
  })
  assert.equal(buildOrderRetentionFilter({ now, retentionDays: 0 }), null)
})