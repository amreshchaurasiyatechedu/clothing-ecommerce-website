import { test, expect } from '@playwright/test'

async function getActiveProducts(request) {
  const products = []
  let page = 1
  while (true) {
    const response = await request.get(`http://localhost:5000/api/v1/products?page=${page}&limit=100`)
    expect(response.ok()).toBeTruthy()
    const payload = await response.json()
    const rows = Array.isArray(payload.data) ? payload.data : []
    products.push(...rows.filter((product) => product.isVisible !== false && product.isArchived !== true))
    if (!payload.pagination || page >= payload.pagination.totalPages || rows.length === 0) break
    page += 1
  }
  return products
}

test('catalogue Quick Views and product details work for every active product', async ({ page, request }) => {
  const products = await getActiveProducts(request)
  expect(products.length).toBeGreaterThan(0)

  const failures = []
  const counts = { quickViews: 0, sizes: 0, colors: 0, cart: 0, unavailable: 0 }
  const consoleErrors = []
  const failedRequests = []
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('requestfailed', (requestEvent) => {
    failedRequests.push(`${requestEvent.url()} :: ${requestEvent.failure()?.errorText}`)
  })

  await page.goto('/shop')
  await page.waitForTimeout(1_500)
  await page.evaluate(() => localStorage.removeItem('common-form-cart'))

  for (const product of products) {
    try {
      const card = page.locator('article.product-card').filter({ hasText: product.name }).first()
      await expect(card).toBeVisible({ timeout: 10_000 })
      await card.locator('button.product-quick-view-button').click()

      const dialog = page.locator('dialog.product-quick-view[open]')
      await expect(dialog).toBeVisible()
      await expect(dialog.locator('h2')).toHaveText(product.name)
      counts.quickViews += 1

      const sizes = Array.isArray(product.sizes) ? product.sizes : []
      const colors = Array.isArray(product.colors) ? product.colors : []
      if (sizes.length) counts.sizes += 1
      if (colors.length) counts.colors += 1

      if (colors.length) {
        await dialog.locator('label.quick-view-select').filter({ hasText: /^Color/ }).locator('select').selectOption({ label: colors[0] })
      }

      const sizeLabels = dialog.locator('label.quick-view-select').filter({ hasText: /^Size/ })
      if (sizes.length && sizes[0].toLowerCase() !== 'one size') {
        await sizeLabels.locator('select').selectOption({ label: sizes[0] })
      }

      await page.waitForTimeout(100)
      const addButton = dialog.locator('.quick-view-add').first()
      if (product.isAvailable === true) {
        await expect(addButton).toBeEnabled()
        await addButton.click()
        await expect(dialog).not.toBeVisible({ timeout: 5_000 })
        counts.cart += 1
      } else {
        counts.unavailable += 1
        await expect(addButton).toBeDisabled()
        await dialog.locator('.quick-view-close').click()
      }

      await page.goto(`/products/${encodeURIComponent(product.slug || product.productId || product.id)}`)
      await expect(page.locator('h1')).toHaveText(product.name)
    } catch (error) {
      failures.push({ productId: product.productId || product.id, reason: error.message })
      await page.goto('/shop')
      await page.waitForTimeout(300)
      await page.locator('dialog.product-quick-view[open]').locator('.quick-view-close').click().catch(() => {})
    }
  }

  await page.evaluate(() => {
    localStorage.removeItem('common-form-cart')
    localStorage.removeItem('common-form-cart-migration-id')
  })

  console.log(JSON.stringify({
    active: products.length,
    ...counts,
    failures,
    totalFailures: failures.length,
    consoleErrors: consoleErrors.slice(0, 20),
    failedRequests: failedRequests.slice(0, 20),
  }, null, 2))
  expect(failures, failures.map((failure) => `${failure.productId}: ${failure.reason}`).join('\n')).toEqual([])
})
