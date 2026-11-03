import mongoose from 'mongoose'
import AdminSettings, { defaultCampaigns } from '../models/AdminSettings.js'
import Coupon from '../models/Coupon.js'
import Order from '../models/Order.js'
import Product from '../models/Product.js'
import User from '../models/User.js'
import OrderNotification from '../models/OrderNotification.js'
import { getProductStock } from '../cart/cartLogic.js'
import { asyncHandler } from '../utils/asyncHandler.js'

const couponFields = new Set(['code', 'discountType', 'discountValue', 'minimumOrder', 'startsAt', 'expiresAt', 'usageLimit', 'active'])
const settingsFields = new Set(['lowStockThreshold', 'expectedDeliveryDays', 'campaigns'])
const campaignFields = new Set(['slug', 'title', 'eyebrow', 'description', 'imageUrl', 'href', 'active', 'position', 'startsAt', 'endsAt'])

export class AdminDataError extends Error {
  constructor(message, statusCode = 400) {
    super(message)
    this.name = 'AdminDataError'
    this.statusCode = statusCode
  }
}

function validateObject(body, fields, name) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new AdminDataError(`${name} must be a JSON object.`)
  const unknown = Object.keys(body).filter((field) => !fields.has(field))
  if (unknown.length) throw new AdminDataError(`Unsupported ${name} fields: ${unknown.join(', ')}.`)
}

export function validateCouponPayload(body, partial = false) {
  validateObject(body, couponFields, 'coupon')
  if (!partial && ['code', 'discountType', 'discountValue'].some((field) => body[field] === undefined)) {
    throw new AdminDataError('Code, discount type, and discount value are required.')
  }
  const payload = { ...body }
  if (payload.code !== undefined) {
    if (typeof payload.code !== 'string' || !/^[A-Za-z0-9_-]{2,32}$/.test(payload.code.trim())) {
      throw new AdminDataError('Coupon code must be 2 to 32 letters, numbers, hyphens, or underscores.')
    }
    payload.code = payload.code.trim().toUpperCase()
  }
  if (payload.discountType !== undefined && !['percentage', 'fixed'].includes(payload.discountType)) {
    throw new AdminDataError('Discount type must be percentage or fixed.')
  }
  if (payload.discountValue !== undefined && (!Number.isFinite(payload.discountValue) || payload.discountValue <= 0
    || (payload.discountType === 'percentage' && payload.discountValue > 100))) {
    throw new AdminDataError('Discount value must be positive and percentage discounts cannot exceed 100.')
  }
  for (const field of ['minimumOrder', 'usageLimit']) {
    if (payload[field] !== undefined && payload[field] !== null
      && (!Number.isFinite(payload[field]) || payload[field] < (field === 'usageLimit' ? 1 : 0))) {
      throw new AdminDataError(`${field} must be a valid non-negative number.`)
    }
  }
  for (const field of ['startsAt', 'expiresAt']) {
    if (payload[field] !== undefined && payload[field] !== null) {
      const date = new Date(payload[field])
      if (Number.isNaN(date.getTime())) throw new AdminDataError(`${field} must be a valid date.`)
      payload[field] = date
    }
  }
  if (payload.active !== undefined && typeof payload.active !== 'boolean') throw new AdminDataError('active must be a boolean.')
  return payload
}

