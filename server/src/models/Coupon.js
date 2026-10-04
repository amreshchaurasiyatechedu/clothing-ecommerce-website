import mongoose from 'mongoose'

const { Schema } = mongoose

const couponSchema = new Schema({
  code: { type: String, required: true, unique: true, trim: true, uppercase: true, maxlength: 32, match: /^[A-Z0-9_-]+$/ },
  discountType: { type: String, required: true, enum: ['percentage', 'fixed'] },
  discountValue: { type: Number, required: true, min: 0.01 },
  minimumOrder: { type: Number, min: 0, default: 0 },
  startsAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, default: null },
  usageLimit: { type: Number, min: 1, default: null, validate: Number.isInteger },
  usageCount: { type: Number, min: 0, default: 0, validate: Number.isInteger },
  active: { type: Boolean, default: true },
}, { timestamps: true })

couponSchema.pre('validate', function validateCouponDates() {
  if (this.discountType === 'percentage' && this.discountValue > 100) {
    this.invalidate('discountValue', 'Percentage discounts cannot exceed 100.')
  }
  if (this.startsAt && this.expiresAt && this.expiresAt <= this.startsAt) {
    this.invalidate('expiresAt', 'Expiry must be later than the start date.')
  }
})

const Coupon = mongoose.models.Coupon || mongoose.model('Coupon', couponSchema)

export default Coupon