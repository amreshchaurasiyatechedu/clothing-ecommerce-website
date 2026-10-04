import cors from 'cors'
import cookieParser from 'cookie-parser'
import express from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import adminRoutes from './routes/adminRoutes.js'
import { getStorefrontCategories } from './controllers/categoryController.js'
import { getStorefrontCampaigns } from './controllers/adminController.js'
import authRoutes from './routes/authRoutes.js'
import cartRoutes from './routes/cartRoutes.js'
import checkoutRoutes from './routes/checkoutRoutes.js'
import deliveryRoutes from './routes/deliveryRoutes.js'
import productRoutes from './routes/productRoutes.js'
import userRoutes from './routes/userRoutes.js'
import { errorHandler, notFound } from './middleware/errorHandler.js'
import { sanitizeMongoInput } from './middleware/sanitizeMongoInput.js'
import { getAllowedOrigins } from './config/origins.js'
import { productImageDirectory } from './middleware/productImageUpload.js'

const app = express()
const allowedOrigins = getAllowedOrigins()
const apiRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many API requests. Try again later.' },
  skip: (request) => request.path === '/health',
})

app.set('trust proxy', 1)
app.use(helmet())
app.use(cors({
  credentials: true,
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true)
    return callback(new Error('Origin is not allowed by CORS.'))
  },
}))
app.use('/api/v1', apiRateLimit)
app.use(express.json({ limit: '1mb' }))
app.use('/uploads/products', express.static(productImageDirectory, { immutable: true, maxAge: '1y' }))
app.use(cookieParser())
app.use('/api/v1', sanitizeMongoInput)

app.get('/api/v1/health', (_request, response) => response.json({ status: 'ok' }))
app.get('/api/v1/campaigns', getStorefrontCampaigns)
app.get('/api/v1/categories', getStorefrontCategories)
app.use('/api/v1/auth', authRoutes)
app.use('/api/v1/admin', adminRoutes)
app.use('/api/v1/cart', cartRoutes)
app.use('/api/v1/checkout', checkoutRoutes)
app.use('/api/v1/delivery', deliveryRoutes)
app.use('/api/v1/users', userRoutes)
app.use('/api/v1/products', productRoutes)
app.use(notFound)
app.use(errorHandler)

export default app