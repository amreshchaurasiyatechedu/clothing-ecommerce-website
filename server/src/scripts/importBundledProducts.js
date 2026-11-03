import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import mongoose from 'mongoose'
import Product from '../models/Product.js'
import { createBundledProductDocuments, createBundledProductUpserts } from '../products/bundledProductImport.js'
import { connectDatabase } from '../config/database.js'

const scriptPath = fileURLToPath(import.meta.url)
const repositoryRoot = resolve(dirname(scriptPath), '..', '..', '..')

async function loadBundledCatalogueModule() {
  const cataloguePath = resolve(repositoryRoot, 'client', 'src', 'data', 'products.js')
  const source = await readFile(cataloguePath, 'utf8')
  const viteBaseExpression = 'import.meta.env.BASE_URL'
  if (!source.includes(viteBaseExpression)) {
    throw new Error('Could not adapt the storefront catalogue for the Node.js import script.')
  }

  const nodeCompatibleSource = source.replaceAll(viteBaseExpression, JSON.stringify('/'))
  const moduleUrl = `data:text/javascript;base64,${Buffer.from(nodeCompatibleSource).toString('base64')}`
  return import(moduleUrl)
}

export async function readBundledCatalogue() {
  const catalogue = await loadBundledCatalogueModule()
  return createBundledProductDocuments(catalogue.products)
}

export async function readBundledProductNameCorrections() {
  const catalogue = await loadBundledCatalogueModule()
  const sourceProducts = [...catalogue.catalogEntries, ...catalogue.mensZipBundle]
  const sourceNames = new Map(sourceProducts.map((product) => [product.id, product.name]))
  return Object.entries(catalogue.productNameCorrections).map(([productId, name]) => ({
    productId,
    expectedName: sourceNames.get(productId),
    name,
  }))
}

export async function readBundledProductNameManualReviewIds() {
  const catalogue = await loadBundledCatalogueModule()
  return catalogue.productNameManualReviewIds
}

async function main() {
  const products = await readBundledCatalogue()
  if (process.argv.includes('--dry-run')) {
    console.log(`Validated ${products.length} bundled products. Inventory will be initialized to zero.`)
    return
  }

  await connectDatabase()
  if (process.argv.includes('--verify')) {
    const existing = await Product.find({ productId: { $in: products.map((product) => product.productId) } })
      .select('productId')
      .lean()
    const existingIds = new Set(existing.map((product) => product.productId))
    const missingIds = products.map((product) => product.productId).filter((productId) => !existingIds.has(productId))
    if (missingIds.length) {
      console.error(`Catalogue verification failed: ${missingIds.length} bundled products are missing: ${missingIds.join(', ')}`)
      process.exitCode = 1
      return
    }
    console.log(`Catalogue verification passed: all ${products.length} bundled product IDs are present in MongoDB.`)
    return
  }

  const result = await Product.bulkWrite(createBundledProductUpserts(products), { ordered: true })
  console.log(`Bundled product import complete: ${result.upsertedCount} added, ${result.matchedCount} already present and left unchanged.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    await main()
  } catch (error) {
    console.error(`Bundled product import failed: ${error.message}`)
    process.exitCode = 1
  } finally {
    await mongoose.disconnect()
  }
}
