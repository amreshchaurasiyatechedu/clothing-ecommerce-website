export const INDIAN_PINCODE_PATTERN = /^[1-9]\d{5}$/

export function isIndianPincode(pincode) {
  return typeof pincode === 'string' && INDIAN_PINCODE_PATTERN.test(pincode)
}

export function getConfiguredPincodePrefixes(value = process.env.DELIVERY_PINCODE_PREFIXES || '') {
  return value.split(',').map((prefix) => prefix.trim()).filter((prefix) => /^\d{1,6}$/.test(prefix))
}

export function isPincodeServiceable(pincode, prefixes = getConfiguredPincodePrefixes()) {
  if (!isIndianPincode(pincode)) return false
  return prefixes.length === 0 || prefixes.some((prefix) => pincode.startsWith(prefix))
}

export async function lookupIndianPincode(pincode) {
  if (!isIndianPincode(pincode)) {
    const error = new Error('Enter a valid 6-digit Indian pincode.')
    error.statusCode = 400
    throw error
  }
  let response
  try {
    response = await fetch(`https://api.postalpincode.in/pincode/${pincode}`, { signal: AbortSignal.timeout(6000) })
  } catch {
    const error = new Error('Pincode lookup is temporarily unavailable.')
    error.statusCode = 503
    throw error
  }
  if (!response.ok) {
    const error = new Error('Pincode lookup is temporarily unavailable.')
    error.statusCode = 503
    throw error
  }
  const [result] = await response.json()
  const office = result?.Status === 'Success' ? result.PostOffice?.[0] : null
  if (!office) return { pincode, available: false, city: '', state: '', message: 'We could not find this Indian pincode.' }
  const available = isPincodeServiceable(pincode)
  return {
    pincode,
    available,
    city: office.District || office.Name || '',
    state: office.State || '',
    postOffice: office.Name || '',
    message: available ? 'Delivery is available to this pincode.' : 'Delivery is not available to this pincode yet.',
  }
}
