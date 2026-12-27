// Exercise production H2 bundles in a private tmpdir. Never write out phone inputs.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, webkit, type Page } from 'playwright-core'
import { build, preview } from 'vite'
import { createRecorder, createSim, runReplay } from '../../src/sim'
import type { Replay } from '../../src/contract'

async function download(page: Page) {
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('#save')])
  const buffer = await readFile(await d.path())
  const replay = JSON.parse(buffer.toString()) as Replay & { trialFrames?: { frames: number }, startup?: {
    samples: number[][], audioReturned?: number, audioRequest?: number, launchClipCached?: number,
    contextCreated?: number, contextRequest?: number,
    graphConnected: number, clipsRequested: number, beforeResume: number, resumeReturned: number,
    cueScheduled: number, columns: string[],
  } }
  assert.equal(runReplay(replay).ok, true)
  return { buffer, replay }
}

async function smoke(base: string, engine: 'chrome' | 'webkit') {
  const browser =
    engine === 'chrome'
      ? await chromium.launch({ channel: 'chrome' })
      : await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true })
    page.setDefaultTimeout(12000)
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', msg => {
      if (/Shader Error|VALIDATE_STATUS false|INVALID_OPERATION/.test(msg.text())) errors.push(msg.text())
    })
    const fetched: string[] = []
    page.on('request', req => fetched.push(req.url()))
    const shot = async (name: string) => {
      if (process.env.H2_SHOTS && engine === 'chrome') {
        await page.screenshot({ path: join(process.env.H2_SHOTS, name + '.png') })
      }
    }
    await page.goto(base + 'h2.html?lang=en')
    await page.waitForSelector('nav button')
    assert.equal(await page.locator('nav button').count(), 2)
    await page.waitForSelector('#space[data-ice=ready]')
    assert.ok((await page.title()).endsWith('H2.5'))
    await page.waitForSelector('#space[data-scenery=ready]')
    assert.ok(fetched.some(x => x.includes('rift-v1')))
    assert.ok(!fetched.some(x => /heliostat|umbra-sky/.test(x)))
    for (const lang of ['en', 'zh-CN']) {
      assert.equal(await page.locator('html').getAttribute('lang'), lang)
      assert.ok(
        await page
          .locator('#lobby')
          .evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1),
      )
      await shot('menu-' + lang)
      await page.tap('#lang')
    }
    await page.tap('[data-clip=corona]')
    await page.waitForSelector('#space[data-ice=off]')
    await page.tap('#launch')
    await page.waitForFunction(() => Number(document.querySelector('#tick')!.textContent!.slice(1)) >= 132)
    await page.tap('#pause')
    const live = (await download(page)).replay
    assert.equal(live.init.levelId, 'corona')
    assert.ok(live.trialFrames?.frames)
    assert.ok(live.startup?.samples.length)
    assert.equal(live.startup.samples[0][0], 0)
    assert.ok(typeof live.startup.audioReturned === 'number')
    const boot = live.startup
    assert.ok(typeof boot.contextCreated === 'number')
    assert.equal(boot.columns[6], 'renderedTick')
    assert.ok(boot.samples.some(row => row[0] <= 120 && row[6] >= 120))
    const audio = [boot.audioRequest!, boot.contextRequest!, boot.contextCreated, boot.graphConnected,
      boot.clipsRequested, boot.beforeResume, boot.resumeReturned, boot.cueScheduled, boot.audioReturned!]
    assert.ok(audio.every(Number.isFinite))
    assert.deepEqual(audio, [...audio].sort((a, b) => a - b))
    // Time before unlock and the first RAF cannot accrue simulation steps.
    for (const [tick, sinceLaunch] of boot.samples) {
      assert.ok(tick <= Math.ceil((sinceLaunch - boot.audioReturned!) * .06) + 1)
    }
    console.log(engine, 'unlock / context ms', boot.audioReturned! - boot.audioRequest!,
      boot.contextCreated - boot.contextRequest!, 'cached', boot.launchClipCached !== undefined,
      'first frames', boot.samples.slice(0, 3))
    await page.tap('#back')
    await page.setViewportSize({ width: 390, height: 844 })
    for (const [id, t] of [
      ['ice', 2829],
      ['ice', 9300],
      ['corona', 9370],
      ['corona', 2228],
      ['corona', 2255],
      ['corona', 2533],
      ['corona', 7683],
      ['corona', 9412],
    ] as const) {
      await page.goto(base + 'h2.html?sample=1&lang=zh&level=' + id + '&at=' + t)
      await page.waitForSelector('#panel.folded')
      await page.waitForFunction((t) => document.querySelector('#tick')!.textContent!.endsWith('t' + t), t)
      await page.waitForSelector('#space[data-' + id + '=ready]')
      await page.waitForSelector('#space[data-scenery=ready]')
      await shot(id + t)
      await page.tap('#fold')
      assert.equal((await download(page)).replay.ticks, t)
      await page.locator('#seek').evaluate((e) => {
        const seek = e as HTMLInputElement
        seek.value = seek.max
        seek.dispatchEvent(new Event('change'))
      })
      const { replay } = await download(page)
      assert.equal(replay.init.levelId, id)
      assert.equal(replay.sim, 'h2.3')
      assert.equal(replay.ticks, 10800)
      assert.equal(replay.final.stats?.hullLeft, 3)
      assert.equal(replay.hashes.length, 180)
      assert.equal(replay.trialFrames, undefined)
      assert.equal(await page.locator('#retry').isVisible(), false)
      if (t !== 2829) continue
      await page.tap('#back')
      await page.tap('[data-clip=corona]')
      // Historical files identify the simulation only by header, even
      // after a version change and cross-stage import.
      const old = createSim({ ...replay.init, h2Revision: 'h2.2' })
      const recorder = createRecorder(old.init)
      for (const input of runReplay(replay).inputs) recorder.step(old, input)
      const archive = recorder.finish(old)
      const headerOnly = { ...archive, init: { ...archive.init } }
      delete headerOnly.init.h2Revision
      const buffer = Buffer.from(JSON.stringify(headerOnly))
      await page.locator('#file').setInputFiles({ name: 'flight.json', mimeType: 'application/json', buffer })
      await page.waitForSelector('#pause')
      await page.tap('#pause')
      assert.equal(await page.getAttribute('#seek', 'max'), '10800')
      await page.locator('#seek').evaluate(e => {
        ;(e as HTMLInputElement).value = '6040'
        e.dispatchEvent(new Event('change'))
      })
      assert.equal((await download(page)).replay.ticks, 6040)
      await page.tap('#resume')
      await page.tap('#pause')
      const resumed = (await download(page)).replay
      assert.equal(resumed.init.levelId, 'ice')
      assert.equal(resumed.sim, 'h2.2')
      assert.equal(resumed.trialFrames, undefined)
      assert.ok(resumed.meta.note?.includes('takeover at 6040'))
      assert.ok(resumed.ticks >= 6040 && resumed.ticks < 10800)
      await page.tap('#back')
      assert.equal(await page.locator('[data-clip=corona]').getAttribute('aria-pressed'), 'true')
    }
    const iceModel = /ice-v3[^/]*\.glb/
    await page.route(iceModel, route => route.fulfill({ status: 503, body: '' }))
    await page.goto(base + 'h2.html?level=ice&sample=1&at=2829')
    await page.waitForSelector('#space[data-ice=fallback]')
    await page.waitForSelector('#panel.folded')
    await shot('fallback')
    await page.unroute(iceModel)
    const coronaModel = /corona-v2[^/]*\.glb/
    await page.route(coronaModel, route => route.abort())
    await page.goto(base + 'h2.html?level=corona')
    await page.waitForSelector('#space[data-corona=fallback]')
    await page.unroute(coronaModel)
    await page.tap('[data-clip=corona]')
    await page.waitForSelector('#space[data-corona=ready]')
    await page.waitForSelector('#space[data-ice=off]')
    await page.locator('nav').evaluate(nav => {
      for (const id of ['ice','corona','ice','corona'])
        nav.querySelector<HTMLButtonElement>('[data-clip=' + id + ']')!.click()
    })
    await page.waitForSelector('#space[data-ice=off]')
    await page.waitForSelector('#space[data-corona=ready]')
    await page.waitForSelector('#space[data-scenery=ready]')
    await page.tap('[data-clip=ice]')
    await page.waitForSelector('#space[data-ice=ready]')
    await page.waitForSelector('#space[data-scenery=ready]')
    fetched.length = 0
    await page.goto(base + 'h2.html?level=ice&quality=low')
    await page.waitForSelector('#space[data-scenery=ready]')
    assert.ok(!fetched.some(x => /frost.*webp/.test(x)))
    await page.goto(base + 'h2.html?level=corona&quality=high&sample=1&at=10200')
    await page.waitForSelector('#space[data-scenery=ready][data-corona=ready]')
    await page.waitForSelector('#panel.folded')
    await page.goto(base + 'h2.html?level=corona&scenery=legacy')
    await page.waitForSelector('#space[data-scenery=off][data-corona=ready]')
    for (const [id, fault] of [['ice', /rift-v1.*\.glb/], ['corona', /umbra-sky.*\.webp/]] as const) {
      await page.route(fault, route => route.abort())
      await page.goto(base + 'h2.html?level=' + id)
      await page.waitForSelector('#space[data-scenery=fallback][data-' + id + '=ready]')
      await page.unroute(fault)
      await page.tap('[data-clip=' + id + ']')
      await page.waitForSelector('#space[data-scenery=ready]')
    }
    // Restricted webviews can disable workers. Gestures still unlock audio.
    await page.addInitScript(() => Object.defineProperty(window, 'Worker', { value: undefined }))
    await page.goto(base + 'h2.html?level=ice&units=legacy')
    await page.tap('#launch')
    await page.waitForFunction(() => document.querySelector('#tick')!.textContent!.length >= 3)
    await page.tap('#pause')
    const unprepared = (await download(page)).replay.startup
    assert.ok(unprepared?.contextCreated !== undefined)
    assert.equal(unprepared.launchClipCached, undefined)
    assert.deepEqual(errors, [])
    console.log(
      engine,
      'H2 320px EN/ZH, live export, both complete runs, seek, replay, takeover and return OK',
    )
  } finally {
    await browser.close()
  }
}
const dir = await mkdtemp(join(tmpdir(), 'sf2-h2-test-'))
try {
  await build({ mode: 'h2', logLevel: 'error', build: { outDir: dir } })
  const server = await preview({
    mode: 'h2',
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
