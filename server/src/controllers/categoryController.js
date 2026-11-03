import mongoose from 'mongoose'
import Category, { ensureDefaultCategories } from '../models/Category.js'
import Product from '../models/Product.js'
import { asyncHandler } from '../utils/asyncHandler.js'

const categoryFields = new Set(['name', 'menuLabel', 'description', 'imageUrl', 'bannerUrl', 'isActive', 'inNavigation', 'position'])
const subcategoryFields = new Set(['name', 'isActive', 'position'])

export class CategoryDataError extends Error {
  constructor(message, statusCode = 400) {
    super(message)
    this.name = 'CategoryDataError'
    this.statusCode = statusCode
  }
}

function validateObject(body, fields, label) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new CategoryDataError(`${label} must be a JSON object.`)
  const unknown = Object.keys(body).filter((field) => !fields.has(field))
  if (unknown.length) throw new CategoryDataError(`Unsupported ${label} fields: ${unknown.join(', ')}.`)
}

export function validateCategoryPayload(body, partial = false) {
  validateObject(body, categoryFields, 'category')
  if (!partial && (typeof body.name !== 'string' || !body.name.trim())) throw new CategoryDataError('Category name is required.')
  const payload = { ...body }
  for (const field of ['name', 'menuLabel', 'description', 'imageUrl', 'bannerUrl']) {
    if (payload[field] === undefined) continue
    if (typeof payload[field] !== 'string') throw new CategoryDataError(`${field} must be text.`)
    payload[field] = payload[field].trim()
  }
  for (const field of ['imageUrl', 'bannerUrl']) {
    if (payload[field] && !/^https?:\/\//i.test(payload[field]) && !payload[field].startsWith('/uploads/products/')) {
      throw new CategoryDataError(`${field} must be an HTTP(S) URL or an uploaded store image.`)
    }
  }
  if (payload.name !== undefined && (!payload.name || payload.name.length > 80)) throw new CategoryDataError('Category name must be 1 to 80 characters.')
  for (const field of ['isActive', 'inNavigation']) {
    if (payload[field] !== undefined && typeof payload[field] !== 'boolean') throw new CategoryDataError(`${field} must be a boolean.`)
  }
  if (payload.position !== undefined && (!Number.isInteger(payload.position) || payload.position < 0 || payload.position > 1000)) throw new CategoryDataError('Category position must be a whole number between 0 and 1000.')
  return payload
}

export function validateSubcategoryPayload(body, partial = false) {
  validateObject(body, subcategoryFields, 'subcategory')
  if (!partial && (typeof body.name !== 'string' || !body.name.trim())) throw new CategoryDataError('Subcategory name is required.')
  const payload = { ...body }
  if (payload.name !== undefined) {
    if (typeof payload.name !== 'string' || !payload.name.trim() || payload.name.trim().length > 80) throw new CategoryDataError('Subcategory name must be 1 to 80 characters.')
    payload.name = payload.name.trim()
  }
  if (payload.isActive !== undefined && typeof payload.isActive !== 'boolean') throw new CategoryDataError('isActive must be a boolean.')
  if (payload.position !== undefined && (!Number.isInteger(payload.position) || payload.position < 0 || payload.position > 1000)) throw new CategoryDataError('Subcategory position must be a whole number between 0 and 1000.')
  return payload
}

export const getStorefrontCategories = asyncHandler(async (_request, response) => {
  await ensureDefaultCategories()
  const [categories, productSubcategories] = await Promise.all([
    Category.find({ isActive: true }).sort({ position: 1, name: 1 }).lean(),
    Product.aggregate([
      { $match: { subcategory: { $type: 'string', $ne: '' } } },
      { $group: { _id: { category: '$category', subcategory: '$subcategory' } } },
      { $sort: { '_id.category': 1, '_id.subcategory': 1 } },
    ]),
  ])
  const subcategoriesByCategory = new Map()
  for (const { _id } of productSubcategories) {
    const subcategories = subcategoriesByCategory.get(_id.category) ?? []
    subcategories.push(_id.subcategory)
    subcategoriesByCategory.set(_id.category, subcategories)
  }

  response.json({ data: categories.map((category) => ({
    ...category,
    subcategories: (() => {
      const activeSubcategories = (category.subcategories ?? []).filter((subcategory) => subcategory.isActive)
      const names = new Set(activeSubcategories.map((subcategory) => subcategory.name))
      const discovered = (subcategoriesByCategory.get(category.name) ?? [])
        .filter((name) => !names.has(name))
        .map((name, index) => ({
          name,
          slug: name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
          isActive: true,
          position: activeSubcategories.length + index,
        }))
      return [...activeSubcategories, ...discovered].sort((first, second) => first.position - second.position)
    })(),
  })) })
})

