import mongoSanitize from 'mongo-sanitize'

function stripUnsafeKeys(value) {
  if (Array.isArray(value)) {
    value.forEach(stripUnsafeKeys)
    return value
  }
  if (!value || typeof value !== 'object' || value instanceof Date) return value

  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('.') || ['__proto__', 'constructor', 'prototype'].includes(key)) {
      delete value[key]
    } else {
      value[key] = stripUnsafeKeys(value[key])
    }
  }
  return value
}

export function sanitizeMongoValue(value) {
  return stripUnsafeKeys(mongoSanitize(value))
}

export function sanitizeMongoInput(request, _response, next) {
  request.body = sanitizeMongoValue(request.body)
  request.params = sanitizeMongoValue(request.params)
  Object.defineProperty(request, 'query', {
    configurable: true,
    enumerable: true,
    writable: true,
    value: sanitizeMongoValue(request.query),
  })
  return next()
}