import 'dotenv/config'
import app from './app.js'
import { connectDatabase } from './config/database.js'
import { getOrderRetentionDays, startOrderRetentionJob } from './services/orderRetention.js'

const port = Number(process.env.PORT) || 5000

try {
  const orderRetentionDays = getOrderRetentionDays()
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters.')
  }
  if (!process.env.OTP_PEPPER || process.env.OTP_PEPPER.length < 32) {
    throw new Error('OTP_PEPPER must contain at least 32 characters.')
  }
  await connectDatabase()
  startOrderRetentionJob({ retentionDays: orderRetentionDays })
  app.listen(port, () => console.log(`Product API listening on port ${port}.`))
} catch (error) {
  console.error(`Could not start the API: ${error.message}`)
  process.exit(1)
}