export const getCategoryManagerData = asyncHandler(async (_request, response) => {
  await ensureDefaultCategories()
  const [categories, productCounts, subcategoryCounts] = await Promise.all([
    Category.find().sort({ position: 1, name: 1 }).lean(),
    Product.aggregate([{ $group: { _id: '$category', products: { $sum: 1 } } }]),
    Product.aggregate([{ $group: { _id: { category: '$category', subcategory: '$subcategory' }, products: { $sum: 1 } } }]),
  ])
  const counts = new Map(productCounts.map((item) => [item._id, item.products]))
  const subcounts = new Map(subcategoryCounts.map((item) => [`${item._id.category}\0${item._id.subcategory}`, item.products]))
  response.json({ data: categories.map((category) => ({
    ...category,
    id: String(category._id),
    products: counts.get(category.name) ?? 0,
    subcategories: category.subcategories.map((subcategory) => ({
      ...subcategory,
      id: String(subcategory._id),
      products: subcounts.get(`${category.name}\0${subcategory.name}`) ?? 0,
    })).sort((first, second) => first.position - second.position),
  })) })
})

export const createAdminCategory = asyncHandler(async (request, response) => {
  const payload = validateCategoryPayload(request.body)
  if (payload.position === undefined) payload.position = await Category.countDocuments()
  const category = await Category.create(payload)
  response.status(201).json({ data: category })
})

export const updateAdminCategory = asyncHandler(async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.categoryId)) throw new CategoryDataError('Category was not found.', 404)
  const updates = validateCategoryPayload(request.body, true)
  if (!Object.keys(updates).length) throw new CategoryDataError('Provide at least one category field to update.')
  const category = await Category.findById(request.params.categoryId)
  if (!category) throw new CategoryDataError('Category was not found.', 404)
  const oldName = category.name
  category.set(updates)
  await category.save()
  if (updates.name && updates.name !== oldName) await Product.updateMany({ category: oldName }, { $set: { category: category.name } })
  response.json({ data: category })
})

export const deleteAdminCategory = asyncHandler(async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.categoryId)) throw new CategoryDataError('Category was not found.', 404)
  const category = await Category.findById(request.params.categoryId)
  if (!category) throw new CategoryDataError('Category was not found.', 404)
  if (await Product.exists({ category: category.name })) throw new CategoryDataError('This category is assigned to products. Disable it or reassign its products before deleting.', 409)
  await category.deleteOne()
  response.status(204).end()
})

async function findCategory(categoryId) {
  if (!mongoose.isValidObjectId(categoryId)) throw new CategoryDataError('Category was not found.', 404)
  const category = await Category.findById(categoryId)
  if (!category) throw new CategoryDataError('Category was not found.', 404)
  return category
}

export const createAdminSubcategory = asyncHandler(async (request, response) => {
  const category = await findCategory(request.params.categoryId)
  category.subcategories.push({ ...validateSubcategoryPayload(request.body), position: request.body.position ?? category.subcategories.length })
  await category.save()
  response.status(201).json({ data: category.subcategories.at(-1) })
})

export const updateAdminSubcategory = asyncHandler(async (request, response) => {
  const category = await findCategory(request.params.categoryId)
  if (!mongoose.isValidObjectId(request.params.subcategoryId)) throw new CategoryDataError('Subcategory was not found.', 404)
  const subcategory = category.subcategories.id(request.params.subcategoryId)
  if (!subcategory) throw new CategoryDataError('Subcategory was not found.', 404)
  const updates = validateSubcategoryPayload(request.body, true)
  if (!Object.keys(updates).length) throw new CategoryDataError('Provide at least one subcategory field to update.')
  const oldName = subcategory.name
  subcategory.set(updates)
  await category.save()
  if (updates.name && updates.name !== oldName) await Product.updateMany({ category: category.name, subcategory: oldName }, { $set: { subcategory: subcategory.name } })
  response.json({ data: subcategory })
})

export const deleteAdminSubcategory = asyncHandler(async (request, response) => {
  const category = await findCategory(request.params.categoryId)
  if (!mongoose.isValidObjectId(request.params.subcategoryId)) throw new CategoryDataError('Subcategory was not found.', 404)
  const subcategory = category.subcategories.id(request.params.subcategoryId)
  if (!subcategory) throw new CategoryDataError('Subcategory was not found.', 404)
  if (await Product.exists({ category: category.name, subcategory: subcategory.name })) throw new CategoryDataError('This subcategory is assigned to products. Disable it or reassign its products before deleting.', 409)
  subcategory.deleteOne()
  await category.save()
  response.status(204).end()
})