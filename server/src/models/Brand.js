import mongoose from 'mongoose'

const { Schema } = mongoose

export const brandCategories = ['In-house brand', 'Premium', 'Budget', 'Sports', 'Casual', 'Formal', 'Other']

const brandSchema = new Schema({
  name: { type: String, trim: true, required: true, maxlength: 100 },
  normalizedName: { type: String, trim: true, lowercase: true, required: true, unique: true },
  category: { type: String, enum: brandCategories, default: 'Other', required: true },
  description: { type: String, trim: true, default: '', maxlength: 500 },
  isActive: { type: Boolean, default: true, index: true },
}, {
  timestamps: true,
  toJSON: {
    transform(_document, result) {
      result.id = String(result._id)
      delete result._id
      delete result.__v
      delete result.normalizedName
      return result
    },
  },
})

brandSchema.pre('validate', function normalizeBrandName() {
  if (this.name) this.normalizedName = this.name.trim().toLowerCase()
})

const Brand = mongoose.models.Brand || mongoose.model('Brand', brandSchema)

export default Brand