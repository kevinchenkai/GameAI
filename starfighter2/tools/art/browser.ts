// Exercise the production build and check the actual downloaded files in Node.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium, webkit, type Page } from 'playwright-core'
import { preview } from 'vite'
import { runReplay } from '../../src/sim'
import type { Replay } from '../../src/contract'
import type { FrameMeter } from '../../src/engine/frames'

async function download(page: Page) {
  const pending = page.waitForEvent('download')
  await page.locator('#save').click()
  const file = await pending
  const data = JSON.parse(readFileSync(await file.path(), 'utf8')) as Replay & {
    diagnostics?: { playback: boolean; frames: ReturnType<FrameMeter['report']> }
  }
  assert.equal(runReplay(data).ok, true, 'browser and Node disagree')
  return data
}
async function check(base: string, engine: 'chrome' | 'webkit') {
  const browser =
    engine === 'chrome'
      ? await chromium.launch({ channel: 'chrome' })
      : await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(base + '?perf=1&guide=0')
    assert.equal(await page.evaluate(() => '__sf2' in window), false)
    await page.locator('#start').click()
    await page.locator('main[data-screen=playing]').waitFor()
    const rect = await page.locator('#space').boundingBox()
    assert(rect)
    await page.mouse.move(rect.x + 100, rect.y + 240)
    await page.mouse.down()
    await page.mouse.move(rect.x + 145, rect.y + 250, { steps: 8 })
    await page.mouse.up()
    await page.keyboard.down('ArrowLeft')
    await page.waitForFunction(() => Number(document.querySelector('progress')?.value) > 0.025)
    await page.keyboard.up('ArrowLeft')
    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    await page.locator('main[data-screen=paused]').waitFor()
    const first = await download(page)
    const inputs = runReplay(first).inputs
    assert(inputs.some((i) => i.dragDx !== 0))
    assert(inputs.some((i) => i.axisX === -1))
    assert.equal(inputs.filter((i) => i.fire === 'mouse').length, 1)
    assert(first.diagnostics?.frames.all?.count)
    assert.equal(first.diagnostics.playback, false)
    await page.setViewportSize({ width: 320, height: 568 })
    await page.waitForFunction(() => document.querySelector('#space')!.clientWidth <= 300)
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
    const fit = await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('#marks')!
      const pixels = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
      const controls = [...document.querySelectorAll('#panel button')].map((b) => b.getBoundingClientRect())
      return (
        pixels.data.some((v, i) => i % 4 === 3 && v > 150) &&
        controls.every((b) => b.bottom <= innerHeight && b.right <= innerWidth && b.top >= 0 && b.left >= 0)
      )
    })
    assert(fit, 'paused HUD must survive a resize')
    await page.locator('#continue').click()
    await page.waitForFunction(
      (ticks) => Number(document.querySelector('progress')?.value) * 3600 > ticks + 6,
      first.ticks,
    )
    await page.keyboard.press('r')
    await page.waitForFunction(() => Number(document.querySelector('progress')?.value) < 0.022)
    await page.locator('#pause').click()
    await page.locator('#home').click()
    await page.goto(base + '?replay=pressure&at=56&perf=1')
    await page.locator('main[data-screen=result]').waitFor()
    const watched = await download(page)
    assert(watched.diagnostics?.playback)
    assert.equal(watched.diagnostics.frames.startTick, 3360)
    assert.equal(watched.ticks, 3600)
    assert.equal(
      watched.final.hash,
      JSON.parse(readFileSync('public/replays/pressure.json', 'utf8')).final.hash,
    )
    await page.goto(base + '?replay=i1&at=8')
    await page.locator('main[data-screen=playing]').waitFor()
    await page.locator('#pause').click()
    assert.equal((await download(page)).diagnostics, undefined)
    assert.deepEqual(errors, [])
    console.log(engine, 'production play, pause/resize, resume, restart and downloads OK')
  } finally {
    await browser.close()
  }
}
const server = await preview({ logLevel: 'error', preview: { host: '127.0.0.1', port: 0, open: false } })
try {
  const base = server.resolvedUrls!.local[0]
  await check(base, 'chrome')
  await check(base, 'webkit')
} finally {
  await server.close()
}
