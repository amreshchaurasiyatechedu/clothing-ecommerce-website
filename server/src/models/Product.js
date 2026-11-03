import mongoose from 'mongoose'

const { Schema } = mongoose

const reviewSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  reviewerName: { type: String, trim: true, maxlength: 120 },
  rating: { type: Number, min: 1, max: 5, required: true },
  comment: { type: String, trim: true, maxlength: 2000 },
  isApproved: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
}, {
  toJSON: {
    transform(_document, result) {
      delete result.userId
      return result
    },
  },
})

const variantInventorySchema = new Schema({
  size: { type: String, trim: true, required: true, maxlength: 40 },
  color: { type: String, trim: true, required: true, maxlength: 40 },
  stock: { type: Number, default: null, min: 0, validate: (stock) => stock === null || Number.isInteger(stock) },
}, { _id: false })

const productSchema = new Schema({
  productId: { type: String, trim: true, lowercase: true, unique: true, required: true, match: /^[a-z0-9][a-z0-9-]{0,99}$/ },
  slug: { type: String, trim: true, lowercase: true, unique: true, sparse: true, match: /^[a-z0-9][a-z0-9-]{0,99}$/ },
  name: { type: String, trim: true, required: true, maxlength: 160 },
  description: { type: String, trim: true, required: true, maxlength: 10000 },
  category: { type: String, trim: true, required: true, maxlength: 80, index: true },
  subcategory: { type: String, trim: true, default: '', maxlength: 80 },
  fabric: { type: String, trim: true, default: '', maxlength: 120 },
  material: { type: String, trim: true, default: '', maxlength: 120 },
  fit: { type: String, trim: true, enum: ['Slim Fit', 'Regular Fit', 'Relaxed Fit', 'Oversized Fit', 'Loose Fit', 'Skinny Fit', 'Straight Fit', 'Tapered Fit', 'Wide Fit'], default: 'Regular Fit', required: true },
  occasion: { type: [{ type: String, trim: true, maxlength: 80 }], default: [] },
  season: { type: [{ type: String, trim: true, maxlength: 40 }], default: [] },
  brand: { type: String, trim: true, required: true, maxlength: 100, index: true },
  price: { type: Number, required: true, min: 0 },
  discountPrice: { type: Number, default: null, min: 0 },
  discountPercentage: { type: Number, min: 0, max: 100, default: 0 },
  images: { type: [{ type: String, trim: true, maxlength: 2048 }], default: [], validate: { validator: (images) => images.length <= 8, message: 'A product can have up to eight images.' } },
  sizes: { type: [{ type: String, trim: true, maxlength: 40 }], default: [], validate: { validator: (sizes) => sizes.length <= 20, message: 'A product can have up to twenty sizes.' } },
  colors: { type: [{ type: String, trim: true, maxlength: 40 }], default: [], validate: { validator: (colors) => colors.length <= 20, message: 'A product can have up to twenty colors.' } },
  variantInventory: { type: [variantInventorySchema], default: [], validate: { validator: (inventory) => inventory.length <= 400, message: 'A product can have up to 400 size/color stock combinations.' } },
  swatchColors: { type: [{ type: String, trim: true, maxlength: 30 }], default: [] },
  colorFilters: { type: [{ type: String, trim: true, maxlength: 80 }], default: [] },
  fabricFilters: { type: [{ type: String, trim: true, maxlength: 80 }], default: [] },
  occasionFilters: { type: [{ type: String, trim: true, maxlength: 80 }], default: [] },
  stock: { type: Number, required: true, min: 0, validate: Number.isInteger },
  gender: { type: String, enum: ['Men', 'Women', 'Unisex', 'Boys', 'Girls'], default: 'Men', index: true },
  sku: { type: String, trim: true, uppercase: true, maxlength: 80, sparse: true, unique: true },
  barcode: { type: String, trim: true, maxlength: 80, sparse: true, unique: true },
  tags: { type: [{ type: String, trim: true, maxlength: 60 }], default: [] },
  rating: { type: Number, min: 0, max: 5, default: 0 },
  reviewCount: { type: Number, min: 0, default: 0 },
  reviews: { type: [reviewSchema], default: [] },
  isFeatured: { type: Boolean, default: false },
  isBestSeller: { type: Boolean, default: false },
  isNewArrival: { type: Boolean, default: false },
  isTrending: { type: Boolean, default: false },
  isOnSale: { type: Boolean, default: false },
  isClearance: { type: Boolean, default: false },
  isAvailable: { type: Boolean, default: false },
  collectionSlugs: { type: [{ type: String, trim: true, lowercase: true, maxlength: 80 }], default: [] },
  isVisible: { type: Boolean, default: true, index: true },
  isArchived: { type: Boolean, default: false, index: true },
}, {
  timestamps: true,
  toJSON: {
    transform(_document, result) {
      delete result._id
      delete result.__v
      return result
    },
  },
})

