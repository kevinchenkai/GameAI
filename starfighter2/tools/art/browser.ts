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
    diagnostics?: {
      units: string
      worldDpr: number
      hudDpr: number
      playback: boolean
      shadows: boolean
      contextLosses: number
      baseline?: { fps: number; count: number }
      musicSession: { starts: number; failures: number; resyncs: number }
      frames: ReturnType<FrameMeter['report']>
    }
  }
  assert.equal(runReplay(data).ok, true, 'browser and Node disagree')
  return data
}
async function interruptGraphics(page: Page) {
  const extension = await page.evaluateHandle(() => {
    const gl = document.querySelector<HTMLCanvasElement>('#space')!.getContext('webgl2')!
    const ext = gl.getExtension('WEBGL_lose_context')
    if (!ext) throw Error('Cannot exercise context loss')
    ext.loseContext()
    return ext
  })
  await page.waitForSelector('main[data-screen=paused] #graphics-status')
  const before = await download(page)
  assert.equal(before.diagnostics?.contextLosses, 1)
  assert(await page.locator('#continue').isDisabled())
  await page.keyboard.press('p')
  await page.keyboard.press('r')
  assert.equal(await page.locator('#music').getAttribute('data-status'), 'idle')
  await extension.evaluate((ext) => ext.restoreContext())
  await extension.dispose()
  await page.waitForSelector('main[data-screen=paused] #continue:enabled')
  assert(await page.locator('#graphics-status').isHidden())
  assert.deepEqual((await download(page)).final, before.final)
  await page.locator('#continue').tap()
  await page.waitForFunction(
    (tick) => document.querySelector('progress')!.value * 3600 > tick + 5,
    before.ticks,
  )
  await page.waitForSelector('#music[data-status=playing]')
  // Check pixels in a frame callback while the live WebGL drawing buffer is available.
  await page.waitForFunction(() => {
    const gl = document.querySelector<HTMLCanvasElement>('#space')!.getContext('webgl2')!
    const pixel = new Uint8Array(4)
    gl.readPixels(
      gl.drawingBufferWidth >> 1,
      gl.drawingBufferHeight >> 1,
      1,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      pixel,
    )
    return pixel[3] > 0
  })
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
    const tracks: string[] = []
    page.on('request', (r) => {
      if (r.url().includes('.mp3')) tracks.push(r.url())
    })
    await page.goto(base + '?perf=1&guide=0&baseline=1')
    await page.waitForFunction(() => document.querySelector('#baseline')?.textContent?.includes('FPS'))
    assert.equal(tracks.length, 1, 'preload once in hangar')
    await page.waitForSelector('[data-units=blender]')
    assert.equal(await page.evaluate(() => '__sf2' in window), false)
    assert.equal(await page.locator('#music').getAttribute('data-status'), 'idle')
    await page.locator('#start').click()
    await page.waitForSelector('#music[data-status=playing]')
    await page.locator('#music').click()
    await page.waitForSelector('#music[data-status=off]')
    assert.equal(await page.locator('#sound').getAttribute('data-status'), 'ready')
    await page.locator('#music').click()
    await page.waitForSelector('#music[data-status=playing]')
    assert.equal(tracks.length, 1)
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
    assert.equal(await page.locator('#music').getAttribute('data-status'), 'idle')
    const first = await download(page)
    const inputs = runReplay(first).inputs
    assert(inputs.some((i) => i.dragDx !== 0))
    assert(inputs.some((i) => i.axisX === -1))
    assert.equal(inputs.filter((i) => i.fire === 'mouse').length, 1)
    assert(first.diagnostics?.frames.all?.count)
    assert.equal(first.diagnostics.shadows, true)
    assert(first.diagnostics.baseline && first.diagnostics.baseline.count > 10)
    assert(first.diagnostics.musicSession.starts >= 2)
    assert.equal(first.diagnostics.musicSession.failures, 0)
    assert.equal(first.diagnostics.playback, false)
    assert.equal(first.diagnostics.units, 'blender')
    assert(Array.isArray(first.diagnostics.frames.checkpoints))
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
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.keyboard.press('r')
    await page.waitForFunction(() => Number(document.querySelector('progress')?.value) < 0.022)
    await page.locator('#desktop-controls').waitFor()
    await page.keyboard.press('Space')
    await page.waitForFunction(() => document.querySelector('#prompt')?.textContent?.includes('尚未锁定'))
    await page.keyboard.down('d')
    await page.keyboard.down('Shift')
    await page.locator('#desktop-controls[data-precise]').waitFor()
    // A high-refresh render may light Shift before the next simulation tick.
    const fineStart = await page.locator('progress').evaluate((el: HTMLProgressElement) => el.value)
    await page.waitForFunction(
      (start) => document.querySelector('progress')!.value >= start + 6 / 3600,
      fineStart,
    )
    await page.keyboard.up('d')
    await page.keyboard.up('Shift')
    await page.keyboard.press('p')
    await page.locator('main[data-screen=paused]').waitFor()
    const fine = runReplay(await download(page)).inputs
    assert(fine.some((i) => i.dragDx > 0 && !i.pointerDown && i.axisX === 0))
    assert.equal(fine.filter((i) => i.fire === 'key').length, 1)
    await page.locator('#home').click()
    await page.goto(base + '?replay=pressure&at=56&perf=1&baseline=1')
    await page.locator('main[data-screen=result]').waitFor()
    assert.equal(await page.locator('#locks').textContent(), '—')
    assert.equal(await page.locator('#peak-locks').textContent(), '3')
    assert.equal(await page.locator('#multi').textContent(), '1')
    assert.equal(await page.locator('#record').isVisible(), false)
    assert.equal(await page.locator('#flawless').isVisible(), true)
    for (const [width, height] of [
      [402, 714],
      [320, 568],
      [568, 320],
      [844, 390],
      [1024, 768],
    ]) {
      await page.setViewportSize({ width, height })
      const fits = await page.locator('#panel').evaluate((panel) => {
        const rect = panel.getBoundingClientRect()
        return [...panel.querySelectorAll('button, dt, dd, h2, #metrics, #phase')].every((node) => {
          const box = node.getBoundingClientRect()
          return (
            box.top >= rect.top - 1 &&
            box.bottom <= rect.bottom + 1 &&
            box.left >= rect.left - 1 &&
            box.right <= rect.right + 1
          )
        })
      })
      assert(fits, 'result panel clipped at ' + width + 'x' + height)
    }
    const watched = await download(page)
    assert(watched.diagnostics?.playback)
    assert(watched.diagnostics.baseline?.count)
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
    const phone = await browser.newPage({
      viewport: { width: 402, height: 714 },
      deviceScaleFactor: 3,
      hasTouch: true,
      isMobile: true,
      acceptDownloads: true,
    })
    phone.on('pageerror', (e) => errors.push(e.message))
    const phoneTracks: string[] = []
    phone.on('request', (req) => {
      if (req.url().includes('.mp3')) phoneTracks.push(req.url())
    })
    await phone.goto(base + '?quality=low&perf=1&shadows=0')
    await phone.waitForSelector('#space[data-units="blender"][data-world-dpr="2"]')
    assert.equal(await phone.locator('#desktop-controls').getAttribute('hidden'), '')
    await phone.locator('#start').tap()
    await phone.waitForSelector('#music[data-status=playing]')
    await phone.locator('#sound').tap()
    await phone.waitForSelector('#music[data-status=idle]')
    await phone.locator('#sound').tap()
    await phone.waitForSelector('#music[data-status=playing]')
    await phone.waitForSelector('#space[data-world-dpr="1.5"]')
    await phone.waitForFunction(() => Number(document.querySelector('progress')?.value) > 0.04)
    await phone.locator('#pause').tap()
    const compact = await download(phone)
    assert.equal(compact.diagnostics?.worldDpr, 1.5)
    assert.equal(compact.diagnostics.hudDpr, 2)
    assert.equal(compact.diagnostics.shadows, false)
    assert.equal(compact.diagnostics.contextLosses, 0)
    assert.equal(
      Object.values(compact.diagnostics.frames.cadence).reduce((n, x) => n + x, 0),
      compact.diagnostics.frames.all?.count,
    )
    assert.equal(phoneTracks.length, 1)
    for (let i = 0; i < 5; i++) {
      await phone.locator('#continue').tap()
      await phone.waitForSelector('#music[data-status=playing]')
      await phone.evaluate(() => window.dispatchEvent(new Event('pagehide')))
      await phone.waitForSelector('main[data-screen=paused] #music[data-status=idle]')
    }
    await phone.locator('#home').tap()
    await phone.waitForSelector('#space[data-world-dpr="2"]')
    await phone.locator('#music').tap()
    const beforeReload = phoneTracks.length
    await phone.reload()
    await phone.waitForSelector('#music[data-status=off]')
    await phone.locator('#start').tap()
    await phone.waitForSelector('#sound[data-status=ready]')
    assert.equal(await phone.locator('#music').getAttribute('data-status'), 'off')
    assert.equal(phoneTracks.length, beforeReload, 'disabled preference skips prefetch and decode')
    // No MP3 must still allow a full launch. Retrying should not require a page reload.
    await phone.route('**/*.mp3', (route) => route.abort())
    await phone.locator('#music').tap()
    await phone.waitForSelector('#music[data-status=unavailable]')
    await phone.waitForSelector('#sound[data-status=ready]')
    await phone.unroute('**/*.mp3')
    await phone.locator('#music').tap()
    await phone.waitForSelector('#music[data-status=playing]')
    await interruptGraphics(phone)
    await phone.close()
    assert.deepEqual(errors, [])
    console.log(engine, 'production play, pause/resize, resume, restart, music and downloads OK')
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
