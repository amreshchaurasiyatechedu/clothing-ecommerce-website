import 'dotenv/config'
import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import Product from '../models/Product.js'
import { connectDatabase } from '../config/database.js'
import { buildProductCategoryAudit } from '../products/productCategoryCorrections.js'

const primaryCategories = ['Shirts', 'T-Shirts', 'Jeans', 'Trousers & Pants', 'Hoodies & Sweatshirts', 'Jackets']
const args = process.argv.slice(2)

function describeProduct(product) {
  const image = product.images?.[0] || '(no image)'
  const description = String(product.description || '').replace(/\s+/g, ' ').slice(0, 130)
  return `${product.productId} | ${product.name} | ${product.category} / ${product.subcategory || '(no subcategory)'} | ${image} | ${description}`
}

function printReport(products, audit, { dryRun }) {
  console.log(`Audited ${products.length} MongoDB products.`)
  console.log(`Proposed category/subcategory corrections: ${audit.changes.length}`)
  console.log(`Manual category review required: ${audit.manualReview.length}`)
  console.log(dryRun
    ? '\nProposed corrections (dry-run; no records changed):'
    : '\nProposed corrections (full backup will be written before updates):')

  for (const change of audit.changes) {
    const product = products.find((item) => item.productId === change.productId)
    console.log(`[CORRECT] ${describeProduct(product)} -> ${change.after.category} / ${change.after.subcategory}`)
  }

  for (const item of audit.manualReview) {
    const product = products.find((entry) => entry.productId === item.productId)
    console.log(`[MANUAL] ${describeProduct(product)} | ${item.reason}`)
  }

  for (const product of audit.unchanged) {
    console.log(`[KEEP] ${describeProduct(product)}`)
  }
}

async function printCategoryCounts() {
  const grouped = await Product.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }, { $sort: { _id: 1 } }])
  const counts = new Map(grouped.map(({ _id, count }) => [_id, count]))
  console.log('\nProduct counts by category:')
  for (const category of primaryCategories) console.log(`${category}: ${counts.get(category) ?? 0}`)
  for (const { _id, count } of grouped) {
    if (!primaryCategories.includes(_id)) console.log(`${_id}: ${count}`)
  }
}

async function applyCorrections(products, changes) {
  const migrationId = randomUUID()
  const backup = {
    _id: migrationId,
    createdAt: new Date(),
    status: 'backup-created',
    productCount: products.length,
    changes: changes.map((change) => {
      const before = products.find((product) => product.productId === change.productId)
      return {
        productId: before.productId,
        documentId: before._id,
        before,
        after: change.after,
      }
    }),
  }
  const migrationCollection = mongoose.connection.collection('productcategorymigrations')
  await migrationCollection.insertOne(backup)
  console.log(`Full product snapshots backed up before updates. Migration ID: ${migrationId}`)

  const applied = []
  try {
    for (const entry of backup.changes) {
      const result = await Product.collection.updateOne(
        { _id: entry.documentId, category: entry.before.category, subcategory: entry.before.subcategory },
        { $set: { category: entry.after.category, subcategory: entry.after.subcategory } },
      )
      if (result.modifiedCount !== 1) {
        throw new Error(`Concurrent change detected for ${entry.productId}; no overwrite was attempted.`)
      }
      applied.push(entry)
    }

    const verified = await Product.find({ _id: { $in: backup.changes.map(({ documentId }) => documentId) } })
      .select('productId category subcategory')
      .lean()
    const byId = new Map(verified.map((product) => [product.productId, product]))
    const failures = backup.changes.filter((entry) => {
      const product = byId.get(entry.productId)
      return product?.category !== entry.after.category || product?.subcategory !== entry.after.subcategory
    })
    if (failures.length) throw new Error(`Post-update verification failed for: ${failures.map(({ productId }) => productId).join(', ')}.`)

    await migrationCollection.updateOne({ _id: migrationId }, { $set: { status: 'applied', appliedAt: new Date() } })
    console.log(`Verified ${verified.length} updated MongoDB products. To roll back: npm run products:categories -- --rollback ${migrationId}`)
    await printCategoryCounts()
  } catch (error) {
    const rollbackErrors = []
    for (const entry of applied.reverse()) {
      try {
        const result = await Product.collection.updateOne(
          { _id: entry.documentId, category: entry.after.category, subcategory: entry.after.subcategory },
          { $set: { category: entry.before.category, subcategory: entry.before.subcategory } },
        )
        if (result.modifiedCount !== 1) rollbackErrors.push(entry.productId)
      } catch {
        rollbackErrors.push(entry.productId)
      }
    }
    await migrationCollection.updateOne({ _id: migrationId }, {
      $set: { status: rollbackErrors.length ? 'apply-failed-rollback-incomplete' : 'apply-failed-rolled-back', failedAt: new Date(), rollbackErrors },
    })
    if (rollbackErrors.length) {
      throw new Error(`${error.message} Automatic rollback could not restore: ${rollbackErrors.join(', ')}. Backup ID: ${migrationId}`)
    }
    throw error
  }
}

async function rollbackMigration(migrationId) {
  if (!migrationId) throw new Error('Provide a migration ID with --rollback.')
  const migrationCollection = mongoose.connection.collection('productcategorymigrations')
  const migration = await migrationCollection.findOne({ _id: migrationId })
  if (!migration) throw new Error(`No category migration backup exists with ID ${migrationId}.`)
  if (migration.status !== 'applied') throw new Error(`Migration ${migrationId} cannot be rolled back from status "${migration.status}".`)

  const conflicts = []
  for (const entry of migration.changes) {
    const result = await Product.collection.updateOne(
      { _id: entry.documentId, category: entry.after.category, subcategory: entry.after.subcategory },
      { $set: { category: entry.before.category, subcategory: entry.before.subcategory } },
    )
    if (result.modifiedCount !== 1) conflicts.push(entry.productId)
  }

  await migrationCollection.updateOne({ _id: migrationId }, {
    $set: { status: conflicts.length ? 'rollback-conflicts' : 'rolled-back', rolledBackAt: new Date(), rollbackConflicts: conflicts },
  })
  if (conflicts.length) throw new Error(`Rollback preserved concurrent edits; these products need review: ${conflicts.join(', ')}.`)

  console.log(`Restored category and subcategory fields for ${migration.changes.length} products from migration ${migrationId}.`)
  await printCategoryCounts()
}

async function main() {
  await connectDatabase()
  if (args[0] === '--rollback') {
    await rollbackMigration(args[1])
    return
  }
  if (args.length && args[0] !== '--apply' && args[0] !== '--dry-run') {
    throw new Error('Use --dry-run, --apply, or --rollback <migration-id>.')
  }

  const products = await Product.find({}).lean()
  const audit = buildProductCategoryAudit(products)
  printReport(products, audit, { dryRun: args[0] !== '--apply' })
  if (args[0] === '--apply') {
    if (!audit.changes.length) {
      console.log('No category changes are required.')
      return
    }
    await applyCorrections(products, audit.changes)
  } else {
    console.log('\nDry-run complete. No database records were changed. Review the report, then run with --apply.')
  }
}

main()
  .catch((error) => {
    console.error(`Product category migration failed: ${error.message}`)
    process.exitCode = 1
  })
  .finally(async () => {
    if (mongoose.connection.readyState) await mongoose.disconnect()
  })
