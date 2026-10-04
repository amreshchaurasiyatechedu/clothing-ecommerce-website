import mongoose from 'mongoose'
import Brand, { brandCategories } from '../models/Brand.js'
import Product from '../models/Product.js'
import { asyncHandler } from '../utils/asyncHandler.js'

const brandFields = new Set(['name', 'category', 'description', 'isActive'])

export class BrandDataError extends Error {
  constructor(message, statusCode = 400) {
    super(message)
    this.name = 'BrandDataError'
    this.statusCode = statusCode
  }
}

export function validateBrandPayload(body, partial = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BrandDataError('Brand must be a JSON object.')
  const unknown = Object.keys(body).filter((field) => !brandFields.has(field))
  if (unknown.length) throw new BrandDataError(`Unsupported brand fields: ${unknown.join(', ')}.`)
  if (!partial && (typeof body.name !== 'string' || !body.name.trim())) throw new BrandDataError('Brand name is required.')
  const payload = { ...body }
  if (payload.name !== undefined) {
    if (typeof payload.name !== 'string' || !payload.name.trim() || payload.name.trim().length > 100) throw new BrandDataError('Brand name must be 1 to 100 characters.')
    payload.name = payload.name.trim()
  }
  if (payload.category !== undefined && !brandCategories.includes(payload.category)) throw new BrandDataError(`Brand category must be one of: ${brandCategories.join(', ')}.`)
  if (payload.description !== undefined && (typeof payload.description !== 'string' || payload.description.length > 500)) throw new BrandDataError('Brand description must be text up to 500 characters.')
  if (payload.isActive !== undefined && typeof payload.isActive !== 'boolean') throw new BrandDataError('Brand active state must be a boolean.')
  return payload
}

function rethrowDuplicate(error) {
  if (error?.code === 11000) throw new BrandDataError('A brand with that name already exists.', 409)
  throw error
}

export const getAdminBrands = asyncHandler(async (_request, response) => {
  await Brand.findOneAndUpdate({ normalizedName: 'common form' }, {
    $setOnInsert: { name: 'Common Form', normalizedName: 'common form', category: 'In-house brand', isActive: true },
  }, { upsert: true, new: true, setDefaultsOnInsert: true })
  const productBrands = await Product.distinct('brand')
  for (const name of productBrands.filter(Boolean)) {
    const normalizedName = name.trim().toLowerCase()
    await Brand.findOneAndUpdate({ normalizedName }, {
      $setOnInsert: { name: name.trim(), normalizedName, category: normalizedName === 'common form' ? 'In-house brand' : 'Other', isActive: true },
    }, { upsert: true, setDefaultsOnInsert: true })
  }
  const brands = await Brand.find().sort({ name: 1 })
  response.json({ data: brands })
})

export const createAdminBrand = asyncHandler(async (request, response) => {
  try {
    const brand = await Brand.create(validateBrandPayload(request.body))
    return response.status(201).json({ data: brand })
  } catch (error) {
    return rethrowDuplicate(error)
  }
})

export const updateAdminBrand = asyncHandler(async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.brandId)) throw new BrandDataError('Brand was not found.', 404)
  const updates = validateBrandPayload(request.body, true)
  if (!Object.keys(updates).length) throw new BrandDataError('Provide at least one brand field to update.')
  const brand = await Brand.findById(request.params.brandId)
  if (!brand) throw new BrandDataError('Brand was not found.', 404)
  const oldName = brand.name
  brand.set(updates)
  try {
    await brand.save()
    if (updates.name && updates.name !== oldName) await Product.updateMany({ brand: oldName }, { $set: { brand: brand.name } })
    return response.json({ data: brand })
  } catch (error) {
    return rethrowDuplicate(error)
  }
})

export const deleteAdminBrand = asyncHandler(async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.brandId)) throw new BrandDataError('Brand was not found.', 404)
  const brand = await Brand.findById(request.params.brandId)
  if (!brand) throw new BrandDataError('Brand was not found.', 404)
  if (await Product.exists({ brand: brand.name })) throw new BrandDataError('This brand is assigned to products. Reassign those products before removing it.', 409)
  await brand.deleteOne()
  response.status(204).end()
})