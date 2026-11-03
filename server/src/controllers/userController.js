import AuthSession from '../models/AuthSession.js'
import Order from '../models/Order.js'
import Product from '../models/Product.js'
import User from '../models/User.js'
import { AuthError } from '../auth/AuthError.js'
import { normalizeIdentifier, validatePassword } from '../auth/authValidation.js'
import { createOtpChallenge, verifyAndConsumeOtp } from '../services/otpService.js'
import { isLocalOtpConsoleEnabled, isOtpDeliveryConfigured } from '../services/otpDelivery.js'
import { asyncHandler } from '../utils/asyncHandler.js'

const ADDRESS_FIELDS = new Set([
  'label', 'fullName', 'phone', 'houseBuilding', 'street', 'city', 'state', 'pincode', 'country', 'isDefault',
])
const REQUIRED_ADDRESS_FIELDS = ['fullName', 'phone', 'houseBuilding', 'street', 'city', 'state', 'pincode', 'country']
const PROFILE_FIELDS = new Set(['name', 'profileImage', 'whatsappOptIn'])

function validateObject(body, allowedFields, fieldName) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AuthError(`${fieldName} must be a JSON object.`)
  }
  const unknownFields = Object.keys(body).filter((field) => !allowedFields.has(field))
  if (unknownFields.length) throw new AuthError(`Unsupported ${fieldName} fields: ${unknownFields.join(', ')}.`)
}

function normalizeAddress(body, partial = false) {
  validateObject(body, ADDRESS_FIELDS, 'address')
  const address = {}

  for (const field of REQUIRED_ADDRESS_FIELDS) {
    if (partial && body[field] === undefined) continue
    if (typeof body[field] !== 'string' || !body[field].trim()) throw new AuthError(`${field} is required.`)
    address[field] = body[field].trim()
  }

  if (address.fullName && address.fullName.length > 120) throw new AuthError('fullName must be 120 characters or fewer.')
  if (address.phone) address.phone = normalizeIdentifier('phone', address.phone)
  for (const field of ['houseBuilding', 'street']) {
    if (address[field]?.length > 160) throw new AuthError(`${field} must be 160 characters or fewer.`)
  }
  for (const field of ['city', 'state', 'country']) {
    if (address[field]?.length > 80) throw new AuthError(`${field} must be 80 characters or fewer.`)
  }
  if (address.pincode && (!/^[\p{L}\p{N} -]{3,16}$/u.test(address.pincode))) {
    throw new AuthError('pincode must be 3 to 16 letters, numbers, spaces, or hyphens.')
  }
  if (body.label !== undefined) {
    if (typeof body.label !== 'string' || body.label.trim().length > 40) throw new AuthError('label must be 40 characters or fewer.')
    address.label = body.label.trim()
  }
  if (body.isDefault !== undefined) {
    if (typeof body.isDefault !== 'boolean') throw new AuthError('isDefault must be a boolean.')
    address.isDefault = body.isDefault
  }
  return address
}

function formatOrders(orders) {
  return orders.map((order) => order.toJSON())
}

export const getDashboard = asyncHandler(async (request, response) => {
  const [wishlistProducts, orders] = await Promise.all([
    Product.find({ productId: { $in: request.user.wishlist ?? [] } }),
    Order.find({ user: request.user.id }).sort({ createdAt: -1 }).limit(50),
  ])
  response.json({
    user: request.user,
    wishlist: wishlistProducts.map((product) => product.toJSON()),
    orders: formatOrders(orders),
  })
})

export const updateProfile = asyncHandler(async (request, response) => {
  validateObject(request.body, PROFILE_FIELDS, 'profile')
  if (!Object.keys(request.body).length) throw new AuthError('Provide a profile field to update.')
  const user = await User.findById(request.user.id)
  if (!user) throw new AuthError('User not found.', 404)

  if (request.body.name !== undefined) {
    if (typeof request.body.name !== 'string' || request.body.name.trim().length < 2 || request.body.name.trim().length > 120) {
      throw new AuthError('Name must be between 2 and 120 characters.')
    }
    user.name = request.body.name.trim()
  }
  if (request.body.profileImage !== undefined) {
    if (typeof request.body.profileImage !== 'string' || request.body.profileImage.length > 2048) {
      throw new AuthError('profileImage must be a URL of 2048 characters or fewer.')
    }
    if (request.body.profileImage) {
      let imageUrl
      try { imageUrl = new URL(request.body.profileImage) } catch { throw new AuthError('profileImage must be a valid URL.') }
      if (!['https:', 'http:'].includes(imageUrl.protocol)) throw new AuthError('profileImage must use HTTP or HTTPS.')
    }
    user.profileImage = request.body.profileImage.trim()
  }
  if (request.body.whatsappOptIn !== undefined) {
    if (typeof request.body.whatsappOptIn !== 'boolean') throw new AuthError('whatsappOptIn must be a boolean.')
    if (request.body.whatsappOptIn && (!user.phone || !user.phoneVerified)) {
      throw new AuthError('Verify a phone number before opting in to WhatsApp notifications.')
    }
    user.whatsappOptIn = request.body.whatsappOptIn
  }

  await user.save()
  response.json({ user: user.toJSON() })
})

