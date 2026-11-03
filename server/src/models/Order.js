import mongoose from 'mongoose'

const { Schema } = mongoose

const orderItemSchema = new Schema({
  productId: { type: String, required: true, trim: true },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  image: { type: String, trim: true, default: '' },
  size: { type: String, trim: true, default: 'One size' },
  color: { type: String, trim: true, default: '' },
  quantity: { type: Number, required: true, min: 1, validate: Number.isInteger },
  unitPrice: { type: Number, required: true, min: 0 },
  inventoryTracked: { type: Boolean, default: true },
}, {
  toJSON: {
    transform(_document, result) {
      delete result.inventoryTracked
      return result
    },
  },
})

const orderAddressSchema = new Schema({
  fullName: { type: String, required: true, trim: true, maxlength: 120 },
  phone: { type: String, required: true, trim: true, maxlength: 20 },
  houseBuilding: { type: String, required: true, trim: true, maxlength: 160 },
  street: { type: String, required: true, trim: true, maxlength: 160 },
  city: { type: String, required: true, trim: true, maxlength: 80 },
  state: { type: String, required: true, trim: true, maxlength: 80 },
  pincode: { type: String, required: true, trim: true, maxlength: 16 },
  country: { type: String, required: true, trim: true, maxlength: 80 },
}, { _id: false })

const orderSchema = new Schema({
  orderNumber: { type: String, required: true, unique: true, trim: true, index: true, alias: 'orderId' },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true, alias: 'userId' },
  items: { type: [orderItemSchema], required: true, validate: (items) => items.length > 0, alias: 'products' },
  shippingAddress: { type: orderAddressSchema, required: true },
  subtotal: { type: Number, required: true, min: 0 },
  discount: { type: Number, required: true, min: 0, default: 0 },
  shipping: { type: Number, required: true, min: 0, default: 0, alias: 'shippingCharge' },
  total: { type: Number, required: true, min: 0, alias: 'totalAmount' },
  status: {
    type: String,
    enum: ['pending', 'pending_payment', 'confirmed', 'paid', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'returned', 'refunded'],
    default: 'pending_payment',
    index: true,
    alias: 'orderStatus',
  },
  paymentStatus: { type: String, enum: ['pending', 'paid', 'failed', 'refunded'], default: 'pending' },
  paymentMethod: { type: String, enum: ['razorpay', 'upi', 'google_pay', 'cod'], required: true },
  paymentGatewayOrderId: { type: String, trim: true, default: '' },
  paymentId: { type: String, trim: true, default: '' },
  currency: { type: String, trim: true, uppercase: true, default: 'INR' },
  paymentExpiresAt: { type: Date, default: null, index: true },
  estimatedDeliveryAt: { type: Date, default: null },
  deliveredAt: { type: Date, default: null },
  carrier: { type: String, trim: true, maxlength: 80, default: '' },
  trackingNumber: { type: String, trim: true, default: '' },
  trackingUrl: { type: String, trim: true, maxlength: 2048, default: '' },
}, {
  timestamps: true,
  toJSON: {
    transform(_document, result) {
      result.id = String(result._id)
      result.orderId = result.orderNumber
      result.products = result.items
      result.orderStatus = result.status
      result.shippingCharge = result.shipping
      result.totalAmount = result.total
      delete result._id
      delete result.__v
      delete result.user
      delete result.userId
      return result
    },
  },
})

orderSchema.index({ user: 1, createdAt: -1 })
orderSchema.index({ status: 1, deliveredAt: 1 })

const Order = mongoose.models.Order || mongoose.model('Order', orderSchema)

export default Order