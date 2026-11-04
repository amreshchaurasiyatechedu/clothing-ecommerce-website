import mongoose from 'mongoose'

const { Schema } = mongoose

const cartItemSchema = new Schema({
  productId: { type: String, required: true, trim: true },
  size: { type: String, default: '', trim: true, maxlength: 40 },
  color: { type: String, default: '', trim: true, maxlength: 40 },
  quantity: { type: Number, required: true, min: 1, validate: Number.isInteger },
}, { timestamps: true })

const cartSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  items: { type: [cartItemSchema], default: [] },
  lastGuestCartMigrationId: { type: String, default: null, maxlength: 100 },
}, { timestamps: true })

const Cart = mongoose.models.Cart || mongoose.model('Cart', cartSchema)

export default Cart