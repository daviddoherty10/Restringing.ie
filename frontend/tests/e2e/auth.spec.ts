import { openManualStrings } from './booking-controls.ts'
import { expect, test, type Page } from '@playwright/test'
const shop = '90000000-0000-4000-8000-000000000101'
const model = '90000000-0000-4000-8000-000000003001'
const variant = '90000000-0000-4000-8000-000000002001'
const bookPath = `/stringers/${shop}/book`
async function mockAPI(page: Page, available = true, express = false, withGrip = false, hybrid = false, needsProfile = false) {
  let signedIn = false
  let verifications = 0
  let sentPhone = ''
  const service = { hybrid, express, express_fee_cents: 799, express_turnaround: 'Within 24 hours of receipt.', active: true, own_strings: hybrid, stencil: true, stencil_cents: 300, different_tensions: true, prestretch_options: { '5': 0 } }
  await page.route('**/api/v1/**', async route => {
    if(new URL(route.request().url()).pathname.endsWith('/checkout-disclosure'))return route.fulfill({json:{enabled:false}})
    const req = route.request(), path = new URL(req.url()).pathname.replace('/api/v1', '')
    const json = (data: unknown, status = 200, headers?: Record<string, string>) => route.fulfill({ status, json: data, headers })
    if (path === '/auth/config') return json({ available, allowed_calling_codes: ['+353', '+44'], resend_after_seconds: 60 })
    if (path === '/auth/phone/request') { sentPhone = req.postDataJSON().phone_number; return json({ challenge_id: 'opaque-test-challenge', expires_at: new Date(Date.now() + 600000).toISOString(), resend_after_seconds: 60 }, 201) }
    if (path === '/auth/phone/verify') {
      verifications++
      if (req.postDataJSON().code !== '731946') return json({ error: { code: 'invalid_verification', message: 'Code invalid or expired.' } }, 400)
      signedIn = true; return json({ id: 'customer', admin: false, needs_profile: needsProfile })
    }
    if (path === '/auth/logout') { signedIn = false; return json({ signed_out: true }) }
    if (path === `/stringers/${shop}/handover`) return json({ method: 'arranged', location: '', slots: [] })
    if (path.endsWith('/payment-options')) return json({onsite_cash:true, onsite_card:false, online_enabled:false, online_available:false, online_configured:false, online_ready:false})
    if (path === '/me') return signedIn ? json({ id: 'customer', admin: false }) : json({ error: { code: 'unauthorized', message: 'Sign in required.' } }, 401)
    if (/^\/stringers\/[^/]+\/grips$/.test(path)) return json({ data: withGrip ? [{ id: '90000000-0000-4000-8000-000000101001', brand: 'Preview', model: 'Soft Overgrip', kind: 'overgrip', colour: 'White', description: 'Fixture grip', active: true, available: true, inventory_id: '90000000-0000-4000-8000-000000102001', fitted_price_cents: 499 }] : [], total: withGrip ? 1 : 0, page: 1, page_size: 5 })
    if (path === '/orders') return json({ data: [], page: 1, page_size: 10, total: 0 })
    if (path.endsWith('/services')) return json([{...service, sport:'tennis'}])
    if (path === '/rackets') return json({ data: [{ id: model, brand: 'Preview', model: 'Tennis model', sport: 'tennis', verified: true, ...(hybrid?{mains_length_mm:6400,crosses_length_mm:5600}: {}) }], total: 1, page: 1, page_size: 50 })
    if (path.endsWith('/booking-configuration')) return json({ service, min_tension_centi_kg: 1800, max_tension_centi_kg: 3000, step_centi_kg: 50, max_difference_centi_kg: 200, allowed_knots: [2, 4], notice: 'Fictional fixture constraints' })
    if (path==='/strings') return json({data:[{id:variant,brand:'Preview',model:'Soft Multi',sport:'tennis',material:'multifilament',gauge_mm:1.3,colour:'Natural',max_prestretch_percent:10}],total:1,page:1,page_size:5})
    if (path.endsWith('/hybrid-inventory')) return json({data:[{id:variant,brand:'Preview',model:'Soft Multi',sport:'tennis',material:'multifilament',gauge_mm:1.3,colour:'Natural',material_price_cents:1300,max_prestretch_percent:10}],total:1,page:1,page_size:5})
    if (path.endsWith('/inventory')) return json({ data: [{ id: variant, brand: 'Preview', model: 'Soft Multi', sport: 'tennis', material: 'multifilament', gauge_mm: 1.3, colour: 'Natural', material_price_cents: 1000, max_prestretch_percent: 10 }], total: 1, page: 1, page_size: 10 })
    if (path.endsWith('/quotes')) {
      if (!signedIn) return json({ error: { code: 'unauthorized', message: 'Sign in required.' } }, 401)
      return json({ id: 'quote', total_cents: 2500, currency: 'EUR', breakdown: [{ code: 'labour', label: 'Labour', amount_cents: 1500 }, { code: 'string', label: 'Strings', amount_cents: 1000 }], expires_at: new Date(Date.now() + 600000).toISOString() }, 201)
    }
    return json({ error: { code: 'unexpected_test_request', message: path } }, 404)
  })
  return { phone: () => sentPhone, checks: () => verifications }
}
async function signIn(page: Page) {
  await page.getByLabel('Mobile number').fill('087 123 4567')
  await page.getByRole('button', { name: 'Send sign-in code' }).click()
  await expect(page.getByRole('heading', { name: 'Check your phone.' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Resend in/ })).toBeDisabled()
  await page.getByLabel('One-time code').fill('000000')
  await page.getByRole('button', { name: 'Sign in →', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Code invalid or expired.')
  await page.getByLabel('One-time code').fill('731946')
  await page.getByRole('button', { name: 'Sign in →', exact: true }).click()
}
test('booking shows a photo for the exact colour variant', async ({ page }) => {
  await mockAPI(page)
  const string = { id: variant, brand: 'Preview', model: 'Soft Multi', sport: 'tennis', material: 'multifilament', gauge_mm: 1.3, colour: 'Blue', material_price_cents: 1000, max_prestretch_percent: 10, has_photo: true }
  await page.route('**/inventory?**', route => route.fulfill({ json: {
    data: [string, { ...string, id: model, colour: 'Natural', has_photo: false }], total: 2, page: 1, page_size: 10,
  } }))
  const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aAZkAAAAASUVORK5CYII=', 'base64')
  await page.route(`**/strings/${variant}/photo`, route => route.fulfill({ contentType: 'image/png', body: pixel }))
  await page.goto(bookPath)
  await openManualStrings(page)
  const blue = page.getByRole('button', { name: /Preview Soft Multi.*Blue/ })
  await expect(blue.locator('img')).toHaveAttribute('src', new RegExp(`/strings/${variant}/photo$`))
  await expect(page.getByRole('button', { name: /Preview Soft Multi.*Natural/ }).locator('img')).toHaveCount(0)
  await blue.click()
  await expect(blue).toHaveAttribute('aria-pressed', 'true')
})

test('first sign-in offers profile setup and returns to the requested page', async ({ page }) => {
  await mockAPI(page, true, false, false, false, true)
  let profile = { first_name: '', last_name: '', email: '' }
  await page.route('**/api/v1/me/profile', async route => {
    if (route.request().method() === 'PUT') profile = route.request().postDataJSON()
    await route.fulfill({ json: profile })
  })
  await page.goto('/signin?returnTo=%2Forders')
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/favicon.svg')
  await signIn(page)
  await expect(page.getByRole('heading', { name: 'Finish setting up your account' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Skip for now' })).toHaveAttribute('href', '/orders')
  await page.getByLabel('First name', { exact: true }).fill('Aoife')
  await page.getByLabel('Email address (optional)').fill('aoife@example.invalid')
  await page.getByRole('button', { name: 'Save and continue' }).click()
  await expect(page).toHaveURL('/orders')
  await page.goto('/account/profile')
  await expect(page.getByLabel('First name', { exact: true })).toHaveValue('Aoife')
  await expect(page.getByLabel('Email address (optional)')).toHaveValue('aoife@example.invalid')
})

test('booking prompts for a missing name and preserves the racket setup', async ({ page }) => {
  await mockAPI(page, true, false, false, false, true)
  await page.route('**/api/v1/me/profile', route => route.fulfill({
    json: route.request().method() === 'PUT' ? route.request().postDataJSON() : { first_name: '', last_name: '', email: '' },
  }))
  await page.goto('/signin?returnTo=' + encodeURIComponent(bookPath))
  await signIn(page)
  await page.getByRole('link', { name: 'Skip for now' }).click()
  await openManualStrings(page)
  await page.getByRole('button', { name: /Preview Soft Multi/ }).click()
  await expect(page.getByRole('heading', { name: 'Price breakdown', exact: true })).toBeVisible()
  await page.route('**/api/v1/orders', route => route.fulfill({
    status: 403,
    json: { error: { code: 'profile_name_required', message: 'Add your name before placing a booking.' } },
  }))
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('heading', { name: 'Finish setting up your account' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Skip for now' })).toHaveCount(0)
  await page.getByLabel('First name', { exact: true }).fill('Aoife')
  await page.getByRole('button', { name: 'Save and continue' }).click()
  await expect(page).toHaveURL(bookPath)
  await expect(page.getByText('Selected: Preview Soft Multi')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Retry pending booking' })).toHaveCount(0)
})

test('phone sign-in, invalid code, safe return and logout', async ({ page }) => {
  const api = await mockAPI(page)
  await page.goto('/signin?returnTo=https://evil.example')
  await signIn(page)
  await expect(page).toHaveURL('/orders')
  expect(api.phone()).toBe('+353871234567')
  expect(api.checks()).toBe(2)
  await expect(page.getByRole('banner')).toBeVisible()
  if (await page.getByRole('button', { name: 'Open menu', exact: true }).isVisible()) await page.getByRole('button', { name: 'Open menu', exact: true }).click()
  else await page.getByRole('button', { name: 'Account', exact: true }).click()
  await expect(page.getByRole('link', { name: 'My orders' })).toBeVisible()
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('banner')).toBeVisible()
  if (await page.getByRole('button', { name: 'Open menu', exact: true }).isVisible()) await page.getByRole('button', { name: 'Open menu', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Sign in ↗' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})
test('changing the sign-in number returns keyboard focus to the phone field', async ({ page }) => {
  await mockAPI(page)
  await page.goto('/signin')
  const phone = page.getByLabel('Mobile number')
  await expect(phone).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(phone).toBeFocused()
  await page.keyboard.type('0871234567')
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('One-time code')).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Change number' })).toBeFocused()
  await page.keyboard.press('Space')
  await expect(phone).toBeFocused()
})

test('booking setup survives sign-in and requires a fresh server quote', async ({ page }) => {
  await mockAPI(page,true,true,true)
  await page.goto(bookPath)
  await page.getByRole('checkbox', {name: 'I know my tension', exact: true}).check()
  await openManualStrings(page)
  await page.getByRole('button', { name: /Preview Soft Multi/ }).click()
  await page.getByLabel('Mains tension (kg)').fill('24.5')
  await page.getByLabel('Additional instructions').fill('Keep this setup')
  await page.getByRole('radio', { name: 'Express turnaround', exact: false }).check()
  await page.locator('.grip-picker').getByRole('button', { name: /Preview Soft Overgrip/ }).click()
  await page.getByRole('button', { name: 'Sign in and keep this setup' }).click()
  await expect(page).toHaveURL(/\/signin\?returnTo=/)
  await signIn(page)
  await expect(page).toHaveURL(bookPath)
  await expect(page.getByRole('combobox', { name: 'Sport', exact: true })).toHaveCount(0)
  await expect(page.getByLabel('Mains tension (kg)')).toHaveValue('24.5')
  await expect(page.getByLabel('Additional instructions')).toHaveValue('Keep this setup')
  await expect(page.getByRole('radio', { name: 'Express turnaround', exact: false })).toBeChecked()
  await expect(page.locator('.grip-picker').getByRole('button', { name: /Preview Soft Overgrip/ })).toHaveAttribute('aria-pressed','true')
  await expect(page.getByText('Selected: Preview Soft Multi')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Price breakdown', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Confirm booking' })).toBeVisible()
})
test('SMS disabled and rate-limited states are actionable', async ({ page }) => {
  await mockAPI(page, false)
  await page.goto('/signin')
  await expect(page.getByRole('status')).toContainText('SMS sign-in is temporarily unavailable')
  await expect(page.getByLabel('Mobile number')).toHaveCount(0)
  await page.unrouteAll()
  await mockAPI(page)
  await page.route('**/auth/phone/request', route => route.fulfill({ status: 429, headers: { 'Retry-After': '120' }, json: { error: { code: 'rate_limited', message: 'Too many attempts. Please wait.' } } }))
  await page.reload()
  await page.getByLabel('Mobile number').fill('0871234567')
  await page.getByRole('button', { name: 'Send sign-in code' }).click()
  await expect(page.getByRole('alert')).toContainText('Too many attempts')
  await expect(page.getByRole('button', { name: /Try again in 1[12][0-9]s/ })).toBeDisabled()
})
test('a verification rate limit pauses code checks until the server’s retry time', async ({ page }) => {
  await page.clock.install()
  await mockAPI(page)
  let attempts = 0
  await page.route('**/auth/phone/verify', route => {
    attempts++
    return attempts === 1 ? route.fulfill({
      status: 429, headers: { 'Retry-After': '12' },
      json: { error: { code: 'rate_limited', message: 'Too many attempts. Please wait before trying again.' } },
    }) : route.fallback()
  })
  await page.goto('/signin?returnTo=%2Forders')
  await page.getByLabel('Mobile number').fill('0871234567')
  await page.getByRole('button', { name: 'Send sign-in code' }).click()
  const code = page.getByLabel('One-time code')
  await code.fill('731946')
  const submit = page.getByRole('button', { name: 'Sign in →', exact: true })
  await submit.click()
  await expect(page.getByRole('alert')).toContainText('Too many attempts')
  await expect(page.getByRole('button', { name: /Try again in 1[0-2]s/ })).toBeDisabled()
  await code.press('Enter')
  expect(attempts).toBe(1)

  await page.clock.fastForward(12_000)
  await expect(submit).toBeEnabled()
  await expect(page.getByRole('button', { name: /Resend in/ })).toBeDisabled()
  await expect(code).toHaveValue('731946')
  await submit.click()
  await expect(page).toHaveURL('/orders')
  expect(attempts).toBe(2)
})

test('uncertain booking retry keeps the same quote and key after a reload', async ({ page }) => {
  await mockAPI(page)
  await page.goto('/signin?returnTo=' + encodeURIComponent(bookPath))
  await signIn(page)
  await expect(page).toHaveURL(bookPath)
  await page.getByRole('checkbox', {name: 'I know my tension', exact: true}).check()
  await openManualStrings(page)
  await page.getByRole('button', { name: /Preview Soft Multi/ }).click()
  await page.getByLabel('Mains tension (kg)').fill('24.5')
  await expect(page.getByRole('heading', { name: 'Price breakdown', exact: true })).toBeVisible()
  const attempts: { key: string | undefined; quote: string }[] = []
  await page.route('**/api/v1/orders', async route => {
    const r = route.request()
    attempts.push({ key: r.headers()['idempotency-key'], quote: r.postDataJSON().quote_id })
    if (attempts.length === 1) return route.abort('failed')
    return route.fulfill({ status: 200, json: { id: shop, payment_status: 'unpaid', status: 'placed' } })
  })
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('button', { name: 'Retry same order request' })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Retry pending booking' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Booking created' })).toBeVisible()
  expect(attempts).toHaveLength(2)
  expect(attempts[0].key).toBeTruthy()
  expect(attempts[1]).toEqual(attempts[0])
})

test('a configured pre-stretch option remains selectable when its price is zero', async ({ page }) => {
  await mockAPI(page)
  await page.goto('/signin?returnTo=' + encodeURIComponent(bookPath))
  await signIn(page)
  await expect(page).toHaveURL(bookPath)
  await page.getByRole('checkbox', {name: 'I know my tension', exact: true}).check()
  await openManualStrings(page)
  await page.getByRole('button', { name: /Preview Soft Multi/ }).click()
  const quotation = page.waitForRequest(r => r.url().endsWith('/quotes') && r.postDataJSON().prestretch_percent === 5)
  await page.getByRole('combobox', { name: 'Pre-stretch', exact: true }).selectOption('5')
  expect((await quotation).postDataJSON().prestretch_percent).toBe(5)
  await expect(page.getByRole('button', { name: 'Confirm booking' })).toBeVisible()
})

test('a newly exhausted monthly allowance is shown without requesting a replacement price', async ({ page }) => {
  await mockAPI(page)
  await page.goto('/signin?returnTo=' + encodeURIComponent(bookPath))
  await signIn(page)
  await expect(page).toHaveURL(bookPath)
  await page.getByRole('checkbox', {name: 'I know my tension', exact: true}).check()
  await openManualStrings(page)
  await page.getByRole('button', { name: /Preview Soft Multi/ }).click()
  await expect(page.getByRole('heading', { name: 'Price breakdown', exact: true })).toBeVisible()
  await page.route('**/api/v1/orders', route => route.fulfill({ status: 409, json: { error: { code: 'booking_limit_reached', message: 'This stringer cannot accept more bookings this month.' } } }))
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('alert')).toContainText('This stringer cannot accept more bookings this month.')
  await expect(page.getByRole('heading', { name: 'Price breakdown' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Retry same order request' })).toHaveCount(0)
})

for (const status of [404, 422]) test(`catalogue validation ${status} releases a rejected setup for reconfiguration`, async ({ page }) => {
  await mockAPI(page)
  await page.goto('/signin?returnTo=' + encodeURIComponent(bookPath))
  await signIn(page)
  await expect(page).toHaveURL(bookPath)
  await page.getByRole('checkbox', {name: 'I know my tension', exact: true}).check()
  await openManualStrings(page)
  await page.getByRole('button', { name: /Preview Soft Multi/ }).click()
  await expect(page.getByRole('heading', { name: 'Price breakdown', exact: true })).toBeVisible()
  await page.route('**/api/v1/orders', route => route.fulfill({ status, json: { error: { code: 'catalogue_changed', message: 'The selected setup is no longer available.', fields: { racket_model_id: 'Choose a currently verified model.' } } } }))
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('alert')).toContainText('Choose a currently verified model.')
  await expect(page.getByRole('combobox', { name: 'Sport', exact: true })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Price breakdown', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Retry same order request' })).toHaveCount(0)
})

test('customer-supplied hybrid mains and crosses survive phone sign-in and require a fresh quote',async({page})=>{
 await mockAPI(page,true,false,false,true)
 await page.goto(bookPath)
 await page.getByRole('checkbox', {name: 'I know my tension', exact: true}).check()
 await openManualStrings(page)
 await page.getByRole('radio',{name:'Hybrid — choose mains and crosses',exact:true}).check()
 await page.getByRole('checkbox',{name:"I'll provide my own strings",exact:true}).check()
 for(const component of ['mains','crosses'])await page.getByRole('region',{name:component+' string selection',exact:true}).getByRole('button',{name:/Preview Soft Multi/}).click()
 const request=page.waitForRequest(r=>r.url().endsWith('/quotes'))
 await page.getByRole('button',{name:'Sign in and keep this setup',exact:true}).click()
 await signIn(page)
 await expect(page).toHaveURL(bookPath)
 await expect(page.getByRole('radio',{name:'Hybrid — choose mains and crosses',exact:true})).toBeChecked()
 await expect(page.getByText(/Selected mains: Preview Soft Multi/)).toBeVisible()
 await expect(page.getByText(/Selected crosses: Preview Soft Multi/)).toBeVisible()
 await expect(page.getByRole('heading', { name: 'Price breakdown', exact: true })).toBeVisible()
 expect((await request).postDataJSON()).toMatchObject({string_source:'customer',hybrid:true,variant_id:variant,crosses_variant_id:variant,knots:4})
 await expect(page.getByRole('button',{name:'Confirm booking',exact:true})).toBeVisible()
})
