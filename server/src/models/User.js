import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'

const { Schema } = mongoose

const addressSchema = new Schema({
  label: { type: String, trim: true, maxlength: 40, default: '' },
  fullName: { type: String, trim: true, maxlength: 120, default: '' },
  phone: { type: String, trim: true, maxlength: 20, default: '' },
  houseBuilding: { type: String, trim: true, required: true, maxlength: 160 },
  street: { type: String, trim: true, required: true, maxlength: 160 },
  city: { type: String, trim: true, required: true, maxlength: 80 },
  state: { type: String, trim: true, required: true, maxlength: 80 },
  pincode: { type: String, trim: true, required: true, maxlength: 16 },
  country: { type: String, trim: true, required: true, maxlength: 80 },
  isDefault: { type: Boolean, default: false },
})

const userSchema = new Schema({
  name: { type: String, trim: true, maxlength: 120 },
  email: { type: String, trim: true, lowercase: true, unique: true, sparse: true, maxlength: 254 },
  phone: { type: String, trim: true, unique: true, sparse: true, maxlength: 16 },
  password: { type: String, required: true, select: false, minlength: 12, maxlength: 128 },
  profileImage: { type: String, trim: true, default: '', maxlength: 2048 },
  addresses: { type: [addressSchema], default: [] },
  wishlist: { type: [String], default: [] },
  role: { type: String, enum: ['user', 'admin'], default: 'user', immutable: true },
  emailVerified: { type: Boolean, default: false },
  phoneVerified: { type: Boolean, default: false },
  whatsappOptIn: { type: Boolean, default: false },
  tokenVersion: { type: Number, default: 0, select: false },
}, {
  timestamps: true,
  toJSON: {
    transform(_document, result) {
      result.id = String(result._id)
      delete result._id
      delete result.__v
      delete result.password
      delete result.tokenVersion
      return result
    },
  },
})

export async function hashPassword(password) {
  return bcrypt.hash(password, 12)
}

userSchema.pre('save', async function hashPasswordBeforeSave() {
  if (!this.isModified('password')) return
  this.password = await hashPassword(this.password)
})

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password)
}

const User = mongoose.models.User || mongoose.model('User', userSchema)

export default User