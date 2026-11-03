import { config as loadEnvironment } from 'dotenv'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

loadEnvironment({ path: resolve(dirname(fileURLToPath(import.meta.url)), '../.env') })

const [
  { default: app },
  { connectDatabase },
  { getOrderRetentionDays, startOrderRetentionJob },
  { startOrderNotificationWorker },
  { startExpiredPaymentCleanupJob },
] = await Promise.all([
  import('./app.js'),
  import('./config/database.js'),
  import('./services/orderRetention.js'),
  import('./services/orderNotificationQueue.js'),
  import('./controllers/checkoutController.js'),
])

try {
  const port = Number(process.env.PORT) || 5000
  const orderRetentionDays = getOrderRetentionDays()
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters.')
  }
  if (!process.env.OTP_PEPPER || process.env.OTP_PEPPER.length < 32) {
    throw new Error('OTP_PEPPER must contain at least 32 characters.')
  }
  if (process.env.JWT_SECRET === process.env.OTP_PEPPER) {
    throw new Error('JWT_SECRET and OTP_PEPPER must be different secrets.')
  }
  await connectDatabase()
  startOrderRetentionJob({ retentionDays: orderRetentionDays })
  startExpiredPaymentCleanupJob()
  startOrderNotificationWorker()
  app.listen(port, () => console.log(`Product API listening on port ${port}.`))
} catch (error) {
  console.error(`Could not start the API: ${error.message}`)
  process.exit(1)
}