export const requestPhoneVerification = asyncHandler(async (request, response) => {
  const phone = normalizeIdentifier('phone', request.body?.phone)
  const user = await User.findById(request.user.id).select('phone phoneVerified')
  if (!user) throw new AuthError('User not found.', 404)
  if (user.phone === phone && user.phoneVerified) {
    response.json({ message: 'This phone number is already verified.' })
    return
  }

  const existingUser = await User.findOne({ phone }).select('_id')
  if (existingUser && !existingUser._id.equals(user._id)) {
    throw new AuthError('This phone number is already associated with another account.', 409)
  }
  if (!isOtpDeliveryConfigured('phone')) {
    throw new AuthError('Phone verification is unavailable right now. Configure Twilio or try again later.', 503)
  }

  await createOtpChallenge({ channel: 'phone', identifier: phone, purpose: 'verify-phone' })
  const message = isLocalOtpConsoleEnabled()
    ? 'Development mode: check the backend terminal for your verification code.'
    : 'A verification code has been sent to your phone.'
  response.status(202).json({ message })
})

export const verifyProfilePhone = asyncHandler(async (request, response) => {
  const phone = normalizeIdentifier('phone', request.body?.phone)
  await verifyAndConsumeOtp({
    channel: 'phone',
    identifier: phone,
    purpose: 'verify-phone',
    code: request.body?.code,
  })

  const user = await User.findById(request.user.id)
  if (!user) throw new AuthError('User not found.', 404)
  user.phone = phone
  user.phoneVerified = true
  user.whatsappOptIn = false
  await user.save()
  response.json({ user: user.toJSON(), message: 'Your phone number has been verified.' })
})

export const changePassword = asyncHandler(async (request, response) => {
  const { currentPassword, newPassword } = request.body ?? {}
  const password = validatePassword(newPassword)
  if (typeof currentPassword !== 'string' || !currentPassword) throw new AuthError('currentPassword is required.')

  const user = await User.findById(request.user.id).select('+password +tokenVersion')
  if (!user || !(await user.comparePassword(currentPassword))) throw new AuthError('Current password is incorrect.', 401)
  if (await user.comparePassword(password)) throw new AuthError('Choose a password you have not used before.')

  user.password = password
  user.tokenVersion += 1
  await user.save()
  await AuthSession.updateMany({ user: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } })
  response.status(204).end()
})

export const getAddresses = asyncHandler(async (request, response) => {
  const user = await User.findById(request.user.id).select('addresses')
  response.json({ data: user?.addresses ?? [] })
})

export const addAddress = asyncHandler(async (request, response) => {
  const address = normalizeAddress(request.body)
  const user = await User.findById(request.user.id)
  if (!user) throw new AuthError('User not found.', 404)

  const makeDefault = address.isDefault || user.addresses.length === 0
  if (makeDefault) user.addresses.forEach((savedAddress) => { savedAddress.isDefault = false })
  user.addresses.push({ ...address, isDefault: makeDefault })
  await user.save()
  response.status(201).json({ data: user.addresses.at(-1) })
})

export const updateAddress = asyncHandler(async (request, response) => {
  const updates = normalizeAddress(request.body, true)
  if (!Object.keys(updates).length) throw new AuthError('Provide at least one address field to update.')
  const user = await User.findById(request.user.id)
  const address = user?.addresses.id(request.params.addressId)
  if (!address) throw new AuthError('Address not found.', 404)

  if (updates.isDefault === true) user.addresses.forEach((savedAddress) => { savedAddress.isDefault = false })
  address.set(updates)
  await user.save()
  response.json({ data: address })
})

export const setDefaultAddress = asyncHandler(async (request, response) => {
  const user = await User.findById(request.user.id)
  const address = user?.addresses.id(request.params.addressId)
  if (!address) throw new AuthError('Address not found.', 404)
  user.addresses.forEach((savedAddress) => { savedAddress.isDefault = savedAddress._id.equals(address._id) })
  await user.save()
  response.json({ data: address })
})

export const deleteAddress = asyncHandler(async (request, response) => {
  const user = await User.findById(request.user.id)
  const address = user?.addresses.id(request.params.addressId)
  if (!address) throw new AuthError('Address not found.', 404)
  const wasDefault = address.isDefault
  address.deleteOne()
  if (wasDefault && user.addresses.length) user.addresses[0].isDefault = true
  await user.save()
  response.status(204).end()
})

export const getWishlist = asyncHandler(async (request, response) => {
  const products = await Product.find({ productId: { $in: request.user.wishlist ?? [] } })
  response.json({ data: products.map((product) => product.toJSON()) })
})

export const addWishlistItem = asyncHandler(async (request, response) => {
  const product = await Product.findOne({ productId: request.params.productId }).select('productId')
  if (!product) throw new AuthError('Product not found.', 404)
  const user = await User.findByIdAndUpdate(request.user.id, { $addToSet: { wishlist: product.productId } }, { new: true }).select('wishlist')
  response.json({ data: user?.wishlist ?? [] })
})

export const removeWishlistItem = asyncHandler(async (request, response) => {
  const user = await User.findByIdAndUpdate(request.user.id, { $pull: { wishlist: request.params.productId } }, { new: true }).select('wishlist')
  response.json({ data: user?.wishlist ?? [] })
})

export const getOrders = asyncHandler(async (request, response) => {
  const orders = await Order.find({ user: request.user.id }).sort({ createdAt: -1 }).limit(50)
  response.json({ data: formatOrders(orders) })
})

export const getOrder = asyncHandler(async (request, response) => {
  const order = await Order.findOne({ user: request.user.id, orderNumber: request.params.orderNumber })
  if (!order) throw new AuthError('Order not found.', 404)
  response.json({ data: order.toJSON() })
})