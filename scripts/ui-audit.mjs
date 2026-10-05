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

async function tryOpenAuth(page) {
  const loginBtn = page.getByRole('button', { name: /kirish|login|sign/i }).first()
  if (await loginBtn.isVisible().catch(() => false)) {
    await loginBtn.click()
    await page.waitForTimeout(400)
    const backdrop = page.locator('.modal-backdrop')
    await backdrop.waitFor({ state: 'visible', timeout: 5000 }).catch(() => null)
    await page.screenshot({ path: path.join(OUT, 'auth-modal.png'), fullPage: true })
    const close = page.locator('.modal-close').first()
    if (await close.isVisible()) await close.click()
    await page.waitForTimeout(300)
  }
}

const browser = await chromium.launch({ headless: true, channel: process.env.PW_CHANNEL || 'chrome' })
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
const page = await context.newPage()
const report = []

await mkdir(OUT, { recursive: true })

for (const route of routes) {
  const url = `${BASE}${route}`
  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 })
    await page.waitForTimeout(500)
    const metrics = await pageMetrics(page)
    const slug = route.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'home'
    await page.screenshot({ path: path.join(OUT, `${slug}.png`), fullPage: true })
    report.push({ url, ok: !metrics.overflowX, ...metrics })
    if (route === '/') await tryOpenAuth(page)
  } catch (err) {
    report.push({ url, ok: false, error: String(err) })
  }
}

await browser.close()
await writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2))
const failed = report.filter((r) => !r.ok)
console.log(JSON.stringify({ base: BASE, total: report.length, failed: failed.length, report }, null, 2))
process.exit(failed.length ? 1 : 0)