export function validateAdminSettings(body) {
  validateObject(body, settingsFields, 'settings')
  if (!Object.keys(body).length) throw new AdminDataError('Provide at least one setting to update.')
  for (const [field, value] of Object.entries(body)) {
    if (field === 'campaigns') continue
    const maximum = field === 'expectedDeliveryDays' ? 30 : 100
    const minimum = field === 'expectedDeliveryDays' ? 1 : 0
    if (!Number.isInteger(value) || value < minimum || value > maximum) {
      throw new AdminDataError(`${field} must be a whole number between ${minimum} and ${maximum}.`)
    }
  }
  const updates = { ...body }
  if (updates.campaigns !== undefined) {
    if (!Array.isArray(updates.campaigns) || updates.campaigns.length > 50) {
      throw new AdminDataError('campaigns must be a list of at most 50 campaigns.')
    }
    updates.campaigns = updates.campaigns.map((campaign) => {
      if (!campaign || typeof campaign !== 'object' || Array.isArray(campaign)) throw new AdminDataError('Each campaign must be an object.')
      const unknown = Object.keys(campaign).filter((field) => !campaignFields.has(field))
      if (unknown.length) throw new AdminDataError(`Unsupported campaign fields: ${unknown.join(', ')}.`)
      if (typeof campaign.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(campaign.slug)) throw new AdminDataError('Campaign slug must use lowercase letters, numbers, and hyphens.')
      if (typeof campaign.title !== 'string' || !campaign.title.trim() || campaign.title.length > 80) throw new AdminDataError('Campaign title is required and must be at most 80 characters.')
      if (typeof campaign.href !== 'string' || !campaign.href.startsWith('/') || campaign.href.startsWith('//') || campaign.href.length > 512) throw new AdminDataError('Campaign link must be a local store path.')
      for (const field of ['eyebrow', 'description', 'imageUrl']) {
        if (campaign[field] !== undefined && typeof campaign[field] !== 'string') throw new AdminDataError(`${field} must be text.`)
      }
      if (campaign.imageUrl && !campaign.imageUrl.startsWith('/clothing-images/') && !campaign.imageUrl.startsWith('/uploads/products/')) {
        throw new AdminDataError('Campaign images must use a supplied clothing image or an uploaded store image.')
      }
      if (campaign.active !== undefined && typeof campaign.active !== 'boolean') throw new AdminDataError('Campaign active must be a boolean.')
      if (campaign.position !== undefined && (!Number.isInteger(campaign.position) || campaign.position < 0 || campaign.position > 100)) throw new AdminDataError('Campaign position must be a whole number between 0 and 100.')
      const validated = { ...campaign, slug: campaign.slug.trim(), title: campaign.title.trim(), href: campaign.href.trim() }
      for (const field of ['startsAt', 'endsAt']) {
        if (validated[field] === '') validated[field] = null
        if (validated[field] !== undefined && validated[field] !== null) {
          const date = new Date(validated[field])
          if (Number.isNaN(date.getTime())) throw new AdminDataError(`Campaign ${field} must be a valid date.`)
          validated[field] = date
        }
      }
      if (validated.startsAt && validated.endsAt && validated.startsAt > validated.endsAt) throw new AdminDataError('Campaign end must be after its start.')
      return validated
    })
  }
  return updates
}

export function validateAdminReviewUpdate(body) {
  const fields = new Set(['isApproved'])
  validateObject(body, fields, 'review')
  if (typeof body.isApproved !== 'boolean') throw new AdminDataError('isApproved must be a boolean.')
  return { isApproved: body.isApproved }
}

export const getAdminOverview = asyncHandler(async (_request, response) => {
  const settings = await AdminSettings.findOne({ key: 'store' })
  const lowStockThreshold = settings?.lowStockThreshold ?? 5
  const [totalProducts, totalOrders, totalCustomers, revenue, pendingOrders, deliveredOrders, lowStockCandidates] = await Promise.all([
    Product.countDocuments(),
    Order.countDocuments(),
    User.countDocuments({ role: 'user' }),
    Order.aggregate([
      { $match: { status: { $nin: ['cancelled', 'refunded', 'returned'] }, $or: [{ paymentStatus: 'paid' }, { paymentMethod: 'cod', status: 'delivered' }] } },
      { $group: { _id: null, total: { $sum: '$total' } } },
    ]),
    Order.countDocuments({ status: { $in: ['pending', 'pending_payment', 'confirmed'] } }),
    Order.countDocuments({ status: 'delivered' }),
    Product.find({ stock: { $lte: lowStockThreshold } }).select('stock sizes colors variantInventory').lean(),
  ])
  const lowStockProducts = lowStockCandidates.filter((product) => {
    const stock = getProductStock(product)
    return stock !== null && stock <= lowStockThreshold
  }).length
  response.json({ data: {
    totalProducts,
    totalOrders,
    totalCustomers,
    totalRevenue: revenue[0]?.total ?? 0,
    pendingOrders,
    deliveredOrders,
    lowStockProducts,
    lowStockThreshold,
  } })
})

