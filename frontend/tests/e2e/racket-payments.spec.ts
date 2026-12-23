import { openManualStrings } from './booking-controls.ts'
import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import { dashboardAPI, shopID } from './dashboard-fixture.ts'
import { hybridsAPI } from './hybrids-fixture.ts'
import { trackingAPI } from './tracking-fixture.ts'

test('owner controls onsite cash/card and ready online payments; staff cannot edit', async ({ page }) => {
  await dashboardAPI(page)
  const options = { onsite_cash: true, onsite_card: false, online_enabled: false, online_ready: false, online_available: false, online_configured: true }
  const writes: unknown[] = []
  await page.route('**/payment-options', async route => {
    if (route.request().method() === 'PUT') { const body = route.request().postDataJSON(); writes.push(body); Object.assign(options, body) }
    return route.fulfill({ json: options })
  })
  await page.goto('/manage')
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByRole('button', { name: 'Payments', exact: true }).click()
  await expect(page.getByRole('checkbox', { name: 'Pay online through Stripe', exact: true })).toBeDisabled()
  await page.getByRole('checkbox', { name: 'Card onsite using your own terminal', exact: true }).check()
  await page.getByRole('checkbox', { name: 'Cash onsite', exact: true }).uncheck()
  await page.getByRole('button', { name: 'Save payment options', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Payment options saved' })).toBeVisible()
  expect(writes[0]).toEqual({ onsite_cash: false, onsite_card: true, online_enabled: false })
  options.online_ready = true
  await page.getByRole('button', { name: 'Refresh payment status', exact: true }).click()
  await page.getByRole('checkbox', { name: 'Pay online through Stripe', exact: true }).check()
  await page.getByRole('button', { name: 'Save payment options', exact: true }).click()
  expect(writes.at(-1)).toEqual({ onsite_cash: false, onsite_card: true, online_enabled: true })
  await page.setViewportSize({ width: 320, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  const audit = await new AxeBuilder({ page }).include('[aria-label="Racket payment settings"]').withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze()
  expect(audit.violations.map(v => v.id)).toEqual([])
  await page.locator('[aria-label="Racket payment settings"]').screenshot({ path: `/tmp/restringing-payment-settings-${test.info().project.name}.png` })
  await page.unrouteAll()
  await dashboardAPI(page, 'staff')
  await page.route('**/payment-options', route => route.fulfill({ json: options }))
  await page.goto('/manage')
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByRole('button', { name: 'Payments', exact: true }).click()
  await expect(page.getByRole('checkbox', { name: 'Cash onsite', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Save payment options', exact: true })).toHaveCount(0)
})

test('customer choice is quoted, restored and invalidates an old quote when changed', async ({ page }) => {
  const f = await hybridsAPI(page)
  await page.route('**/payment-options', route => route.fulfill({ json: { onsite_cash: false, onsite_card: true, online_enabled: true, online_available: true, online_ready: true, online_configured: true } }))
  await page.goto(`/stringers/${shopID}/book`)
  await openManualStrings(page)
  await page.getByRole('button', { name: /Preview String 01/ }).click()
  const onsite = page.getByRole('radio', { name: 'Pay onsite', exact: true })
  const online = page.getByRole('radio', { name: 'Pay online', exact: true })
  await expect(onsite).toBeChecked()
  await expect(onsite).toHaveAccessibleDescription('Pay your stringer in person by card.')
  await expect(online).toHaveAccessibleDescription('Continue directly to secure Stripe checkout.')
  const audit = await new AxeBuilder({ page }).include('.booking-summary').withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze()
  expect(audit.violations.map(v => v.id)).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByText('Continue directly to secure Stripe checkout.', { exact: true }).click()
  await expect(online).toBeChecked()
  await expect(page.getByRole('heading', { name: 'Price breakdown', exact: true })).toBeVisible()
  expect(f.quotes.at(-1)?.configuration.payment_method).toBe('online')
  await expect(page.getByRole('button', { name: 'Confirm booking', exact: true })).toBeVisible()
  await online.focus()
  await page.keyboard.press('ArrowUp')
  await expect(onsite).toBeChecked()
  await expect(page.getByRole('button', { name: 'Confirm booking', exact: true })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Price breakdown', exact: true })).toBeVisible()
  expect(f.quotes.at(-1)?.configuration.payment_method).toBe('onsite')
  await page.reload()
  await expect(onsite).toBeChecked()
  await expect(page.getByRole('heading', { name: 'Price breakdown', exact: true })).toBeVisible()

  await page.addInitScript(id => {
    const key = `restringing:booking:${id}`
    const saved = sessionStorage.getItem(key)
    if (saved) {
      sessionStorage.setItem(key, JSON.stringify({ ...JSON.parse(saved), paymentMethod: 'cash' }))
    }
  }, shopID)
  await page.reload()
  await expect(page.getByRole('alert')).toHaveText('Choose an available payment method.')
  await expect(onsite).not.toBeChecked()
  await onsite.check()
  await expect(page.getByRole('heading', { name: 'Price breakdown', exact: true })).toBeVisible()
})

test('online-only checkout moves an editable onsite draft to Stripe', async ({ page }) => {
  const f = await hybridsAPI(page)
  let onlineRequired = false
  await page.route('**/payment-options', route => route.fulfill({ json: {
    onsite_cash: !onlineRequired, onsite_card: false, online_enabled: true,
    online_available: true, online_ready: true, online_configured: true, online_required: onlineRequired,
  } }))
  await page.goto(`/stringers/${shopID}/book`)
  await openManualStrings(page)
  await page.getByRole('button', { name: /Preview String 01/ }).click()
  const price = page.getByRole('heading', { name: 'Price breakdown', exact: true })
  await expect(price).toBeVisible()
  expect(f.quotes.at(-1)?.configuration.payment_method).toBe('onsite')

  onlineRequired = true
  await page.reload()
  await expect(page.getByText('Pay online through Stripe.', { exact: true })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Pay onsite', exact: true })).toHaveCount(0)
  await expect(price).toBeVisible()
  expect(f.quotes.at(-1)?.configuration.payment_method).toBe('online')
})

test('a saved booking link explains when a stringer cannot take required online payments', async ({ page }) => {
  const f = await hybridsAPI(page)
  let onlineAvailable = true
  await page.route('**/payment-options', route => route.fulfill({ json: {
    onsite_cash: false, onsite_card: false, online_enabled: true,
    online_available: onlineAvailable, online_ready: onlineAvailable,
    online_configured: true, online_required: true,
  } }))
  await page.goto(`/stringers/${shopID}/book`)
  await openManualStrings(page)
  await page.getByRole('button', { name: /Preview String 01/ }).click()
  const price = page.getByRole('heading', { name: 'Price breakdown', exact: true })
  await expect(price).toBeVisible()
  const quoteCount = f.quotes.length

  onlineAvailable = false
  await page.reload()
  const notice = page.getByRole('heading', { name: 'Online bookings unavailable' })
  await expect(notice).toBeVisible()
  await expect(page.getByRole('link', { name: 'Find another stringer' })).toHaveAttribute('href', '/search')
  await expect(page.getByRole('group', { name: 'Racket configuration' })).toHaveCount(0)
  expect(f.quotes).toHaveLength(quoteCount)

  onlineAvailable = true
  await page.reload()
  await expect(price).toBeVisible()
  await expect(notice).toHaveCount(0)
  expect(f.quotes.at(-1)?.configuration.payment_method).toBe('online')
})

test('pausing a stringer hides the saved booking form and reopening restores the setup', async ({ page }) => {
  const f = await hybridsAPI(page)
  const business = f.businesses[0]
  await page.goto(`/stringers/${shopID}/book`)
  await openManualStrings(page)
  await page.getByRole('button', { name: /Preview String 01/ }).click()
  const price = page.getByRole('heading', { name: 'Price breakdown', exact: true })
  await expect(price).toBeVisible()
  const quoteCount = f.quotes.length

  business.accepting_orders = false
  await page.reload()
  const notice = page.getByRole('heading', { name: 'Bookings paused', exact: true })
  await expect(notice).toBeVisible()
  await expect(page.getByRole('link', { name: 'Find another stringer' })).toHaveAttribute('href', '/search')
  await expect(page.getByRole('group', { name: 'Racket configuration' })).toHaveCount(0)
  expect(f.quotes).toHaveLength(quoteCount)

  business.accepting_orders = true
  await page.reload()
  await expect(price).toBeVisible()
  await expect(notice).toHaveCount(0)
})

test('online booking opens Stripe and retries checkout without creating a second order', async ({ page }) => {
  const f = await hybridsAPI(page)
  await page.route('**/payment-options', route => route.fulfill({ json: { onsite_cash: false, onsite_card: false, online_enabled: true, online_available: true, online_ready: true, online_configured: true } }))
  const checkouts: string[] = []
  await page.route('**/payment-checkout', route => {
    checkouts.push(new URL(route.request().url()).pathname)
    if (checkouts.length === 1) {
      return route.fulfill({ status: 503, json: { error: { message: 'Payment is temporarily unavailable.' } } })
    }
    return route.fulfill({ status: 201, json: { url: 'https://checkout.stripe.com/c/pay/test' } })
  })
  await page.route('https://checkout.stripe.com/**', route => route.fulfill({ contentType: 'text/html', body: '<h1>Hosted payment preview</h1>' }))

  await page.goto(`/stringers/${shopID}/book`)
  await openManualStrings(page)
  await page.getByRole('button', { name: /Preview String 01/ }).click()
  await expect(page.getByRole('heading', { name: 'Price breakdown', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Confirm booking', exact: true }).click()
  const resume = page.getByRole('button', { name: 'Continue to payment', exact: true })
  await expect(resume).toBeVisible()
  expect(checkouts).toHaveLength(1)
  await expect(page.getByRole('link', { name: 'View order', exact: true })).toHaveAttribute(
    'href', checkouts[0].replace('/api/v1', '').replace('/payment-checkout', ''),
  )
  await expect(page.getByText('Booking created — pay onsite to your stringer.')).toHaveCount(0)
  await resume.click()
  await expect(page.getByRole('heading', { name: 'Hosted payment preview' })).toBeVisible()
  expect(checkouts).toEqual([checkouts[0], checkouts[0]])
  expect(f.requests).toHaveLength(1)
})

test('onsite card receipt records payment without advancing fulfilment', async ({ page }) => {
  const f = await dashboardAPI(page)
  Object.assign(f.order, { payment_method: 'onsite', status: 'accepted' })
  Object.assign(f.order.configuration, { onsite_cash: false, onsite_card: true })
  const received: unknown[] = []
  await page.route('**/onsite-receipt', async route => { received.push(route.request().postDataJSON()); f.order.payment_status = 'paid'; return route.fulfill({ json: f.order }) })
  await page.goto('/manage')
  await page.getByRole('button', { name: 'Record onsite payment', exact: true }).click()
  await expect(page.getByLabel('Received by')).toHaveValue('card')
  await page.getByRole('button', { name: 'Confirm onsite payment received', exact: true }).click()
  expect(received).toEqual([{ method: 'card' }]); expect(f.order.status).toBe('accepted')
  await expect(page.getByRole('button', { name: 'Record onsite payment', exact: true })).toHaveCount(0)
})

test('only an online order offers checkout and a browser return never marks it paid', async ({ page }) => {
  const f = await trackingAPI(page)
  f.order.status = 'placed'; f.order.payment_method = 'online'; f.order.payment_status = 'unpaid'
  await page.route('**/payment-checkout', route => route.fulfill({ status: 201, json: { url: 'https://checkout.stripe.com/c/pay/test' } }))
  await page.route('https://checkout.stripe.com/**', route => route.fulfill({ contentType: 'text/html', body: '<h1>Hosted payment preview</h1>' }))
  await page.goto(`/orders/${f.order.id}?payment=return`)
  await expect(page.getByRole('heading', { name: 'Awaiting online payment' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Booking & payment' }).getByText('Awaiting online payment', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Pay online', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Hosted payment preview', exact: true })).toBeVisible()
  f.order.payment_method = 'onsite'; await page.goto(`/orders/${f.order.id}`)
  await expect(page.getByRole('button', { name: 'Pay online', exact: true })).toHaveCount(0)
})

test('customers can resume an unpaid booking from their orders', async ({ page }) => {
  const { order } = await trackingAPI(page)
  Object.assign(order, { status: 'placed', payment_method: 'online', payment_status: 'unpaid' })
  const orderPath = `/orders/${order.id}`
  await page.route(`**/api/v1${orderPath}/payment-checkout`, route =>
    route.fulfill({ json: { url: 'https://checkout.stripe.com/c/pay/test' } }),
  )
  await page.route('https://checkout.stripe.com/**', route =>
    route.fulfill({ contentType: 'text/html', body: '<h1>Hosted payment preview</h1>' }),
  )

  await page.goto('/orders')
  const resume = page.getByRole('link', { name: /Continue to payment/ })
  await expect(resume.getByRole('heading', { name: 'Awaiting online payment' })).toBeVisible()
  await resume.click()
  await expect(page).toHaveURL(new RegExp(`${orderPath}$`))
  const [checkout] = await Promise.all([
    page.waitForRequest(`**/api/v1${orderPath}/payment-checkout`),
    page.getByRole('button', { name: 'Pay online', exact: true }).click(),
  ])
  expect(checkout.method()).toBe('POST')
  await expect(page.getByRole('heading', { name: 'Hosted payment preview' })).toBeVisible()

  order.payment_status = 'paid'
  await page.goto('/orders')
  await expect(page.getByRole('link', { name: /Track your racket/ })).toBeVisible()
  await expect(resume).toHaveCount(0)

  Object.assign(order, { status: 'cancelled', payment_status: 'unpaid' })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Order cancelled' })).toBeVisible()
  await expect(resume).toHaveCount(0)
})

test('customers see payment review and cannot restart an unpaid checkout during it', async ({ page }) => {
  const { order } = await trackingAPI(page)
  Object.assign(order, {
    status: 'placed', payment_method: 'online', payment_status: 'unpaid', payment_review_required: true,
  })
  await page.goto('/orders')
  const heading = page.getByRole('heading', { name: 'Payment under review', exact: true })
  await expect(heading).toBeVisible()
  await expect(page.getByRole('link', { name: /Continue to payment/ })).toHaveCount(0)
  await page.getByRole('link', { name: /View order/ }).click()
  await expect(heading).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pay online', exact: true })).toHaveCount(0)
  const conversation = page.getByRole('link', { name: 'Open the order conversation' })
  await expect(conversation).toHaveAttribute('href', `#conversation-${order.id}`)

  order.payment_review_required = false
  await page.getByRole('button', { name: 'Refresh order', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pay online', exact: true })).toBeVisible()
  await expect(heading).toHaveCount(0)
})

test('customers can download confirmation only after online payment is verified', async ({ page }) => {
  const { order } = await trackingAPI(page)
  order.status = 'placed'
  order.payment_method = 'online'
  order.payment_status = 'unpaid'
  const path = `/orders/${order.id}`
  const recordedAt = '2026-12-03T15:00:00Z'
  const confirmation = {
    order_id: order.id,
    recorded_at: '2026-12-03T14:59:00Z',
    online_payment_recorded_at: recordedAt,
    snapshot: {
      order: {
        ...order,
        configuration: {
          ...order.configuration, mains_tension_centi_lb: 4833, crosses_tension_centi_lb: 4700,
        },
      },
      legal: {
        enabled: true,
        document: {
          version: 'Test terms v1',
          trader: { name: 'Fictional Racket Workshop', address: '1 Test Lane', email: 'bookings@example.invalid', phone: '+447700900001', trader_status: 'Trader' },
          price_notice: 'All charges are included.',
          turnaround: 'Ready within three days.',
          terms: 'These are fictional saved booking terms.',
          cancellation_notice: 'These are fictional cancellation terms.',
        },
      },
    },
  }
  await page.route(`**/api/v1${path}/confirmation`, route => order.payment_status === 'unpaid'
    ? route.fulfill({ status: 409, json: { error: { code: 'payment_confirmation_pending', message: 'Your booking confirmation will be available once Stripe verifies payment.' } } })
    : route.fulfill({ json: confirmation }))

  await page.addInitScript(() => {
    window.print = () => { document.documentElement.dataset.printRequested = 'true' }
  })
  await page.goto(`${path}/confirmation`)
  await expect(page.getByRole('alert')).toContainText('once Stripe verifies payment')
  await expect(page.getByRole('button', { name: 'Download confirmation' })).toHaveCount(0)
  await page.goto(`${path}?payment=return`)
  const confirmationLink = page.getByRole('link', { name: 'View booking confirmation' })
  await expect(page.getByText('Waiting for payment confirmation.', { exact: false })).toBeVisible()
  await expect(page.getByText(/Pay €[\d.]+ through your stringer’s Stripe account/)).toBeVisible()
  await expect(confirmationLink).toHaveCount(0)

  order.payment_status = 'paid'
  order.payment_events = [{ from_status: 'unpaid', to_status: 'paid', reason: 'Online payment confirmed by Stripe', created_at: recordedAt }]
  await page.getByRole('button', { name: 'Refresh order', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Pay online', exact: true })).toHaveCount(0)
  await confirmationLink.click()
  await expect(page.getByText(/Stripe payment recorded on/)).toBeVisible()
  await expect(page.getByText('Fictional Racket Workshop', { exact: true })).toBeVisible()
  await expect(page.getByText('48.33 / 47 lb', { exact: true })).toBeVisible()
  await expect(page.getByText('€25.99', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Print or save as PDF' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-print-requested', 'true')
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByText('1 Test Lane', { exact: true })).toBeVisible()
  await expect(page.getByText('bookings@example.invalid', { exact: false })).toBeVisible()
  await expect(page.getByText('These are fictional saved booking terms.', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Print or save as PDF' })).toBeHidden()
  await expect(page.getByRole('link', { name: 'Skip to main content', includeHidden: true })).toBeHidden()
  await page.emulateMedia({ media: 'screen' })
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download confirmation' }).click(),
  ])
  const downloaded = JSON.parse(await readFile(await download.path(), 'utf8'))
  expect(downloaded).toEqual(confirmation)
})

test('a stringer can cancel a paid booking and see where to handle a refund', async ({ page }) => {
  const { order } = await dashboardAPI(page)
  Object.assign(order, { payment_method: 'online', payment_status: 'paid' })
  await page.goto('/manage')
  await page.getByRole('button', { name: 'Cancel order', exact: true }).click()
  await expect(page.getByText('Handle any refund separately in the business’s Stripe Dashboard.')).toBeVisible()
  await page.getByRole('button', { name: 'Confirm cancellation', exact: true }).click()
  const followUp = page.getByText('Review any refund for this order in the business’s Stripe Dashboard.')
  await expect(followUp).toBeVisible()
  expect(order.payment_status).toBe('paid')

  order.payment_status = 'refunded'
  await page.getByRole('button', { name: 'Refresh orders', exact: true }).click()
  await expect(page.getByText('Payment: refunded', { exact: true })).toBeVisible()
  await expect(followUp).toHaveCount(0)
})

test('customers can follow up on a cancelled online payment until it is fully refunded', async ({ page }) => {
  const { order } = await trackingAPI(page)
  Object.assign(order, {
    status: 'placed', payment_method: 'online', payment_status: 'paid', can_cancel_before_work: false,
  })
  await page.goto(`/orders/${order.id}`)
  await page.getByRole('button', { name: 'Cancel booking', exact: true }).click()
  await expect(page.getByText('Your stringer handles any refund separately.')).toBeVisible()

  Object.assign(order, { status: 'cancelled', payment_status: 'partially_refunded' })
  await page.getByRole('button', { name: 'Refresh order', exact: true }).click()
  const followUp = page.getByRole('link', { name: 'Message your stringer' })
  await expect(followUp).toHaveAttribute('href', `#conversation-${order.id}`)
  await followUp.click()
  await expect(page.getByRole('heading', { name: 'Order conversation' })).toBeInViewport()
  await expect(page.getByText('Partially refunded', { exact: true })).toBeVisible()

  order.payment_status = 'refunded'
  await page.getByRole('button', { name: 'Refresh order', exact: true }).click()
  await expect(page.getByText('Refunded', { exact: true })).toBeVisible()
  await expect(followUp).toHaveCount(0)
})

test('the workshop cannot accept an online booking until payment is confirmed', async ({ page }) => {
  const { order } = await dashboardAPI(page)
  order.payment_method = 'online'
  await page.goto('/manage')
  const accept = page.getByRole('button', { name: 'Mark accepted', exact: true })
  const refresh = page.getByRole('button', { name: 'Refresh orders', exact: true })
  await expect(accept).toBeDisabled()

  order.payment_status = 'paid'
  order.payment_review_required = true
  await refresh.click()
  await expect(page.getByText('Payment needs Stripe review')).toBeVisible()
  await expect(accept).toBeDisabled()

  order.payment_review_required = false
  await refresh.click()
  await expect(accept).toBeEnabled()
  await accept.click()
  await expect(page.getByText('Order updated to accepted.')).toBeVisible()
})
