import mongoose from 'mongoose'
import { createHash } from 'node:crypto'

const orderNotificationSchema = new mongoose.Schema({
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
  orderNumber: { type: String, required: true, trim: true, index: true },
  eventKey: { type: String, required: true, trim: true },
  event: {
    type: String,
    required: true,
    enum: [
      'order_confirmation', 'payment_confirmation', 'order_processing', 'order_shipped',
      'out_for_delivery', 'order_delivered', 'order_cancelled', 'refund_initiated',
    ],
  },
  channel: { type: String, required: true, enum: ['email', 'sms', 'whatsapp'] },
  recipient: { type: String, required: true, trim: true },
  payload: { type: mongoose.Schema.Types.Mixed, required: true },
  status: { type: String, enum: ['queued', 'processing', 'sent', 'failed'], default: 'queued', index: true },
  attempts: { type: Number, min: 0, default: 0 },
  nextAttemptAt: { type: Date, default: Date.now, index: true },
  leaseUntil: { type: Date, default: null },
  sentAt: { type: Date, default: null },
  lastError: { type: String, default: '' },
}, { timestamps: true })

orderNotificationSchema.index({ order: 1, eventKey: 1, channel: 1 }, { unique: true })
orderNotificationSchema.index({ status: 1, nextAttemptAt: 1, leaseUntil: 1 })

const OrderNotification = mongoose.models.OrderNotification
  || mongoose.model('OrderNotification', orderNotificationSchema)

export default OrderNotification
