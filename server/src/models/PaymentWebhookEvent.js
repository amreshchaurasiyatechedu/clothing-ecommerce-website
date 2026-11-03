import mongoose from 'mongoose'

const paymentWebhookEventSchema = new mongoose.Schema({
  _id: { type: String, required: true, trim: true, maxlength: 200 },
  eventType: { type: String, required: true, trim: true, maxlength: 100 },
  paymentId: { type: String, trim: true, default: '' },
  orderNumber: { type: String, trim: true, default: '' },
  status: { type: String, enum: ['processed', 'ignored', 'review_required'], required: true },
  reason: { type: String, trim: true, maxlength: 240, default: '' },
}, { timestamps: true })

const PaymentWebhookEvent = mongoose.models.PaymentWebhookEvent
  || mongoose.model('PaymentWebhookEvent', paymentWebhookEventSchema)

export default PaymentWebhookEvent
