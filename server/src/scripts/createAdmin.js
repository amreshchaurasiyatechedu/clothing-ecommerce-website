import { config as loadEnvironment } from 'dotenv'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import { normalizeIdentifier, validatePassword } from '../auth/authValidation.js'
import { connectDatabase } from '../config/database.js'
import User from '../models/User.js'

loadEnvironment({ path: resolve(dirname(fileURLToPath(import.meta.url)), '../../.env') })

try {
  const name = process.env.INITIAL_ADMIN_NAME?.trim()
  const email = normalizeIdentifier('email', process.env.INITIAL_ADMIN_EMAIL)
  const phone = normalizeIdentifier('phone', process.env.INITIAL_ADMIN_PHONE)
  const password = validatePassword(process.env.INITIAL_ADMIN_PASSWORD)
  if (!name || name.length < 2 || name.length > 120) throw new Error('INITIAL_ADMIN_NAME must be between 2 and 120 characters.')

  await connectDatabase()
  const [emailAccount, phoneAccount] = await Promise.all([
    User.findOne({ email }).select('_id role'),
    User.findOne({ phone }).select('_id role'),
  ])
  const emailMatchesPhoneAccount = emailAccount && phoneAccount && emailAccount._id.equals(phoneAccount._id)
  if (emailMatchesPhoneAccount) {
    throw new Error(`An account already uses the configured email and phone (role: ${emailAccount.role}); no changes were made.`)
  }
  if (emailAccount && phoneAccount) {
    throw new Error('The configured email and phone are already in use by existing accounts; no changes were made.')
  }
  if (emailAccount) throw new Error(`An account already uses the configured email (role: ${emailAccount.role}); no changes were made.`)
  if (phoneAccount) throw new Error(`An account already uses the configured phone number (role: ${phoneAccount.role}); no changes were made.`)

  await User.create({ name, email, phone, password, role: 'admin', emailVerified: true, phoneVerified: true })
  console.log(`Created the initial administrator account for ${email}.`)
} catch (error) {
  console.error(`Could not create administrator: ${error.message}`)
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
}