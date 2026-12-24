import {test,expect} from '@playwright/test'
import {hybridsAPI} from './hybrids-fixture.ts'
import {dashboardAPI,shopID} from './dashboard-fixture.ts'

test('search keeps its current filter responsive and identifies the active destination',async({page})=>{
 await dashboardAPI(page)
 await page.route('**/api/v1/stringers?*',route=>route.fulfill({json:{data:[],page:1,page_size:12,total:0}}))
 await page.goto('/search?location=Carrickmines')
 await expect(page.getByRole('heading',{name:'No stringers found'})).toBeVisible()
 await page.getByText('Filters',{exact:true}).click()
 await page.getByRole('button',{name:'All rackets',exact:true}).click()
 await expect(page.getByRole('heading',{name:'No stringers found'})).toBeVisible()
 await expect(page.getByText('Loading approved stringers…')).toHaveCount(0)
 await page.getByRole('button',{name:'Edit search'}).click()
 const search=page.getByRole('searchbox',{name:'Town, Eircode or business name'})
 await expect(search).toHaveValue('Carrickmines')
 await expect(search).toBeFocused()
 if(await page.getByRole('button',{name:'Open menu',exact:true}).isVisible())await page.getByRole('button',{name:'Open menu',exact:true}).click()
 await expect(page.getByRole('link',{name:'Find a stringer',exact:true})).toHaveAttribute('aria-current','page')
})
test('booking keeps comfortable control sizes and its mobile layout', { tag: '@mobile-only' }, async({page})=>{
 await hybridsAPI(page);await page.setViewportSize({width:320,height:740});await page.goto(`/stringers/${shopID}/book`)
 await page.getByRole('heading',{level:1}).waitFor()
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 const fields=page.locator('.booking-field input:visible,.booking-field select:visible');await expect(fields.first()).toBeVisible()
 for(const field of await fields.all()){
  const style=await field.evaluate(el=>({font:parseFloat(getComputedStyle(el).fontSize),height:el.getBoundingClientRect().height}))
  expect(style.font).toBeGreaterThanOrEqual(16);expect(style.height).toBeGreaterThanOrEqual(44)
 }
 await page.getByRole('heading',{level:1}).click();await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:`/tmp/restringing-design-booking-${test.info().project.name}.png`,fullPage:true})
})
test('dashboard remains usable with larger text and reduced motion',async({page})=>{
 await dashboardAPI(page);await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/manage');await expect(page.getByRole('heading',{name:'Preview Baseline',exact:true})).toBeVisible()
 await page.addStyleTag({content:'html{font-size:125%}'});await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 await page.getByRole('button',{name:'Settings',exact:true}).click()
 const tab=page.getByRole('button',{name:'Profile',exact:true});await tab.click();await expect(tab).toHaveAttribute('aria-pressed','true')
 await expect(page.getByLabel('Business name',{exact:true})).toBeVisible();expect(await tab.evaluate(el=>parseFloat(getComputedStyle(el).transitionDuration))).toBeLessThanOrEqual(0.001)
 await page.getByRole('heading',{level:1}).click();await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:`/tmp/restringing-design-dashboard-${test.info().project.name}.png`,fullPage:true})
})

test('header gives press feedback and groups account destinations',async({page})=>{
 await dashboardAPI(page);await page.goto('/')
 const mobile=await page.getByRole('button',{name:'Open menu',exact:true}).isVisible()
 const toggle=mobile?page.getByRole('button',{name:'Open menu',exact:true}):page.getByRole('button',{name:'Account',exact:true})
 await expect(toggle).toBeVisible();await toggle.hover();await page.mouse.down();await expect(toggle).not.toHaveCSS('transform','none');await page.mouse.up()
 const nav=page.getByRole('navigation',{name:'Main navigation'});await expect(nav.getByText('Workspaces',{exact:true})).toBeVisible();await expect(nav.getByRole('link',{name:'My orders',exact:true})).toBeVisible();await expect(nav.getByRole('link',{name:'Stringer dashboard',exact:true})).toBeVisible()
 await page.screenshot({path:`/tmp/restringing-design-navigation-${test.info().project.name}.png`})
 await page.keyboard.press('Escape');await expect(toggle).toBeFocused();await expect(page.getByRole('link',{name:'My orders',exact:true})).toBeHidden()
 await page.screenshot({path:`/tmp/restringing-design-home-${test.info().project.name}.png`})
})

