import mongoose from 'mongoose'

const { Schema } = mongoose

const defaultCategoryData = [
  { name: 'Shirts', menuLabel: 'Shirts', subcategories: ['Formal Shirts', 'Casual Shirts', 'Checked Shirts', 'Printed Shirts', 'Linen Shirts'] },
  { name: 'T-Shirts', menuLabel: 'T-Shirts', subcategories: ['Basic T-Shirts', 'Printed T-Shirts', 'Oversized T-Shirts', 'Polo T-Shirts', 'Graphic T-Shirts'] },
  { name: 'Jeans', menuLabel: 'Jeans', subcategories: ['Slim Fit Jeans', 'Straight Fit Jeans', 'Baggy Jeans', 'Cargo Jeans'] },
  { name: 'Trousers & Pants', menuLabel: 'Trousers', subcategories: ['Formal Trousers', 'Chinos', 'Cargo Pants', 'Joggers', 'Linen Pants'] },
  { name: 'Hoodies & Sweatshirts', menuLabel: 'Hoodies', subcategories: ['Pullover Hoodies', 'Zip-Up Hoodies', 'Oversized Hoodies', 'Sweatshirts'] },
  { name: 'Jackets', menuLabel: 'Jackets', subcategories: ['Denim Jackets', 'Bomber Jackets', 'Blazers', 'Windcheaters'] },
  { name: 'Shorts', menuLabel: 'Shorts', subcategories: ['Casual Shorts', 'Cargo Shorts', 'Sports Shorts'] },
  { name: 'Activewear & Sportswear', menuLabel: 'Activewear', subcategories: ['Gym T-Shirts', 'Track Pants', 'Joggers', 'Running T-Shirts'] },
  { name: 'Indian Wear', menuLabel: 'Indian Wear', subcategories: ['Kurta', 'Sherwani', 'Nehru Jackets', 'Indo-Western'] },
  { name: 'Shoes', menuLabel: 'Footwear', subcategories: ['Sneakers', 'Casual Shoes', 'Formal Shoes', 'Loafers', 'Sandals', 'Slippers', 'Boots'] },
  { name: 'Accessories', menuLabel: 'Accessories', subcategories: ['Belts', 'Wallets', 'Watches', 'Sunglasses', 'Caps', 'Hats', 'Backpacks', 'Sling Bags', 'Socks', 'Ties', 'Pocket Squares'] },
  { name: 'Innerwear & Loungewear', menuLabel: 'Innerwear & Loungewear', inNavigation: false, subcategories: ['Vests', 'Briefs', 'Boxers', 'Trunks', 'Lounge Pants', 'Pajamas'] },
]

const subcategorySchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 100 },
  isActive: { type: Boolean, default: true },
  position: { type: Number, default: 0, min: 0, max: 1000, validate: Number.isInteger },
}, { timestamps: true })

const categorySchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 80, unique: true },
  slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 100, unique: true },
  menuLabel: { type: String, trim: true, default: '', maxlength: 80 },
  description: { type: String, trim: true, default: '', maxlength: 500 },
  imageUrl: { type: String, trim: true, default: '', maxlength: 2048 },
  bannerUrl: { type: String, trim: true, default: '', maxlength: 2048 },
  isActive: { type: Boolean, default: true, index: true },
  inNavigation: { type: Boolean, default: true },
  position: { type: Number, default: 0, min: 0, max: 1000, validate: Number.isInteger },
  subcategories: { type: [subcategorySchema], default: [] },
}, { timestamps: true })

categorySchema.pre('validate', function generateSlugs() {
  if (this.name && (!this.slug || this.isModified('name'))) this.slug = this.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  for (const subcategory of this.subcategories) {
    if (subcategory.name && (!subcategory.slug || subcategory.isModified('name'))) subcategory.slug = subcategory.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  }
})

const Category = mongoose.models.Category || mongoose.model('Category', categorySchema)
let categorySeedPromise

export async function ensureDefaultCategories() {
  if (!categorySeedPromise) {
    categorySeedPromise = Promise.all(defaultCategoryData.map((category, position) => Category.findOneAndUpdate({ slug: category.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') }, {
      $setOnInsert: {
        ...category,
        position,
        slug: category.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
        subcategories: category.subcategories.map((name, subPosition) => ({ name, position: subPosition, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') })),
      },
    }, { upsert: true, setDefaultsOnInsert: true }))).catch((error) => {
      categorySeedPromise = null
      throw error
    })
  }
  await categorySeedPromise
  return Category
}

export { defaultCategoryData }
export default Category