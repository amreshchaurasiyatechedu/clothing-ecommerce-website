import 'dotenv/config'
import mongoose from 'mongoose'
import { normalizeIdentifier, validatePassword } from '../auth/authValidation.js'
import { connectDatabase } from '../config/database.js'
import User from '../models/User.js'

try {
  const name = process.env.INITIAL_ADMIN_NAME?.trim()
  const email = normalizeIdentifier('email', process.env.INITIAL_ADMIN_EMAIL)
  const phone = normalizeIdentifier('phone', process.env.INITIAL_ADMIN_PHONE)
  const password = validatePassword(process.env.INITIAL_ADMIN_PASSWORD)
  if (!name || name.length > 120) throw new Error('INITIAL_ADMIN_NAME must be between 1 and 120 characters.')

  await connectDatabase()
  const existing = await User.findOne({ $or: [{ email }, { phone }] }).select('_id')
  if (existing) throw new Error('An account already uses that email or phone; no changes were made.')

  await User.create({ name, email, phone, password, role: 'admin', emailVerified: true, phoneVerified: true })
  console.log(`Created the initial administrator account for ${email}.`)
} catch (error) {
  console.error(`Could not create administrator: ${error.message}`)
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
}