test('customers can find directions and contact a stringer from results and profile', async ({page}) => {
 const address = '8 Example Road, Dublin, D02 XY12'
 const shop = {id:shopID,name:'Example Workshop',area:'Dublin',county:'Dublin',description:'',booking_available:true,
  public_identity:{name:'Example Workshop',trader_status:'Sole trader',address,phone:'+353 1 234 5678',email:'workshop@example.invalid'}}
 await dashboardAPI(page)
 await page.route('**/api/v1/stringers?*', route => route.fulfill({json:{data:[shop],page:1,page_size:12,total:1}}))
 await page.route('**/api/v1/stringers/'+shopID, route => route.fulfill({json:shop}))
 await page.route('**/api/v1/stringers/'+shopID+'/services', route => route.fulfill({json:[]}))
 await page.goto('/search?location=D02XY12')
 for (const profile of [false,true]) {
  if (profile) await page.getByRole('link',{name:'View profile'}).click()
  else await page.locator('.directory-detail summary').click()
  await expect(page.getByText(address,{exact:true})).toBeVisible()
  await expect(page.getByRole('link',{name:'Get directions'})).toHaveAttribute('href','https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(address))
  await expect(page.getByRole('link',{name:/Call \+353/})).toHaveAttribute('href','tel:+35312345678')
  await expect(page.getByRole('link',{name:'workshop@example.invalid'})).toHaveAttribute('href','mailto:workshop@example.invalid')
 }
})

test('keyboard search opens matching listings and reaches booking from details', async ({page}) => {
  const fixture = await dashboardAPI(page)
  const longName = 'Carrickmines Community Racket Workshop and Restringing Service'
  const shop = { ...fixture.businesses[0], name: longName, area: 'Carrickmines' }
  const other = { ...fixture.businesses[1], area: 'Sandyford' }
  await page.route('**/api/v1/stringers?*', route => {
    const query = new URL(route.request().url()).searchParams.get('q')
    const data = query === 'Carrickmines' ? [shop, other] : [other]
    return route.fulfill({ json: { data, total: data.length, page: 1, page_size: 12 } })
  })
  await page.route('**/api/v1/stringers/*/services', route => route.fulfill({
    json: route.request().url().includes(shopID) ? [fixture.service] : [],
  }))
  await page.goto('/')
  const field = page.getByRole('searchbox', { name: 'Town or Eircode' })
  await field.fill('Carrickmines')
  await field.press('Enter')
  await expect(page).toHaveURL('/search?location=Carrickmines')
  await expect(page.getByRole('heading', { name: 'Stringers near Carrickmines' })).toBeVisible()
  const matching = page.getByRole('article').filter({ has: page.getByRole('heading', { name: longName }) })
  await expect(matching.getByText('Labour from €15.00')).toBeVisible()
  await expect(page.getByRole('article').filter({ hasText: other.name }).getByText(/Labour from/)).toHaveCount(0)
  const details = matching.getByText('Listing details', { exact: false })
  await details.focus()
  await page.keyboard.press('Enter')
  const book = matching.getByRole('link', { name: 'Book a restring' })
  await expect(book).toHaveAttribute('href', `/stringers/${shopID}/book`)
  const profile = matching.getByRole('link', { name: 'View profile' })
  await expect(profile).toHaveAttribute('href', `/stringers/${shopID}`)
  await profile.focus()
  await expect(profile).toHaveCSS('outline-style', 'solid')
  await expect(profile).toHaveCSS('color', 'rgb(255, 255, 255)')
  await profile.hover()
  await expect(profile).toHaveCSS('background-color', 'rgb(57, 33, 46)')
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('homepage previews sport-specific prices and carries the sport into a location search', async ({page}) => {
  const { businesses, service } = await dashboardAPI(page)
  const shop = { ...businesses[0], booking_available: true }
  await page.route('**/api/v1/stringers?*', route => {
    const params = new URL(route.request().url()).searchParams
    const data = params.get('sport') === 'badminton' ? [shop] : []
    return route.fulfill({ json: { data, total: data.length, page: 1, page_size: 12 } })
  })
  await page.route('**/api/v1/stringers/*/services', route => route.fulfill({
    json: [service, { ...service, id: 'second', sport: 'badminton', labour_cents: 2050 }],
  }))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'No stringers found' })).toBeVisible()
  const sport = page.getByRole('button', { name: 'Badminton' })
  await sport.press('Enter')
  await expect(sport).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Labour from €20.50')).toBeVisible()
  await expect(page.getByRole('link', { name: /Browse all/ })).toHaveAttribute('href', '/search?sport=badminton')
  const profile = page.getByRole('button', { name: /View profile/ })
  await profile.press('Enter')
  await expect(page.getByRole('link', { name: 'Book a restring' })).toHaveAttribute('href', `/stringers/${shopID}/book`)
  await expect(page.getByRole('link', { name: 'Full profile' })).toHaveAttribute('href', `/stringers/${shopID}`)
  const field = page.getByRole('searchbox', { name: 'Town or Eircode' })
  await field.fill('D18')
  await field.press('Enter')
  await expect(page).toHaveURL('/search?location=D18&sport=badminton')
  await expect(page.getByRole('heading', { name: 'Stringers near D18' })).toBeVisible()
  await expect(page.getByText('Labour from €20.50')).toBeVisible()
  await page.getByText('Filters · badminton').click()
  await expect(page.getByRole('button', { name: 'Badminton' })).toHaveAttribute('aria-pressed', 'true')
})
