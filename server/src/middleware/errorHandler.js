export function notFound(request, response) {
  response.status(404).json({ error: `Route not found: ${request.method} ${request.originalUrl}` })
}

export function errorHandler(error, _request, response, _next) {
  if (error.message === 'Origin is not allowed by CORS.') {
    return response.status(403).json({ error: 'Origin is not allowed by CORS.' })
  }

  if (error.name === 'MulterError') {
    const message = error.code === 'LIMIT_FILE_SIZE'
      ? 'Each image must be 5 MB or smaller.'
      : 'Upload up to 8 product images at a time.'
    return response.status(400).json({ error: message })
  }

  if (error.code === 11000) {
    const duplicateFields = Object.keys(error.keyPattern ?? {})
    if (duplicateFields.some((field) => ['email', 'phone'].includes(field))) {
      return response.status(409).json({ error: 'An account already exists with that email or phone.' })
    }
    if (duplicateFields.includes('productId')) {
      return response.status(409).json({ error: 'A product with that productId already exists.' })
    }
    if (duplicateFields.some((field) => ['sku', 'barcode'].includes(field))) {
      return response.status(409).json({ error: 'A product with that SKU or barcode already exists.' })
    }
    return response.status(409).json({ error: 'A record with that unique value already exists.' })
  }

  if (error.name === 'ValidationError') {
    const details = Object.values(error.errors).map((item) => item.message)
    const resource = error.errors && Object.keys(error.errors).some((field) => ['email', 'phone', 'password', 'name'].includes(field))
      ? 'Account'
      : 'Product'
    return response.status(400).json({ error: `${resource} validation failed.`, details })
  }

  if (error.name === 'CastError') {
    return response.status(400).json({ error: `Invalid value for ${error.path}.` })
  }

  const statusCode = error.statusCode || 500
  const isExpectedDomainError = ['AuthError', 'CheckoutError'].includes(error.name)
  const message = statusCode >= 500 && !isExpectedDomainError ? 'Internal server error.' : error.message
  if (statusCode >= 500 && !isExpectedDomainError) console.error(error)
  return response.status(statusCode).json({ error: message })
}