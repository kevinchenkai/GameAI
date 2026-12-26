// Photographs the homepage 3D scene for the static poster and the social preview, so the
// still and the live scene line up when one fades into the other.
//
//   python3 -m http.server 8795            (from the repository root)
//   node poster.mjs OUT_DIR [PAGE_URL]
//
// Needs Google Chrome, starfighter2/node_modules (playwright-core), cwebp and macOS sips.
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const require = createRequire(new URL('../../starfighter2/package.json', import.meta.url))
const { chromium } = require('playwright-core')
const [, , out, url = 'http://127.0.0.1:8795/index.html'] = process.argv
if (!out) throw new Error('usage: node poster.mjs OUT_DIR [PAGE_URL]')
mkdirSync(out, { recursive: true })
const tmp = mkdtempSync(join(tmpdir(), 'poster-'))

const phone = { deviceScaleFactor: 3, isMobile: true, hasTouch: true }
const SHOTS = [
  // name, viewport, webp widths; the page draws title and top shade itself
  { name: 'studio-hero', context: { viewport: { width: 1264, height: 1000 }, deviceScaleFactor: 2 }, ratio: 630 / 1200, widths: [1200, 1800] },
  { name: 'studio-hero-tall', context: { ...phone, viewport: { width: 759, height: 1000 } }, ratio: 3 / 4, widths: [1440] },
  { name: 'studio-hero-square', context: { ...phone, viewport: { width: 599, height: 1000 } }, ratio: 1, widths: [720, 1080] },
  { name: 'studio-share', context: { viewport: { width: 1264, height: 1000 }, deviceScaleFactor: 2 }, title: true }
]

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] })
try {
  await Promise.all(SHOTS.map(async ({ name, context, ratio, widths, title }) => {
    const page = await (await browser.newContext(context)).newPage()
    await page.goto(url, { waitUntil: 'load' })
    await page.addStyleTag({ content: `
      .stage { border-radius: 0 !important }
      .stage-canvas, .stage img { transition: none !important }
      .stage-toggle { display: none !important }
      ${title ? '.stage-brand { top: 28px !important; left: 44px !important } .stage-brand strong { font-size: 60px !important } .stage-brand span { font-size: 15px !important; margin-top: 6px !important }'
              : '.stage-brand, .stage::after { display: none !important }'}` })
    await page.waitForSelector('html.is-3d', { timeout: 30000 })
    await page.waitForTimeout(150)
    const png = join(tmp, `${name}.png`)
    await page.locator('#stage').screenshot({ path: png })
    if (title) {
      execFileSync('sips', ['-z', '630', '1200', '-s', 'format', 'jpeg', '-s', 'formatOptions', '88', png, '--out', join(out, `${name}.jpg`)])
    } else {
      for (const width of widths) {
        execFileSync('cwebp', ['-quiet', '-q', '84', '-m', '6', '-sharp_yuv', '-resize', String(width), String(Math.round(width * ratio)), png, '-o', join(out, `${name}-${width}.webp`)])
      }
    }
  }))
} finally {
  await browser.close()
  rmSync(tmp, { recursive: true, force: true })
}
