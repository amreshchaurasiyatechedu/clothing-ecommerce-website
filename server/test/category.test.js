import assert from 'node:assert/strict'
import test from 'node:test'
import Category, { defaultCategoryData } from '../src/models/Category.js'
import { validateCategoryPayload, validateSubcategoryPayload } from '../src/controllers/categoryController.js'

test('category model supports navigation metadata and nested subcategory ordering', async () => {
  for (const field of ['name', 'slug', 'menuLabel', 'description', 'imageUrl', 'bannerUrl', 'isActive', 'inNavigation', 'position', 'subcategories', 'createdAt', 'updatedAt']) {
    assert.ok(Category.schema.path(field), `Missing category field: ${field}`)
  }
  const category = new Category({ name: 'Bottom Wear', position: 4, subcategories: [{ name: 'Cargo Pants', position: 2 }] })
  await category.validate()
  assert.equal(category.slug, 'bottom-wear')
  assert.equal(category.subcategories[0].slug, 'cargo-pants')
  assert.ok(defaultCategoryData.find((item) => item.name === 'Shoes').subcategories.includes('Boots'))
  assert.ok(defaultCategoryData.find((item) => item.name === 'Accessories').subcategories.includes('Pocket Squares'))
})

test('category and subcategory payloads validate metadata and upload paths', () => {
  assert.deepEqual(validateCategoryPayload({ name: 'Bottom Wear', imageUrl: '/uploads/products/category.jpg', isActive: true, position: 10 }), {
    name: 'Bottom Wear', imageUrl: '/uploads/products/category.jpg', isActive: true, position: 10,
  })
  assert.deepEqual(validateSubcategoryPayload({ name: ' Cargo Pants ', position: 3 }), { name: 'Cargo Pants', position: 3 })
  assert.throws(() => validateCategoryPayload({ name: 'Bottom Wear', bannerUrl: 'javascript:alert(1)' }), /HTTP\(S\) URL/)
  assert.throws(() => validateCategoryPayload({ name: 'Bottom Wear', position: -1 }), /position/)
  assert.throws(() => validateSubcategoryPayload({ name: 'Cargo', unknown: true }), /Unsupported subcategory fields/)
})