export const getAdminAnalytics = asyncHandler(async (request, response) => {
  const days = Math.min(Math.max(Number.parseInt(request.query.days, 10) || 14, 7), 90)
  const start = new Date()
  start.setDate(start.getDate() - days + 1)
  start.setHours(0, 0, 0, 0)
  const [daily, topProducts] = await Promise.all([
    Order.aggregate([
      { $match: { createdAt: { $gte: start }, status: { $nin: ['cancelled', 'refunded', 'returned'] } } },
      { $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
        orders: { $sum: 1 },
        revenue: { $sum: { $cond: [{ $or: [{ $eq: ['$paymentStatus', 'paid'] }, { $and: [{ $eq: ['$paymentMethod', 'cod'] }, { $eq: ['$status', 'delivered'] }] }] }, '$total', 0] } },
      } },
      { $sort: { _id: 1 } },
    ]),
    Order.aggregate([
      { $match: { status: { $nin: ['cancelled', 'refunded', 'returned'] } } },
      { $unwind: '$items' },
      { $group: { _id: '$items.productId', name: { $first: '$items.name' }, quantity: { $sum: '$items.quantity' }, revenue: { $sum: { $multiply: ['$items.unitPrice', '$items.quantity'] } } } },
      { $sort: { quantity: -1 } },
      { $limit: 5 },
    ]),
  ])
  response.json({ data: { days, daily, topProducts } })
})

export const getAdminOrders = asyncHandler(async (_request, response) => {
  const orders = await Order.find().populate('user', 'name email phone').sort({ createdAt: -1 })
  const notifications = orders.length
    ? await OrderNotification.find({ order: { $in: orders.map((order) => order._id) } })
      .select('order event channel status attempts sentAt')
      .sort({ createdAt: -1 })
      .lean()
    : []
  const notificationsByOrder = new Map()
  for (const notification of notifications) {
    const key = String(notification.order)
    const items = notificationsByOrder.get(key) ?? []
    items.push({
      event: notification.event,
      channel: notification.channel,
      status: notification.status,
      attempts: notification.attempts,
      sentAt: notification.sentAt,
      ...(notification.status === 'failed' ? { failureReason: notification.lastError } : {}),
    })
    notificationsByOrder.set(key, items)
  }
  response.json({ data: orders.map((order) => ({
    ...order.toJSON(),
    customer: order.user ? { name: order.user.name, email: order.user.email, phone: order.user.phone } : null,
    notifications: notificationsByOrder.get(String(order._id)) ?? [],
  })) })
})

export const getAdminCustomers = asyncHandler(async (_request, response) => {
  const customers = await User.find({ role: 'user' })
    .select('name email phone emailVerified phoneVerified createdAt')
    .sort({ createdAt: -1 })
    .limit(500)
    .lean()
  response.json({ data: customers.map(({ _id, ...customer }) => ({ ...customer, id: String(_id) })) })
})

export const getAdminReviews = asyncHandler(async (_request, response) => {
  const products = await Product.find({ 'reviews.0': { $exists: true } }).select('productId name reviews').lean()
  const reviews = products.flatMap((product) => product.reviews.map((review) => ({
    id: String(review._id),
    reviewerName: review.reviewerName || 'Customer',
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt,
    isApproved: review.isApproved !== false,
    productId: product.productId,
    productName: product.name,
  }))).sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt))
  response.json({ data: reviews })
})

export const updateAdminReview = asyncHandler(async (request, response) => {
  const updates = validateAdminReviewUpdate(request.body)
  if (!mongoose.isValidObjectId(request.params.reviewId)) throw new AdminDataError('Review was not found.', 404)
  const product = await Product.findOne({ productId: request.params.productId })
  const review = product?.reviews.id(request.params.reviewId)
  if (!review) throw new AdminDataError('Review was not found.', 404)
  review.isApproved = updates.isApproved
  const approvedReviews = product.reviews.filter((entry) => entry.isApproved !== false)
  product.rating = approvedReviews.length
    ? Math.round((approvedReviews.reduce((sum, entry) => sum + entry.rating, 0) / approvedReviews.length) * 10) / 10
    : 0
  await product.save()
  response.json({ data: {
    id: String(review._id), productId: product.productId, productName: product.name,
    reviewerName: review.reviewerName || 'Customer', rating: review.rating, comment: review.comment,
    createdAt: review.createdAt, isApproved: review.isApproved,
  } })
})

