export class ProductQueryError extends Error {
  constructor(message) {
    super(message)
    this.name = 'ProductQueryError'
    this.statusCode = 400
  }
}

function readString(value, fieldName) {
  if (typeof value !== 'string') throw new ProductQueryError(`${fieldName} must be a single string value.`)
  return value.trim()
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function exactMatch(value) {
  return new RegExp(`^${escapeRegex(value)}$`, 'i')
}

export function parseCategorySlug(value) {
  const slug = readString(value, 'categorySlug').toLowerCase()
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new ProductQueryError('categorySlug must contain lowercase letters, numbers, and hyphens.')
  }
  return slug
}

function parseNumber(value, fieldName, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  const text = readString(value, fieldName)
  const number = Number(text)
  if (!text || !Number.isFinite(number) || number < min || number > max) {
    throw new ProductQueryError(`${fieldName} must be a number between ${min} and ${max}.`)
  }
  return number
}

function parseList(value, fieldName) {
  return readString(value, fieldName)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

export function buildProductQuery(params = {}) {
  const filter = {}
  const search = params.q ?? params.search

  if (search !== undefined) {
    const term = readString(search, 'q')
    if (term.length > 100) throw new ProductQueryError('q must be 100 characters or fewer.')
    if (term) {
      const pattern = new RegExp(escapeRegex(term), 'i')
      filter.$or = ['name', 'description', 'category', 'subcategory', 'brand', 'fabric', 'fit', 'tags', 'occasion', 'season', 'colors'].map((field) => ({ [field]: pattern }))
    }
  }

  for (const field of ['category', 'subcategory', 'brand', 'material', 'fabric']) {
    if (params[field] !== undefined) {
      const value = readString(params[field], field)
      if (value) filter[field] = exactMatch(value)
    }
  }
  if (params.categorySlug !== undefined) {
    parseCategorySlug(params.categorySlug)
  }

  if (params.size !== undefined) {
    const sizes = parseList(params.size, 'size')
    if (sizes.length) filter.sizes = { $in: sizes.map(exactMatch) }
  }

  if (params.color !== undefined) {
    const colors = parseList(params.color, 'color')
    if (colors.length) filter.colors = { $in: colors.map(exactMatch) }
  }

  for (const field of ['occasion', 'season']) {
    if (params[field] !== undefined) {
      const values = parseList(params[field], field)
      if (values.length) filter[field] = { $in: values.map(exactMatch) }
    }
  }

  if (params.fit !== undefined) {
    const fits = parseList(params.fit, 'fit')
    if (fits.length) filter.fit = { $in: fits.map(exactMatch) }
  }

  const price = {}
  if (params.price !== undefined) price.$eq = parseNumber(params.price, 'price')
  if (params.minPrice !== undefined) price.$gte = parseNumber(params.minPrice, 'minPrice')
  if (params.maxPrice !== undefined) price.$lte = parseNumber(params.maxPrice, 'maxPrice')
  if (price.$gte !== undefined && price.$lte !== undefined && price.$gte > price.$lte) {
    throw new ProductQueryError('minPrice cannot be greater than maxPrice.')
  }
  if (Object.keys(price).length) {
    filter.$and = [{
      $or: [
        { discountPrice: null, price },
        { discountPrice: price },
      ],
    }]
  }

  if (params.rating !== undefined) filter.rating = { $gte: parseNumber(params.rating, 'rating', { max: 5 }) }

  return filter
}

export function buildProductSort(sortField, order = 'desc') {
  const sortFields = {
    newest: 'createdAt',
    price: 'price',
    rating: 'rating',
    name: 'name',
  }
  const requestedField = sortField === undefined ? 'newest' : readString(sortField, 'sort')
  const field = sortFields[requestedField]
  if (!field) throw new ProductQueryError('sort must be one of: newest, price, rating, name.')

  const direction = order === undefined ? 'desc' : readString(order, 'order').toLowerCase()
  if (direction !== 'asc' && direction !== 'desc') throw new ProductQueryError('order must be asc or desc.')

  return { [field]: direction === 'asc' ? 1 : -1 }
}

export function parsePagination(params = {}) {
  const page = params.page === undefined ? 1 : parseNumber(params.page, 'page', { min: 1 })
  const limit = params.limit === undefined ? 24 : parseNumber(params.limit, 'limit', { min: 1, max: 100 })
  if (!Number.isInteger(page) || !Number.isInteger(limit)) {
    throw new ProductQueryError('page and limit must be whole numbers.')
  }
  return { page, limit }
}