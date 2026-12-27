// H1 owns its temporary bundle. Leave both release dist/ and .checks/ alone.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, webkit, type Page } from 'playwright-core'
import { build, preview } from 'vite'
import { H1, runReplay } from '../../src/sim'
import type { Replay } from '../../src/contract'

async function download(page: Page) {
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('#save')])
  const buffer = await readFile(await d.path())
  const replay = JSON.parse(buffer.toString()) as Replay
  assert.equal(runReplay(replay).ok, true)
  return { buffer, replay }
}

// Capture actual calls on the overlay, including any duplicate score from the shared pass.
async function checkCaptions(page: Page, base: string) {
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype
    const draw = proto.fillText
    proto.fillText = function (value, x, y, maxWidth) {
      if (this.canvas.id === 'marks' && /前方|ahead|停火|闭甲|SEALED|OFF|拆核|Core \+/.test(value)) {
        this.canvas.dataset.labels = (this.canvas.dataset.labels ?? '') + '|' + value
      }
      if (maxWidth === undefined) draw.call(this, value, x, y)
      else draw.call(this, value, x, y, maxWidth)
    }
  })
  for (const [width, height, id, tick, lang, labels] of [
    [390, 844, 'anchors', 2835, 'zh', ['前方 9 发']],
    [375, 817, 'anchors', 2912, 'en', ['6 ahead', '6 ahead']],
    [402, 714, 'eclipse', 9402, 'zh', ['左炮停火 +200']],
    [320, 568, 'sealed', 9428, 'en', ['L-GUN OFF +200', 'SEALED 2.2s']],
  ] as const) {
    await page.setViewportSize({ width, height })
    await page.goto(base + 'h1.html?lang=' + lang + '&clip=h1-' + id + '&at=' + tick + '&sample=1')
    await page.waitForSelector('#marks[data-labels]')
    const draws = (await page.getAttribute('#marks', 'data-labels'))!.split('|').slice(1)
    assert.deepEqual(draws.slice(0, labels.length), labels)
    assert.ok(!draws.some((label) => label.includes('拆核') || label.includes('Core +')))
  }
}

async function smoke(base: string, engine: 'chrome' | 'webkit') {
  const browser =
    engine === 'chrome'
      ? await chromium.launch({ channel: 'chrome' })
      : await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true })
    page.setDefaultTimeout(7000)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(base + 'h1.html?lang=en')
    await page.waitForSelector('nav button')
    assert.equal(await page.locator('nav button').count(), 5)
    for (const [width, height] of [
      [320, 568],
      [375, 817],
      [390, 844],
      [402, 714],
      [1280, 800],
    ]) {
      await page.setViewportSize({ width, height })
      assert.ok(
        await page
          .locator('#lobby')
          .evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1),
        width + ' menu overflow',
      )
    }
    await page.setViewportSize({ width: 375, height: 817 })
    await page.tap('#lang')
    await page.tap('#sound')
    await page.tap('[data-clip=h1-anchors]')
    await page.tap('#b')
    await page.tap('#launch')
    await page.waitForSelector('#pause')
    await page.mouse.move(180, 490)
    await page.mouse.down()
    await page.mouse.move(105, 390, { steps: 4 })
    await page.mouse.up()
    await page.tap('#pause')
    const { replay: live } = await download(page)
    assert.equal(live.init.levelId, 'h1-score')
    assert.ok(runReplay(live).inputs.some((i) => i.dragDx < 0))
    await page.tap('#back')
    for (const [id, tick] of Object.entries({
      'h1-gates': 1190,
      'h1-score': 2850,
      'h1-breaker': 9320,
      'h1-echo': 440,
      'h1-sealed': 9450,
      'h1-eclipse': 9440,
      'h1-anchors': 2843,
    } as const)) {
      await page.goto(base + 'h1.html?lang=zh&clip=' + id + '&at=' + tick)
      await page.waitForSelector('#panel.folded')
      await page.tap('#fold')
      const { replay } = await download(page)
      assert.equal(replay.init.levelId, id)
      assert.equal(replay.ticks + H1[id as keyof typeof H1].offset, tick)
    }
    await page.locator('#seek').evaluate((e) => {
      ;(e as HTMLInputElement).value = '24'
      e.dispatchEvent(new Event('change'))
    })
    const { replay, buffer } = await download(page)
    assert.equal(replay.ticks, 24)
    await page.tap('#compare')
    await page.waitForSelector('#panel')
    const { replay: paired } = await download(page)
    assert.equal(paired.init.levelId, 'h1-score')
    assert.equal(paired.inputs, replay.inputs)
    await page.tap('#back')
    await page.setInputFiles('#file', { name: 'trial.json', mimeType: 'application/json', buffer })
    await page.waitForSelector('#panel')
    assert.equal((await download(page)).replay.final.hash, replay.final.hash)
    await page.tap('#resume')
    await page.waitForFunction(() => Number(document.querySelector('#tick')?.textContent?.slice(1)) > 2200)
    await page.tap('#pause')
    const next = (await download(page)).replay
    assert.ok(next.ticks > 24)
    assert.equal(next.init.levelId, 'h1-anchors')
    await page.tap('#retry')
    await page.tap('#pause')
    await page.tap('#back')
    await page.goto(base + 'h1.html?lang=zh&clip=h1-sealed&sample=1&at=9476')
    await page.tap('#fold')
    assert.match(await page.innerText('#summary'), /拆核 1/)
    await page.locator('#seek').evaluate((e) => {
      const range = e as HTMLInputElement
      range.value = range.max
      range.dispatchEvent(new Event('change'))
    })
    const full = (await download(page)).replay
    assert.equal(full.final.stats?.coresBroken, 2)
    assert.equal(full.final.stats?.hullLeft, 3)
    assert.deepEqual(
      await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('sf2.best.'))),
      [],
    )
    await checkCaptions(page, base)
    assert.deepEqual(errors, [])
    console.log(
      engine,
      'H1 · menu, flight, seven timelines, seek, paired run, import, takeover and restart OK',
    )
  } finally {
    await browser.close()
  }
}
const dir = await mkdtemp(join(tmpdir(), 'sf2-h1-test-'))
try {
  await build({ mode: 'h1', logLevel: 'error', build: { outDir: dir } })
  const server = await preview({
    mode: 'h1',
    logLevel: 'error',
    build: { outDir: dir },
    preview: { port: 0, host: '127.0.0.1', open: false },
  })
  try {
    for (const engine of ['chrome', 'webkit'] as const) await smoke(server.resolvedUrls!.local[0], engine)
  } finally {
    await server.close()
  }
} finally {
  await rm(dir, { recursive: true, force: true })
}
