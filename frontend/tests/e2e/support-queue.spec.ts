import { expect, test } from '@playwright/test'
import { dashboardAPI, uid } from './dashboard-fixture.ts'

test('administrators can refresh the reports queue and see a new report', async ({ page }) => {
  await dashboardAPI(page, 'admin')
  let rows: unknown[] = []
  await page.route('**/api/v1/admin/cases?*', route => route.fulfill({ json: rows }))
  await page.goto('/admin/complaints')
  await expect(page.getByText('No reports yet.')).toBeVisible()
  rows = [{
    id: uid(1234), status: 'submitted', outcome: '', version: 1,
    kind: 'order', details: 'The test racket was not ready at collection.',
    location: '/orders/' + uid(4567),
  }]
  await page.getByRole('button', { name: 'Refresh reports' }).click()
  await expect(page.getByText('New report: Awaiting human review')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Review case' })).toBeVisible()
  await expect(page.getByText('No reports yet.')).toHaveCount(0)
})
