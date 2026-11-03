import { config as loadEnvironment } from 'dotenv'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import mongoose from 'mongoose'
import { connectDatabase } from '../config/database.js'
import {
  readBundledProductNameCorrections,
  readBundledProductNameManualReviewIds,
} from './importBundledProducts.js'
import Product from '../models/Product.js'

loadEnvironment({ path: resolve(dirname(fileURLToPath(import.meta.url)), '../../.env') })

async function correctProductNames() {
  const corrections = await readBundledProductNameCorrections()
  const manualReviewIds = await readBundledProductNameManualReviewIds()
  const applyChanges = process.argv.includes('--apply')
  const checkDatabase = process.argv.includes('--check') || applyChanges

  let updated = 0
  let alreadyCorrect = 0
  let ready = 0
  const skipped = []

  if (!checkDatabase) {
    console.log(`Preview: ${corrections.length} bundled product names have approved corrections.`)
    for (const correction of corrections) {
      console.log(`${correction.productId}: "${correction.expectedName}" -> "${correction.name}"`)
    }
    console.log(`Manual image review required for ${manualReviewIds.length} products with shared primary images: ${manualReviewIds.join(', ')}`)
    console.log('No database changes made. Pass --apply to update only records whose current name matches the bundled source name.')
    return
  }

  await connectDatabase()
  console.log(`Checking MongoDB database "${mongoose.connection.name}".`)
  const existingProducts = await Product.find({
    productId: { $in: corrections.map(({ productId }) => productId) },
  }).select('productId name').lean()
  const namesById = new Map(existingProducts.map((product) => [product.productId, product.name]))

  for (const correction of corrections) {
    const currentName = namesById.get(correction.productId)
    if (!correction.expectedName || !currentName) {
      skipped.push(correction.productId)
      continue
    }

    if (currentName === correction.name) {
      alreadyCorrect += 1
      continue
    }

    if (currentName !== correction.expectedName) {
      skipped.push(correction.productId)
      continue
    }

    if (!applyChanges) {
      ready += 1
      continue
    }

    const result = await Product.collection.updateOne({
      productId: correction.productId,
      name: correction.expectedName,
    }, { $set: { name: correction.name } })

    if (result.modifiedCount === 1) {
      updated += 1
      continue
    }

    const existing = await Product.findOne({ productId: correction.productId }).select('name').lean()
    if (existing?.name === correction.name) alreadyCorrect += 1
    else skipped.push(correction.productId)
  }

  if (!applyChanges) console.log(`Database check complete: ${ready} safe to update, ${alreadyCorrect} already correct, ${skipped.length} missing or changed and protected. Pass --apply to update safe records.`)
  else console.log(`Product name correction complete: ${updated} updated, ${alreadyCorrect} already correct, ${skipped.length} missing or changed and protected.`)
  if (skipped.length) console.warn(`Review skipped products before retrying: ${skipped.join(', ')}`)
  console.log(`Manual image review required for ${manualReviewIds.length} products with shared primary images: ${manualReviewIds.join(', ')}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    await correctProductNames()
  } catch (error) {
    console.error(`Product name correction failed: ${error.message}`)
    process.exitCode = 1
  } finally {
    await mongoose.disconnect()
  }
}