export const deleteAdminReview = asyncHandler(async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.reviewId)) throw new AdminDataError('Review was not found.', 404)
  const product = await Product.findOne({ productId: request.params.productId })
  const review = product?.reviews.id(request.params.reviewId)
  if (!review) throw new AdminDataError('Review was not found.', 404)
  review.deleteOne()
  const approvedReviews = product.reviews.filter((entry) => entry.isApproved !== false)
  product.rating = approvedReviews.length
    ? Math.round((approvedReviews.reduce((sum, entry) => sum + entry.rating, 0) / approvedReviews.length) * 10) / 10
    : 0
  await product.save()
  response.status(204).end()
})

export const getAdminCoupons = asyncHandler(async (_request, response) => {
  const coupons = await Coupon.find().sort({ createdAt: -1 }).limit(500).lean()
  response.json({ data: coupons.map(({ _id, __v, ...coupon }) => ({ ...coupon, id: String(_id) })) })
})

export const createAdminCoupon = asyncHandler(async (request, response) => {
  const coupon = await Coupon.create(validateCouponPayload(request.body))
  response.status(201).json({ data: coupon })
})

export const updateAdminCoupon = asyncHandler(async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.couponId)) throw new AdminDataError('Coupon was not found.', 404)
  const updates = validateCouponPayload(request.body, true)
  if (!Object.keys(updates).length) throw new AdminDataError('Provide at least one coupon field to update.')
  const coupon = await Coupon.findByIdAndUpdate(request.params.couponId, updates, { new: true, runValidators: true })
  if (!coupon) throw new AdminDataError('Coupon was not found.', 404)
  response.json({ data: coupon })
})

export const deleteAdminCoupon = asyncHandler(async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.couponId)) throw new AdminDataError('Coupon was not found.', 404)
  const coupon = await Coupon.findByIdAndDelete(request.params.couponId)
  if (!coupon) throw new AdminDataError('Coupon was not found.', 404)
  response.status(204).end()
})

export const getAdminSettings = asyncHandler(async (_request, response) => {
  const settings = await AdminSettings.findOneAndUpdate({ key: 'store' }, { $setOnInsert: { key: 'store' } }, {
    new: true,
    upsert: true,
    setDefaultsOnInsert: true,
  })
  if (replaceLegacyCampaignImages(settings.campaigns)) await settings.save()
  response.json({ data: settings })
})

export const getStorefrontCampaigns = asyncHandler(async (_request, response) => {
  const settings = await AdminSettings.findOne({ key: 'store' })
  const campaigns = settings?.campaigns ?? defaultCampaigns
  if (settings && replaceLegacyCampaignImages(campaigns)) await settings.save()
  const now = Date.now()
  response.json({ data: campaigns
    .filter((campaign) => campaign.active && (!campaign.startsAt || new Date(campaign.startsAt).getTime() <= now)
      && (!campaign.endsAt || new Date(campaign.endsAt).getTime() >= now))
    .sort((first, second) => first.position - second.position) })
})

function replaceLegacyCampaignImages(campaigns) {
  const defaults = new Map(defaultCampaigns.map((campaign) => [campaign.slug, campaign.imageUrl]))
  let changed = false
  for (const campaign of campaigns) {
    if (/^https?:\/\//i.test(campaign.imageUrl || '') && defaults.has(campaign.slug)) {
      campaign.imageUrl = defaults.get(campaign.slug)
      changed = true
    }
  }
  return changed
}

export const updateAdminSettings = asyncHandler(async (request, response) => {
  const updates = validateAdminSettings(request.body)
  const settings = await AdminSettings.findOneAndUpdate({ key: 'store' }, {
    $set: updates,
    $setOnInsert: { key: 'store' },
  }, { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true })
  response.json({ data: settings })
})