import { mkdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import multer from 'multer'

export const productImageDirectory = resolve(process.env.PRODUCT_UPLOAD_DIR || 'uploads/products')

const allowedTypes = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
])

const storage = multer.diskStorage({
  destination(_request, _file, callback) {
    mkdir(productImageDirectory, { recursive: true }).then(() => callback(null, productImageDirectory), callback)
  },
  filename(_request, file, callback) {
    callback(null, `${randomUUID()}${allowedTypes.get(file.mimetype)}`)
  },
})

export const uploadProductImages = multer({
  storage,
  limits: { files: 8, fileSize: 5 * 1024 * 1024 },
  fileFilter(_request, file, callback) {
    if (!allowedTypes.has(file.mimetype)) {
      const error = new Error('Images must be JPEG, PNG, WebP, or GIF files.')
      error.statusCode = 400
      return callback(error)
    }
    return callback(null, true)
  },
}).array('images', 8)