productSchema.pre('validate', function createProductId() {
  if (!this.productId && this.name) {
    this.productId = this.name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
  }

  if (this.discountPrice !== null && this.discountPrice !== undefined && this.discountPrice >= this.price) {
    this.invalidate('discountPrice', 'Discount price must be lower than the regular price.')
  }
  if (this.isModified('fabric')) this.material = this.fabric
  else if (this.isModified('material')) this.fabric = this.material
  else if (this.fabric && !this.material) this.material = this.fabric
  else if (this.material && !this.fabric) this.fabric = this.material
  const inventoryChanged = this.isNew
    || this.isModified('stock')
    || this.isModified('sizes')
    || this.isModified('colors')
    || this.isModified('variantInventory')
  if (inventoryChanged && this.variantInventory.length) {
    const validVariants = this.variantInventory.every((variant) => variant
      && typeof variant.size === 'string'
      && typeof variant.color === 'string'
      && (variant.stock === null || (Number.isInteger(variant.stock) && variant.stock >= 0)))
    const expected = validVariants
      ? new Set(this.sizes.flatMap((size) => this.colors.map((color) => `${size}\u0000${color}`)))
      : new Set()
    const actual = validVariants
      ? new Set(this.variantInventory.map(({ size, color }) => `${size}\u0000${color}`))
      : new Set()
    if (!validVariants || expected.size !== this.variantInventory.length || actual.size !== this.variantInventory.length
      || [...expected].some((variant) => !actual.has(variant))) {
      this.invalidate('variantInventory', 'Set stock for every size and color combination, or disable variant inventory.')
    } else {
      this.stock = this.variantInventory.reduce((total, variant) => total + (Number.isInteger(variant.stock) ? variant.stock : 0), 0)
    }
  } else if (inventoryChanged && this.sizes.length && this.colors.length && this.stock > 0) {
    this.invalidate('variantInventory', 'Set stock for every size and color combination before making this product available.')
  }
  const hasDiscount = this.discountPrice !== null && this.discountPrice !== undefined && this.discountPrice < this.price
  this.discountPercentage = hasDiscount && this.price > 0
    ? Math.round((1 - this.discountPrice / this.price) * 100)
    : 0
  if (this.isModified('discountPrice') && !this.isModified('isOnSale')) this.isOnSale = hasDiscount
  else if (hasDiscount) this.isOnSale = true
  const approvedReviews = this.reviews.filter((review) => review.isApproved !== false)
  this.reviewCount = approvedReviews.length
})

productSchema.index({ category: 1, price: 1 })
productSchema.index({ brand: 1, rating: -1 })
productSchema.index({ isFeatured: 1, createdAt: -1 })
productSchema.index({ isBestSeller: 1, createdAt: -1 })
productSchema.index({ isNewArrival: 1, createdAt: -1 })
productSchema.index({ isTrending: 1, createdAt: -1 })
productSchema.index({ name: 'text', description: 'text', brand: 'text', category: 'text', tags: 'text' })

const Product = mongoose.models.Product || mongoose.model('Product', productSchema)

export default Product