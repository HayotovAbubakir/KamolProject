/**
 * Quick UI smoke test (Playwright). Run: node scripts/ui-audit.mjs
 * Uses installed Google Chrome by default (PW_CHANNEL=chrome).
 */
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BASE = process.env.UI_AUDIT_URL || 'http://localhost:5173'
const OUT = path.join(__dirname, '..', 'tmp', 'ui-audit')

const routes = [
  '/',
  '/projects',
  '/services',
  '/about',
  '/studio',
  '/faq',
  '/contact',
  '/owner?tab=chat',
  '/cart',
]

async function pageMetrics(page) {
  return page.evaluate(() => {
    const doc = document.documentElement
    const overflowX =
      doc.scrollWidth > doc.clientWidth + 1 ||
      document.body.scrollWidth > document.body.clientWidth + 1
    return {
      overflowX,
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      title: document.title,
    }
  })
}

async function auditPhoneSignIn(page, screenshotName) {
  let sendCount = 0
  await page.route('**/api/auth/login/phone/start', async (route) => {
    sendCount += 1
    await new Promise((resolve) => setTimeout(resolve, 400))
    await route.fulfill({
      status: 502,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'eskiz_auth_http_401' }),
    })
  })

  await page.locator('.account-trigger').click()
  await page.locator('.account-guest-signin').click()
  const modal = page.locator('.modal-backdrop')
  await modal.waitFor({ state: 'visible', timeout: 5000 })
  await page.waitForFunction(() => {
    const panel = document.querySelector('.modal-panel')
    return panel && panel.getAnimations().every((animation) => animation.playState !== 'running')
  })
  const phoneTrigger = page.locator('.auth-phone-login-trigger')
  await phoneTrigger.waitFor({ state: 'visible', timeout: 5000 })

  const metrics = await page.evaluate(() => {
    const trigger = document.querySelector('.auth-phone-login-trigger')
    const rect = trigger?.getBoundingClientRect()
    return {
      viewportWidth: document.documentElement.clientWidth,
      pageWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
      triggerWidth: rect?.width || 0,
      triggerRight: rect?.right || 0,
    }
  })
  if (metrics.pageWidth > metrics.viewportWidth + 1 || metrics.triggerRight > metrics.viewportWidth + 1) {
    throw new Error(`Phone sign-in overflows viewport: ${JSON.stringify(metrics)}`)
  }
  await page.screenshot({ path: path.join(OUT, screenshotName), fullPage: false })
  await phoneTrigger.click()
  await page.locator('#login-phone').waitFor({ state: 'visible', timeout: 5000 })

  const phone = page.locator('#login-phone')
  const submit = modal.locator('button[type="submit"]')
  await submit.click()
  const blankRejected = !(await phone.evaluate((input) => input.validity.valid))
  if (!blankRejected || sendCount !== 0) {
    throw new Error('Empty phone number was not rejected by the form')
  }
  await phone.fill('901234567')
  await submit.click()
  const disabledWhileSending = await submit.isDisabled()
  await submit.click({ force: true })
  await modal.locator('.form-error').waitFor({ state: 'visible', timeout: 5000 })
  const message = await modal.locator('.form-error').innerText()
  if (!disabledWhileSending || sendCount !== 1 || !message.includes('401')) {
    throw new Error(
      `Unexpected Eskiz 401 handling: ${JSON.stringify({ disabledWhileSending, sendCount, message })}`,
    )
  }
  await page.unroute('**/api/auth/login/phone/start')
  return { ...metrics, sendCount, displayedEskizAuthError: true }
}

const browser = await chromium.launch({ headless: true, channel: process.env.PW_CHANNEL || 'chrome' })
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
const page = await context.newPage()
const report = []

await mkdir(OUT, { recursive: true })
await page.route('**/api/boot', (route) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      user: null,
      projects: [],
      savedIds: [],
      cartItems: [],
      notifications: [],
      purchases: [],
      purchaseIds: [],
      unreadChatCount: 0,
      publicConfig: { googleClientId: 'ui-audit-client' },
    }),
  }),
)

for (const route of routes) {
  const url = `${BASE}${route}`
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await page.waitForTimeout(500)
    const metrics = await pageMetrics(page)
    const slug = route.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'home'
    await page.screenshot({ path: path.join(OUT, `${slug}.png`), fullPage: true })
    report.push({ url, ok: !metrics.overflowX, ...metrics })
    if (route === '/') {
      report.push({
        url: `${BASE}${route}#phone-signin-desktop`,
        ok: true,
        ...(await auditPhoneSignIn(page, 'phone-signin-desktop.png')),
      })
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 })
      await page.locator('.account-trigger').waitFor({ state: 'visible', timeout: 10000 })
      report.push({
        url: `${BASE}${route}#phone-signin-mobile`,
        ok: true,
        ...(await auditPhoneSignIn(page, 'phone-signin-mobile.png')),
      })
      await page.setViewportSize({ width: 1280, height: 800 })
    }
  } catch (err) {
    report.push({ url, ok: false, error: String(err) })
  }
}

await browser.close()
await writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2))
const failed = report.filter((r) => !r.ok)
console.log(JSON.stringify({ base: BASE, total: report.length, failed: failed.length, report }, null, 2))
process.exit(failed.length ? 1 : 0)
