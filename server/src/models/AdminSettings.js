import mongoose from 'mongoose'

const { Schema } = mongoose
const configuredDeliveryDays = Number(process.env.EXPECTED_DELIVERY_DAYS)
const defaultDeliveryDays = Number.isInteger(configuredDeliveryDays) && configuredDeliveryDays >= 1 && configuredDeliveryDays <= 30
  ? configuredDeliveryDays
  : 5

export const defaultCampaigns = [
  { slug: 'diwali', title: 'Diwali', eyebrow: 'Festival edit', description: 'Light up celebrations with breathable kurtas and considered festive layers.', imageUrl: '/clothing-images/clothing-078.jpg', href: '/shop?occasion=Diwali', active: false, position: 0 },
  { slug: 'eid', title: 'Eid', eyebrow: 'Made for gathering', description: 'Easy Indian silhouettes for the moments shared around the table.', imageUrl: '/clothing-images/clothing-088.jpg', href: '/shop?occasion=Eid', active: false, position: 1 },
  { slug: 'holi', title: 'Holi', eyebrow: 'Color, in good company', description: 'Light cottons and relaxed pieces for a day outdoors with friends.', imageUrl: '/clothing-images/clothing-066.jpg', href: '/shop?occasion=Festival', active: false, position: 2 },
  { slug: 'navratri', title: 'Navratri', eyebrow: 'Festival edit', description: 'Comfortable fits for long evenings, music, and family celebrations.', imageUrl: '/clothing-images/clothing-087.jpg', href: '/shop?occasion=Navratri', active: false, position: 3 },
  { slug: 'independence-day', title: 'Independence Day', eyebrow: 'A little national color', description: 'Everyday pieces in the colors that bring us together.', imageUrl: '/clothing-images/clothing-014.jpg', href: '/shop?color=Royal%20Blue', active: false, position: 4 },
  { slug: 'republic-day', title: 'Republic Day', eyebrow: 'A little national color', description: 'Easy layers and considered color for the long weekend.', imageUrl: '/clothing-images/clothing-080.jpg', href: '/shop?color=White', active: false, position: 5 },
  { slug: 'wedding-season', title: 'Wedding Season', eyebrow: 'For the big day', description: 'Sherwanis, bandhgala layers, and polished guest dressing.', imageUrl: '/clothing-images/clothing-078.jpg', href: '/shop?collection=wedding', active: false, position: 6 },
  { slug: 'summer-sale', title: 'Summer Sale', eyebrow: 'Light layers, lighter prices', description: 'Breathable cotton and linen for the warm-weather rotation.', imageUrl: '/clothing-images/clothing-084.jpg', href: '/shop?season=Summer', active: false, position: 7 },
  { slug: 'monsoon-collection', title: 'Monsoon Collection', eyebrow: 'Ready for changing skies', description: 'Quick-dry layers and easy pieces for unpredictable showers.', imageUrl: '/clothing-images/clothing-055.jpg', href: '/shop?season=Monsoon', active: false, position: 8 },
  { slug: 'winter-collection', title: 'Winter Collection', eyebrow: 'Made for cool mornings', description: 'Soft fleece, warm layers, and everyday winter pieces.', imageUrl: '/clothing-images/clothing-062.jpg', href: '/shop?collection=winter', active: false, position: 9 },
  { slug: 'end-of-season-sale', title: 'End of Season Sale', eyebrow: 'Last sizes, clear prices', description: 'Find end-of-season pieces before they leave the rotation.', imageUrl: '/clothing-images/clothing-049.jpg', href: '/shop?deal=clearance-sale', active: false, position: 10 },
  { slug: 'new-year-sale', title: 'New Year Sale', eyebrow: 'A fresh start', description: 'Start the year with useful pieces at considered prices.', imageUrl: '/clothing-images/clothing-076.jpg', href: '/shop?deal=flat-30', active: false, position: 11 },
]

const campaignSchema = new Schema({
  slug: { type: String, required: true, trim: true },
  title: { type: String, required: true, trim: true, maxlength: 80 },
  eyebrow: { type: String, default: '', trim: true, maxlength: 80 },
  description: { type: String, default: '', trim: true, maxlength: 240 },
  imageUrl: { type: String, default: '', trim: true, maxlength: 2048 },
  href: { type: String, required: true, trim: true, maxlength: 512 },
  active: { type: Boolean, default: false },
  position: { type: Number, default: 0, min: 0, max: 100, validate: Number.isInteger },
  startsAt: { type: Date, default: null },
  endsAt: { type: Date, default: null },
}, { _id: false })

const adminSettingsSchema = new Schema({
  key: { type: String, default: 'store', unique: true, immutable: true },
  lowStockThreshold: { type: Number, default: 5, min: 0, max: 100, validate: Number.isInteger },
  expectedDeliveryDays: { type: Number, default: defaultDeliveryDays, min: 1, max: 30, validate: Number.isInteger },
  campaigns: { type: [campaignSchema], default: () => defaultCampaigns.map((campaign) => ({ ...campaign })) },
}, { timestamps: true })

const AdminSettings = mongoose.models.AdminSettings || mongoose.model('AdminSettings', adminSettingsSchema)

export default AdminSettings