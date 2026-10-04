import assert from 'node:assert/strict'
import test from 'node:test'
import { validateBrandPayload } from '../src/controllers/brandController.js'
import { validateAdminReviewUpdate, validateAdminSettings, validateCouponPayload } from '../src/controllers/adminController.js'

test('admin coupon payloads normalize codes and validate discount constraints', () => {
  assert.deepEqual(validateCouponPayload({ code: ' summer-10 ', discountType: 'percentage', discountValue: 10 }), {
    code: 'SUMMER-10', discountType: 'percentage', discountValue: 10,
  })
  assert.throws(() => validateCouponPayload({ code: 'SAVE', discountType: 'percentage', discountValue: 101 }), /cannot exceed 100/)
  assert.throws(() => validateCouponPayload({ code: 'SAVE', discountType: 'fixed', discountValue: 50, isAdmin: true }), /Unsupported coupon fields/)
})

test('admin settings accept only bounded numeric preferences', () => {
  assert.deepEqual(validateAdminSettings({ lowStockThreshold: 8, expectedDeliveryDays: 4 }), {
    lowStockThreshold: 8, expectedDeliveryDays: 4,
  })
  assert.throws(() => validateAdminSettings({ lowStockThreshold: -1 }), /whole number/)
  assert.throws(() => validateAdminSettings({ secretKey: 'not-allowed' }), /Unsupported settings fields/)
})

test('admin review moderation accepts only a boolean approval update', () => {
  assert.deepEqual(validateAdminReviewUpdate({ isApproved: true }), { isApproved: true })
  assert.throws(() => validateAdminReviewUpdate({ isApproved: 'true' }), /must be a boolean/)
  assert.throws(() => validateAdminReviewUpdate({ userId: 'forged' }), /Unsupported review fields/)
})

test('admin settings validate campaign links, schedules, and active state', () => {
  const [campaign] = validateAdminSettings({ campaigns: [{
    slug: 'diwali', title: 'Diwali', href: '/shop?occasion=Diwali', active: true,
    startsAt: '2026-10-01T00:00:00.000Z', endsAt: '2026-11-01T00:00:00.000Z', position: 0,
  }] }).campaigns
  assert.equal(campaign.active, true)
  assert.ok(campaign.startsAt instanceof Date)
  assert.throws(() => validateAdminSettings({ campaigns: [{ slug: 'diwali', title: 'Diwali', href: 'https://example.com' }] }), /local store path/)
  assert.throws(() => validateAdminSettings({ campaigns: [{ slug: 'diwali', title: 'Diwali', href: '/shop', startsAt: '2026-11-01', endsAt: '2026-10-01' }] }), /after its start/)
})

test('brand payloads support managed categories and reject unknown fields', () => {
  assert.deepEqual(validateBrandPayload({ name: '  Court Sport  ', category: 'Sports', description: 'Performance essentials' }), {
    name: 'Court Sport', category: 'Sports', description: 'Performance essentials',
  })
  assert.throws(() => validateBrandPayload({ name: 'Brand', category: 'Unknown' }), /Brand category/)
  assert.throws(() => validateBrandPayload({ name: 'Brand', isAdmin: true }), /Unsupported brand fields/)
})