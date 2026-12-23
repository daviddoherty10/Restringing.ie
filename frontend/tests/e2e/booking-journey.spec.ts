import { expect, test } from '@playwright/test'
import { openManualStrings } from './booking-controls.ts'
import { shopID } from './dashboard-fixture.ts'
import { hybridsAPI } from './hybrids-fixture.ts'

test('phone booking leads with setup choices and recovers from an empty string search', { tag: '@mobile-only' }, async ({ page }) => {
  const fixture = await hybridsAPI(page)
  await page.setViewportSize({ width: 390, height: 844 })
  let finishLoading!: () => void
  const pending = new Promise<void>(resolve => { finishLoading = resolve })
  await page.route('**/inventory?**', async route => {
    const query = new URL(route.request().url()).searchParams.get('q')
    if (!query) await pending
    const variants = query ? [] : fixture.variants
    await route.fulfill({ json: { data: variants, total: variants.length, page: 1, page_size: 10 } })
  })

  await page.goto(`/stringers/${shopID}`)
  const book = page.getByRole('link', { name: 'Book a restring', exact: true })
  await expect(book).toBeInViewport()
  await book.click()

  const finder = page.getByRole('button', { name: 'Help me choose a complete setup' })
  await expect(finder).toBeInViewport()
  const manual = page.locator('.booking-manual')
  await expect(manual).not.toHaveAttribute('open')
  await expect(page.locator('.booking-technical')).not.toHaveAttribute('open')
  const summary = page.getByRole('complementary', { name: 'Review your setup' })
  await expect(summary).toContainText('Preview Baseline')
  await expect(summary).toContainText('Labour')
  await expect(summary.getByText('Choose a string or use the guided finder.')).toBeVisible()

  await manual.locator('summary').click()
  await expect(page.getByText('Loading strings…', { exact: true })).toBeVisible()
  await expect(page.getByText('No strings match this search.', { exact: true })).toHaveCount(0)
  finishLoading()
  const firstString = page.getByRole('button', { name: /Preview String 01/ })
  await expect(firstString).toBeVisible()
  const search = page.getByRole('searchbox', { name: 'Search strings' })
  await search.fill('nothing like this')
  await expect(page.getByText('No strings match this search.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(search).toHaveValue('')
  await firstString.click()
  const estimate = summary.locator('.booking-total')
  const price = estimate.getByText('€15.00', { exact: true })
  await expect(price).toBeVisible()
  fixture.service.labour_cents = 1600
  await page.getByRole('button', { name: /Preview String 02/ }).click()
  await expect(estimate.getByText('€29.52', { exact: true })).toBeVisible()
  await expect(summary.getByText('The checked total differs from the €29.52 estimate. Review the updated total before confirming.')).toBeVisible()
  await expect(estimate.getByText('€30.52', { exact: true })).toBeVisible()
  await expect(summary.getByRole('button', { name: 'Confirm booking', exact: true })).toBeEnabled()
  expect(fixture.requests).toHaveLength(0)

  await page.route('**/api/v1/orders', route => route.fulfill({
    status: 409,
    json: { error: { code: 'quote_changed', message: 'Price changed.' } },
  }), { times: 1 })
  fixture.service.labour_cents = 1700
  await summary.getByRole('button', { name: 'Confirm booking', exact: true }).click()
  await expect(summary.getByText('The total changed from €30.52 to €31.52. Review the updated total before confirming.')).toBeVisible()
  await expect(summary.getByRole('button', { name: 'Confirm booking', exact: true })).toBeEnabled()
  expect(fixture.requests).toHaveLength(0)
})

test('a late price check cannot replace the current setup, and sold-out stock blocks booking', async ({ page }) => {
  const fixture = await hybridsAPI(page)
  let releaseOldPrice!: () => void
  const waitForEdit = new Promise<void>(resolve => { releaseOldPrice = resolve })
  await page.route('**/quotes', async route => {
    const { variant_id } = route.request().postDataJSON()
    if (variant_id === fixture.variants[0].id) {
      await waitForEdit
      await route.fulfill({ json: { id: 'old', total_cents: 9999, breakdown: [], expires_at: new Date(Date.now() + 600000).toISOString() } }).catch(() => {})
    } else if (variant_id === fixture.variants[1].id) {
      await route.fulfill({ status: 409, json: { error: { code: 'out_of_stock', message: 'This string just sold out.' } } })
    } else await route.fallback()
  })
  await page.goto(`/stringers/${shopID}/book`)
  await openManualStrings(page)
  const firstPrice = page.waitForRequest('**/quotes')
  await page.getByRole('button', { name: /Preview String 01/ }).click()
  const firstRequest = await firstPrice
  const cancelled = page.waitForEvent('requestfailed', request => request === firstRequest)
  await page.getByRole('button', { name: /Preview String 02/ }).click()
  await cancelled
  releaseOldPrice()
  await expect(page.getByRole('alert').filter({ hasText: 'This string just sold out.' })).toBeVisible()
  const confirm = page.getByRole('button', { name: 'Confirm booking', exact: true })
  await expect(confirm).toHaveCount(0)

  await page.getByRole('button', { name: /Preview String 03/ }).click()
  await expect(confirm).toBeEnabled()
  await expect(page.locator('.booking-total')).toContainText('€29.54')
  expect(fixture.requests).toHaveLength(0)
})
