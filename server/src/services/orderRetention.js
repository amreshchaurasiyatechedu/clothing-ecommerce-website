import Order from '../models/Order.js'

const DEFAULT_ORDER_RETENTION_DAYS = 15
const DAY_MS = 24 * 60 * 60 * 1000
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000

export function getOrderRetentionDays(value = process.env.ORDER_RETENTION_DAYS) {
  if (value === undefined || value === null || value === '') return DEFAULT_ORDER_RETENTION_DAYS
  const days = Number(value)
  if (!Number.isSafeInteger(days) || days < 0) {
    throw new Error('ORDER_RETENTION_DAYS must be a whole number of zero or more; use 0 to disable automatic deletion.')
  }
  return days
}

export function buildOrderRetentionFilter({ now = new Date(), retentionDays = getOrderRetentionDays() } = {}) {
  if (retentionDays === 0) return null
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) throw new TypeError('now must be a valid Date.')
  return {
    deliveredAt: { $lte: new Date(now.getTime() - retentionDays * DAY_MS) },
  }
}

export async function deleteExpiredDeliveredOrders(options = {}) {
  const filter = buildOrderRetentionFilter(options)
  if (!filter) return { deletedCount: 0 }
  return Order.deleteMany(filter)
}

export function startOrderRetentionJob({ retentionDays = getOrderRetentionDays(), intervalMs = CLEANUP_INTERVAL_MS } = {}) {
  if (retentionDays === 0) {
    console.info('Automatic delivered-order deletion is disabled (ORDER_RETENTION_DAYS=0).')
    return null
  }

  const cleanup = async () => {
    try {
      const result = await deleteExpiredDeliveredOrders({ retentionDays })
      if (result.deletedCount) console.info(`Order retention cleanup deleted ${result.deletedCount} delivered order(s).`)
    } catch (error) {
      console.error('Order retention cleanup failed:', error.message)
    }
  }

  void cleanup()
  const timer = setInterval(() => { void cleanup() }, intervalMs)
  timer.unref?.()
  return timer
}