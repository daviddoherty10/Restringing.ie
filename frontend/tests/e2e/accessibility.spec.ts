import {test,expect} from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {catalogueAPI,catalogueID} from './catalogue-fixture.ts'
test('privacy and reporting pages have labelled controls, keyboard access and no axe violations', { tag: '@mobile-only' }, async({page})=>{
 await catalogueAPI(page)
 await page.route('**/api/v1/me/privacy-requests*',route=>route.fulfill({json:[]}))
 await page.setViewportSize({width:320,height:740})
 for(const path of ['/account/privacy','/report-content','/manage/trader','/manage/financial','/','/search','/signin']){
  await page.goto(path);await page.getByRole('heading',{level:1}).waitFor()
  await page.keyboard.press('Tab');await expect(page.getByRole('link',{name:'Skip to main content'})).toBeFocused();await page.keyboard.press('Enter');await expect(page.locator('#main-content')).toBeFocused()
  const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();expect(result.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>({html:n.html,summary:n.failureSummary}))}))).toEqual([])
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 }
 await page.goto('/account/privacy');await page.screenshot({path:'/tmp/restringing-privacy-mobile.png',fullPage:true})
})

test('keyboard pagination keeps focus on the directory results', async ({ page }) => {
  await catalogueAPI(page)
  const listings = Array.from({ length: 13 }, (_, index) => ({
    id: catalogueID(index + 1),
    name: `Preview stringer ${index + 1}`,
    area: 'Dublin',
    county: 'Dublin',
    booking_available: false,
  }))
  await page.route('**/api/v1/stringers?*', route => {
    const currentPage = Number(new URL(route.request().url()).searchParams.get('page'))
    return route.fulfill({ json: {
      data: listings.slice((currentPage - 1) * 12, currentPage * 12),
      total: listings.length,
      page: currentPage,
      page_size: 12,
    } })
  })

  await page.goto('/search')
  const heading = page.getByRole('heading', { name: 'Stringer directory' })
  for (const [button, firstResult] of [['Next', 13], ['Previous', 1]] as const) {
    const pager = page.getByRole('button', { name: button, exact: true })
    await pager.scrollIntoViewIfNeeded()
    await pager.evaluate(element => element.focus({ preventScroll: true }))
    await expect(pager).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: `Preview stringer ${firstResult}`, exact: true })).toBeVisible()
    await expect(heading).toBeFocused()
    await expect.poll(async () => {
      const header = await page.getByRole('banner').boundingBox()
      const results = await heading.boundingBox()
      return Boolean(header && results && results.y >= header.y + header.height)
    }).toBe(true)
  }
})
