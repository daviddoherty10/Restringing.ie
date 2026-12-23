import { expect, test } from '@playwright/test'
import { openManualStrings } from './booking-controls.ts'
import { dashboardAPI, shopID, uid } from './dashboard-fixture.ts'
import { hybridsAPI } from './hybrids-fixture.ts'
import { trackingAPI } from './tracking-fixture.ts'

const slot = (stage: 'drop_off' | 'collection') => ({
  id: uid(stage === 'drop_off' ? 11900 : 11901),
  stage,
  location: 'Club reception',
  starts_at: new Date(Date.now() + 2 * 3600000).toISOString(),
  booked: false,
})

test('appointment booking requires an offered drop-off time and submits that slot', async ({ page }) => {
  const fixture = await hybridsAPI(page)
  const dropOff = slot('drop_off')
  await page.route('**/handover', route => route.fulfill({
    json: { method: 'appointment', location: dropOff.location, slots: [dropOff] },
  }))
  await page.goto(`/stringers/${shopID}/book`)
  await openManualStrings(page)
  await page.getByRole('button', { name: /Preview String 01/ }).click()
  const confirm = page.getByRole('button', { name: 'Confirm booking', exact: true })
  await expect(confirm).toBeDisabled()
  await page.getByLabel('Drop-off appointment').selectOption(dropOff.id)
  await expect(confirm).toBeEnabled()
  await page.route('**/api/v1/orders', route => route.fulfill({
    status: 409, json: { error: { code: 'handover_slot_unavailable', message: 'Choose another time.' } },
  }), { times: 1 })
  await confirm.click()
  await expect(page.getByText('Choose another time.', { exact: true })).toBeVisible()
  await expect(confirm).toBeDisabled()
  await page.getByLabel('Drop-off appointment').selectOption(dropOff.id)
  await confirm.click()
  await expect.poll(() => fixture.requests[0]?.body.drop_off_slot_id).toBe(dropOff.id)
})

test('the customer books collection from a ready order', async ({ page }) => {
  const { order } = await trackingAPI(page)
  order.status = 'ready'
  let selected = false
  const dropOff = slot('drop_off')
  const collection = slot('collection')
  const details = (v: typeof dropOff) => ({
    stage: v.stage, method: 'appointment', location: v.location, starts_at: v.starts_at,
  })
  await page.route('**/handover', route => route.fulfill({
    json: {
      handovers: selected ? [details(dropOff), details(collection)] : [details(dropOff)],
      collection_slots: selected ? [] : [collection],
    },
  }))
  await page.route('**/handover/collection', route => {
    expect(route.request().postDataJSON()).toEqual({ slot_id: collection.id })
    selected = true
    return route.fulfill({ json: { ok: true } })
  })
  await page.goto(`/orders/${order.id}`)
  await expect(page.getByText('Drop-off appointment', { exact: true })).toBeVisible()
  await page.getByLabel('Collection appointment').selectOption(collection.id)
  await page.getByRole('button', { name: 'Book collection', exact: true }).click()
  await expect(page.getByText('Collection appointment booked.', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Request collection date', exact: true })).toHaveCount(0)
})

test('a workshop owner can set shop handover and offer appointment times', async ({ page }) => {
  await dashboardAPI(page)
  let settings = { method: 'arranged', location: '' }
  const slots: ReturnType<typeof slot>[] = []
  await page.route('**/manage/handover', route => {
    if (route.request().method() === 'PUT') {
      settings = route.request().postDataJSON()
      return route.fulfill({ json: settings })
    }
    return route.fulfill({ json: { ...settings, slots } })
  })
  await page.route('**/manage/handover/slots', route => {
    const input = route.request().postDataJSON()
    const offered = { ...slot('drop_off'), ...input, location: settings.location }
    slots.push(offered)
    return route.fulfill({ status: 201, json: offered })
  })
  await page.goto('/manage')
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const handovers = page.getByRole('region', { name: 'Racket handovers' })
  await handovers.getByLabel('Public handover location').fill('Main Street shop')
  await handovers.getByRole('button', { name: 'Save handover settings' }).click()
  await expect(handovers.getByText('Handover settings saved.')).toBeVisible()
  expect(settings).toEqual({ method: 'shop', location: 'Main Street shop' })
  await expect(handovers.getByText('These collection times are for earlier appointment bookings.')).toBeVisible()
  await handovers.getByLabel('Handover method').selectOption('appointment')
  await handovers.getByLabel('Public handover location').fill('Club reception')
  await handovers.getByRole('button', { name: 'Save handover settings' }).click()
  await expect(handovers.getByRole('option', { name: 'Drop-off', exact: true })).toHaveCount(1)
  await handovers.getByLabel('Start time').fill('2030-01-03T11:15')
  await handovers.getByRole('button', { name: 'Offer appointment' }).click()
  await expect(handovers.getByText('Appointment offered.')).toBeVisible()
  await expect(handovers.getByRole('listitem')).toContainText('Club reception')
  expect(slots[0].stage).toBe('drop_off')
})
