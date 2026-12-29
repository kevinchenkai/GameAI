// Exercise the production build and check the actual downloaded files in Node.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium, webkit, type Browser, type Page } from 'playwright-core'
import { preview } from 'vite'
import { DEFAULT_TUNING, runReplay } from '../../src/sim'
import { DRAG_UNIT, FIELD_H, FIELD_W, type Replay } from '../../src/contract'
import type { FrameMeter } from '../../src/engine/frames'

async function download(page: Page) {
  const pending = page.waitForEvent('download')
  await page.locator('#save').click()
  const file = await pending
  const data = JSON.parse(readFileSync(await file.path(), 'utf8')) as Replay & {
    diagnostics?: {
      units: string
      unitsAdoptedAt?: number
      playerAdoptedAt?: number
      playerModel: string
      startup: {
        launchMs: number
        playerRequestMs: number
        playerBytesMs: number
        playerParsedMs: number
        playerReadyMs: number
        musicStartMs: number
        musicRequestMs: number
        musicBytesMs: number
        musicDecodeMs: number
        musicReadyMs: number
      }
      qualityChanges: unknown[]
      worldDpr: number
      hudDpr: number
      playback: boolean
      shadows: boolean
      contextLosses: number
      baseline?: { fps: number; count: number }
      build: string
      musicSession: { starts: number; startTicks: number[]; resyncs: number; failures: number }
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
  for (const id of ['continue', 'home', 'mission']) assert(await page.locator('#' + id).isDisabled())
  await page.keyboard.press('p')
  await page.keyboard.press('r')
  assert.equal(await page.locator('#music').getAttribute('data-status'), 'idle')
  await extension.evaluate((ext) => ext.restoreContext())
  await extension.dispose()
  await page.waitForSelector('main[data-screen=paused] #continue:enabled')
  assert(await page.locator('#graphics-status').isHidden())
  assert(await page.locator('#home').isEnabled())
  assert.deepEqual((await download(page)).final, before.final)
  await page.locator('#continue').tap()
  await page.waitForFunction(
    (tick) => document.querySelector('progress')!.value * 10800 > tick + 5,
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

// Every visible word, label and tooltip must follow the chosen language, and nothing may be cut off.
async function readPage(page: Page) {
  return page.evaluate(() => {
    const words: string[] = [document.title]
    const cut: string[] = []
    for (const node of document.querySelectorAll<HTMLElement>('main, main *')) {
      if (!node.getClientRects().length || node.id === 'lang') continue
      words.push(node.getAttribute('aria-label') ?? '', node.title)
      const own = [...node.childNodes].filter((n) => n.nodeType === 3 && n.textContent!.trim())
      if (!own.length) continue
      words.push(...own.map((n) => n.textContent!))
      const box = node.closest('button, #panel, #strip, #desktop-controls, #level, header, #hud > div')
      const limit = (box ?? document.body).getBoundingClientRect()
      // Measure the text itself. The skewed brand mark extends beyond the header by design.
      const range = document.createRange()
      for (const part of own) {
        range.selectNodeContents(part)
        const text = range.getBoundingClientRect()
        if (text.left < Math.max(0, limit.left) - 1 || text.right > Math.min(innerWidth, limit.right) + 1)
          cut.push(node.id + ':' + part.textContent)
      }
    }
    return { lang: document.documentElement.lang, han: words.filter((w) => /[\u3400-\u9fff]/.test(w)), cut }
  })
}

async function checkBoot(browser: Browser, base: string) {
  const phone = { locale: 'en-US', viewport: { width: 320, height: 568 } }
  const page = await browser.newPage(phone)
  try {
    // Hold a valid module until the untranslated markup is present.
    let release!: () => void
    const delayed = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route('**/assets/index-*.js', async (route) => {
      await delayed
      await route.continue()
    }, { times: 1 })
    try {
      await page.goto(base, { waitUntil: 'commit' })
      await page.waitForSelector('#start', { state: 'attached' })
      assert(await page.locator('#start').isHidden())
      assert(await page.locator('#boot-error').isHidden())
      assert.doesNotMatch(await page.title(), /[\u3400-\u9fff]/)
    } finally {
      release()
    }
    await page.waitForSelector('html[data-ready] #start')
  } finally {
    await page.close()
  }

  for (const [lang, file, retry, start] of [
    ['en', 'index', 'Retry', 'Launch'],
    ['zh', 'three-core', '重新加载', '开始突袭'],
  ]) {
    // A fresh context prevents WebKit from reusing a previously loaded module.
    const page = await browser.newPage(phone)
    try {
      const url = base + '?level=m0&lang=' + lang
      // Block both modulepreload and any subsequent import retry until the user reloads.
      const pattern = '**/assets/' + file + '-*.js'
      await page.route(pattern, (route) => route.abort())
      await page.goto(url)
      await page.unroute(pattern)
      assert(await page.locator('main').isHidden(), file + ' unavailable')
      assert(await page.locator('#boot-error').isVisible())
      assert.equal(await page.locator('#retry').innerText(), retry)
      assert.match(await page.locator('#boot-message').innerText(), lang === 'en' ? /connection/ : /网络/)
      await page.locator('#retry').click()
      await page.waitForSelector('html[data-ready] #start')
      assert.equal(page.url(), url)
      assert.equal(await page.locator('#start').innerText(), start)
      assert.match(await page.locator('#mission-name').innerText(), /60 s/)
      assert(await page.locator('#boot-error').isHidden())
    } finally {
      await page.close()
    }
  }
}

// Exercise the production CSS and both real drawing buffers. On a short phone
// neither axis of the canvas has the field's scale, and the HUD overlaps it.
async function checkFullScreen(page: Page) {
  const field = await page.locator('section').boundingBox()
  assert(field && field.x > 0 && field.y > 0 && field.width < 320 && field.height < 568)
  const pixels = await page.evaluate(async ({ x, y }) => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    const world = document.querySelector<HTMLCanvasElement>('#space')!
    const marks = document.querySelector<HTMLCanvasElement>('#marks')!
    const gl = world.getContext('webgl2')!
    const corner = new Uint8Array(4)
    gl.readPixels(2, 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, corner)
    const heart = marks.getContext('2d')!.getImageData(
      Math.floor(x * marks.width / innerWidth), Math.floor(y * marks.height / innerHeight), 1, 1,
    )
    return { sky: corner[3], heart: Array.from(heart.data), hud: document.elementFromPoint(160, 530)?.id }
  }, {
    x: field.x + DEFAULT_TUNING.spawnX * field.width / FIELD_W,
    y: field.y + DEFAULT_TUNING.spawnY * field.height / FIELD_H,
  })
  assert.deepEqual(pixels, { sky: 255, heart: [255, 255, 255, 255], hud: 'space' })
  await page.mouse.move(160, 530)
  await page.mouse.down()
  await page.mouse.move(205, 470, { steps: 6 })
  await page.mouse.up()
  const released = await page.evaluate(() => document.querySelector('progress')!.value)
  await page.waitForFunction((v) => document.querySelector('progress')!.value > v, released)
  return field
}

async function checkEnglish(browser: Browser, base: string, errors: string[]) {
  const context = await browser.newContext({
    viewport: { width: 320, height: 568 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    acceptDownloads: true,
    locale: 'en-US',
  })
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  const english = async (where: string) =>
    assert.deepEqual(await readPage(page), { lang: 'en', han: [], cut: [] }, where)
  await page.goto(base + '?guide=0&perf=1')
  await page.waitForSelector('#space[data-units=blender]')
  await english('hangar')
  for (let i = 0; i < 11; i++) {
    await page.locator('#next').tap()
    await english('model ' + i)
  }
  await page.locator('#lang').tap()
  assert.equal(await page.locator('#start').textContent(), '开始任务')
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'zh-CN')
  await page.reload()
  assert.equal(await page.locator('#start').textContent(), '开始任务', 'choice survives a reload')
  await page.goto(base + '?guide=0&perf=1&lang=en')
  assert.equal(await page.locator('#start').textContent(), 'Launch', '?lang= wins over the saved choice')
  await page.locator('#lang').tap()
  assert.equal(new URL(page.url()).searchParams.get('lang'), 'zh')
  await page.locator('#lang').tap()
  assert.equal(new URL(page.url()).searchParams.get('lang'), 'en')
  for (const [width, height] of [[402, 874], [430, 932], [768, 1024]]) {
    await page.setViewportSize({ width, height })
    const overflow = await page.evaluate(() => {
      const { scrollWidth, scrollHeight } = document.documentElement
      const foot = document.querySelector('footer')!.getBoundingClientRect().bottom
      return [scrollWidth - innerWidth, scrollHeight - innerHeight, Math.max(0, foot - innerHeight)]
    })
    assert.deepEqual(overflow, [0, 0, 0], 'layout exceeds ' + width + 'x' + height)
    await english('hangar ' + width)
    await page.locator('#mission').tap()
    await english('60s hangar ' + width)
    assert.match(await page.locator('#mission-name').innerText(), /60 s/)
    await page.locator('#mission').tap()
  }
  await page.setViewportSize({ width: 320, height: 568 })
  await page.locator('#start').tap()
  await page.waitForFunction(() => document.querySelector('progress')!.value > 0.003)
  await english('playing')
  assert(await page.locator('#lang').isHidden())
  const field = await checkFullScreen(page)
  await page.locator('#pause').tap()
  await english('paused')
  const { inputs, sim, ok } = runReplay(await download(page))
  assert(ok)
  const dx = inputs.reduce((sum, i) => sum + i.dragDx, 0) / DRAG_UNIT
  const dy = inputs.reduce((sum, i) => sum + i.dragDy, 0) / DRAG_UNIT
  assert(Math.abs(dx - 45 * FIELD_W / field.width) < 1, 'HUD drag X ' + dx)
  assert(Math.abs(dy + 60 * FIELD_H / field.height) < 1, 'HUD drag Y ' + dy)
  // Change only the safe area. The paused HUD must redraw at the replay's exact player position.
  const { x, y } = sim.snapshot.player
  await page.addStyleTag({ content: 'main { --top: 36px; --bottom: 24px; }' })
  const inset = await page.locator('section').boundingBox()
  assert(inset && inset.width < field.width)
  const heart = await page.evaluate(async ({ x, y }) => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    const marks = document.querySelector<HTMLCanvasElement>('#marks')!
    return Array.from(marks.getContext('2d')!.getImageData(
      Math.floor(x * marks.width / innerWidth), Math.floor(y * marks.height / innerHeight), 1, 1,
    ).data)
  }, { x: inset.x + x * inset.width / FIELD_W, y: inset.y + y * inset.height / FIELD_H })
  assert.deepEqual(heart, [255, 255, 255, 255], 'paused heart after an inset change')
  await page.goto(base + '?replay=pressure&at=56&perf=1&lang=en')
  await page.locator('main[data-screen=result]').waitFor()
  await english('result')
  await context.close()
}

async function check(base: string, engine: 'chrome' | 'webkit') {
  const browser =
    engine === 'chrome'
      ? await chromium.launch({ channel: 'chrome' })
      : await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      acceptDownloads: true,
      locale: 'zh-CN',
    })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    const tracks: string[] = []
    page.on('request', (r) => {
      if (/\.(?:m4a|mp3)$/.test(r.url())) tracks.push(r.url())
    })
    await page.goto(base + '?perf=1&guide=0&baseline=1')
    await page.waitForFunction(() => document.querySelector('#baseline')?.textContent?.includes('FPS'))
    assert.equal(tracks.length, 1, 'preload once in hangar')
    assert.match(await page.locator('#mission-name').innerText(), /^断环突围\s*· 180 s/)
    await page.locator('#mission').click()
    assert.match(await page.locator('#mission-name').innerText(), /60 s/)
    await page.locator('#start').click()
    await page.waitForSelector('main[data-screen=playing]')
    await page.waitForFunction(() => document.querySelector('progress')!.value > 0.003)
    await page.locator('#pause').click()
    assert.equal((await download(page)).init.levelId, 'm0')
    assert(await page.locator('#weapon').isHidden())
    await page.locator('#home').click()
    await page.locator('#mission').click()
    await page.waitForSelector('[data-units=blender]')
    for (const label of ['无人机', '快机', '蝠翼', '枪骑', '双砧']) {
      await page.locator('#next').click()
      assert((await page.locator('#craft').innerText()).includes(label))
    }
    assert.match(await page.locator('#craft').innerText(), /向外侧绕开/)
    assert.equal(await page.evaluate(() => '__sf2' in window), false)
    assert.equal(await page.locator('#music').getAttribute('data-status'), 'idle')
    await page.locator('#start').click()
    await page.waitForSelector('#music[data-status=playing]')
    await page.locator('#music').click()
    await page.waitForSelector('#music[data-status=off]')
    assert.equal(await page.locator('#sound').getAttribute('data-status'), 'ready')
    await page.locator('#music').click()
    await page.waitForSelector('#music[data-status=playing]')
    assert.equal(tracks.length, 3, 'one request per selected score, none on mute / unmute')
    assert.match(tracks[0], /sf2-ring-/)
    assert.match(tracks[1], /bwv847-/)
    assert.equal(tracks[2], tracks[0])
    await page.locator('main[data-screen=playing]').waitFor()
    const rect = await page.locator('#space').boundingBox()
    assert(rect)
    // Tall phones show scenery edge to edge while the field keeps its shape.
    const field = await page.locator('section').boundingBox()
    assert(field)
    for (const id of ['#space', '#marks'])
      assert.deepEqual(await page.locator(id).boundingBox(), { x: 0, y: 0, width: 390, height: 844 })
    assert(Math.abs(field.height - field.width * 1.5) < 1 && field.width === 390)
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
    assert.equal(first.init.levelId, 'm1b')
    assert.equal(await page.locator('#rank').textContent(), 'Lv.1')
    const inputs = runReplay(first).inputs
    const travel = inputs.reduce((sum, i) => sum + i.dragDx, 0) / DRAG_UNIT
    assert(Math.abs(travel - (45 * 480) / field.width) < 1, 'drag travel ' + travel)
    assert(inputs.some((i) => i.axisX === -1))
    assert.equal(inputs.filter((i) => i.fire === 'mouse').length, 1)
    assert(first.diagnostics?.frames.all?.count)
    assert.equal(first.diagnostics.shadows, true)
    assert(first.diagnostics.baseline && first.diagnostics.baseline.count > 10)
    assert.match(first.diagnostics.build, /^index-[a-zA-Z0-9_-]+\.js$/)
    assert.deepEqual(first.diagnostics.frames.pauseTicks, [first.ticks])
    assert.equal(first.diagnostics.musicSession.startTicks.length, first.diagnostics.musicSession.starts)
    assert(first.diagnostics.musicSession.starts >= 2)
    assert.equal(first.diagnostics.musicSession.failures, 0)
    assert.equal(first.diagnostics.playback, false)
    assert.equal(first.diagnostics.units, 'blender')
    assert(Array.isArray(first.diagnostics.frames.checkpoints))
    await page.setViewportSize({ width: 320, height: 568 })
    await page.waitForFunction(() => document.querySelector('#space')!.clientWidth === 320)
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
      (ticks) => Number(document.querySelector('progress')?.value) * 10800 > ticks + 6,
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
      (start) => document.querySelector('progress')!.value >= start + 6 / 10800,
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
        return [...panel.querySelectorAll('button:not([hidden]), dt, dd, h2, #metrics, #phase')].every((node) => {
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
    // A deterministic long replay stays in memory and never enters the production bundle.
    const { runBot } = await import('../sim/common')
    const { lockerBot } = await import('../sim/bots')
    const { replay } = runBot(lockerBot(true), { seed: 1, levelId: 'm1' })
    assert.equal(replay.ticks, 10800)
    await page.route('**/replays/endurance.json', (route) => route.fulfill({ json: replay }))
    await page.goto(base + '?replay=endurance&at=177')
    await page.waitForSelector('main[data-screen=playing]')
    await page.waitForFunction(() => document.querySelector('#rank')?.textContent === 'Lv.4')
    await page.waitForSelector('main[data-screen=result]')
    assert.deepEqual((await download(page)).final, replay.final)
    assert(await page.locator('#record').isHidden())
    const b = runBot(lockerBot(true), { seed: 1, levelId: 'm1b' }).replay
    await page.route('**/replays/flagship.json', (route) => route.fulfill({ json: b }))
    await page.goto(base + '?replay=flagship&at=79&perf=1')
    await page.waitForFunction(() => document.querySelector('progress')!.value * 10800 > 4810)
    await page.locator('#pause').click()
    const trace = (await download(page)).diagnostics!.frames.details
    assert(trace.length > 0 && trace.some((frame) => (frame.intervalMs ?? 0) > 0))
    assert(trace.every((frame) => frame.tick >= 4740 && frame.drawMs >= 0 && frame.hudMs >= 0))
    await page.goto(base + '?replay=flagship&at=119&perf=1')
    await page.waitForFunction(() => document.querySelector('progress')!.value * 10800 > 7240)
    await page.locator('#pause').click()
    const upgrade = (await download(page)).diagnostics!.frames.details
    assert(upgrade.length && upgrade.every((frame) => frame.tick >= 7195 && frame.tick <= 7230))
    assert(upgrade.some((frame) => frame.tick >= 7200 && frame.intervalMs !== null))
    await page.goto(base + '?replay=flagship&at=162')
    await page.waitForFunction(() => document.querySelector('#level')?.textContent?.includes('核心 4/8'))
    assert.equal(await page.locator('#prompt').textContent(), '回放中')
    await page.locator('#pause').click()
    assert.equal((await download(page)).init.levelId, 'm1b')
    await page.goto(base + '?level=m1')
    assert.match(await page.locator('#mission-name').innerText(), /A · 180 s/)
    await page.goto(base + '?replay=i1&at=8')
    await page.locator('main[data-screen=playing]').waitFor()
    await page.locator('#pause').click()
    const old = await download(page)
    assert.equal(old.diagnostics, undefined)
    assert.equal(old.meta.h5Version, undefined)
    assert.equal(old.meta.build, undefined)
    const phone = await browser.newPage({
      viewport: { width: 402, height: 714 },
      deviceScaleFactor: 3,
      hasTouch: true,
      isMobile: true,
      acceptDownloads: true,
      locale: 'zh-CN',
    })
    phone.on('pageerror', (e) => errors.push(e.message))
    const phoneTracks: string[] = []
    const playerRequests: string[] = []
    phone.on('request', (req) => {
      if (/\.(?:m4a|mp3)$/.test(req.url())) phoneTracks.push(req.url())
      if (req.url().includes('swift-v2-')) playerRequests.push(req.url())
    })
    // Delay both model packs and the entire soundtrack past the first wave.
    let releasePack!: () => void
    const delayed = new Promise<void>((resolve) => {
      releasePack = resolve
    })
    await phone.route(
      /\/(?:wings-v1-.*\.glb|swift-v2-.*\.glb|sf2-ring-.*\.m4a)$/,
      async (route) => {
        await delayed
        await route.continue()
      },
      { times: 3 },
    )
    await phone.goto(base + '?quality=low&perf=1&shadows=0', { waitUntil: 'domcontentloaded' })
    await phone.waitForSelector('#space[data-units="loading"][data-world-dpr="2"]')
    assert.equal(await phone.locator('#desktop-controls').getAttribute('hidden'), '')
    assert.equal(phoneTracks.length, 0, 'wait for Swift in hangar')
    await phone.locator('#start').tap()
    await phone.waitForSelector('#music[data-status=loading]')
    assert.equal(phoneTracks.length, 1, 'launch bypasses the held Swift request')
    await phone.waitForFunction(() => document.querySelector('progress')!.value > 0.015)
    assert.equal(await phone.locator('#space').getAttribute('data-units'), 'loading')
    assert.equal(await phone.locator('#space').getAttribute('data-model'), 'loading')
    assert.equal(await phone.locator('#music').getAttribute('data-status'), 'loading')
    releasePack()
    await phone.waitForSelector('#space[data-model="swift-v2"]')
    await phone.waitForSelector('#space[data-units="blender"]')
    await phone.waitForSelector('#music[data-status=playing]')
    await phone.locator('#sound').tap()
    await phone.waitForSelector('#music[data-status=idle]')
    await phone.locator('#sound').tap()
    await phone.waitForSelector('#music[data-status=playing]')
    await phone.waitForSelector('#space[data-world-dpr="1.5"]')
    await phone.waitForFunction(() => Number(document.querySelector('progress')?.value) > 0.04)
    await phone.locator('#pause').tap()
    const compact = await download(phone)
    assert.equal(compact.init.levelId, 'm1b')
    assert.equal(compact.diagnostics?.units, 'blender')
    assert((compact.diagnostics.unitsAdoptedAt ?? 0) > 120)
    assert.equal(playerRequests.length, 1)
    assert.equal(compact.diagnostics.playerModel, 'swift-v2')
    assert((compact.diagnostics.playerAdoptedAt ?? 0) > 120)
    const startup = compact.diagnostics.startup
    assert(startup.playerRequestMs <= startup.launchMs && startup.launchMs < startup.playerBytesMs)
    assert(startup.playerBytesMs <= startup.playerParsedMs && startup.playerParsedMs <= startup.playerReadyMs)
    assert(startup.musicRequestMs >= startup.launchMs && startup.musicRequestMs < startup.playerBytesMs)
    assert.equal(compact.meta.build, compact.diagnostics.build)
    assert(
      startup.musicBytesMs > startup.launchMs &&
        startup.musicDecodeMs >= startup.musicBytesMs &&
        startup.musicReadyMs >= startup.musicDecodeMs &&
        startup.musicStartMs >= startup.musicReadyMs,
    )
    console.log(engine, 'delayed startup', startup, 'Swift tick', compact.diagnostics.playerAdoptedAt)
    const transitions = compact.diagnostics.frames.transitions
    for (const kind of ['swift', 'units'] as const) {
      const frames: typeof transitions = transitions.filter((t) => t.kind === kind)
      assert.equal(frames.length, 1)
      assert.equal(
        frames[0].tick,
        kind === 'swift' ? compact.diagnostics.playerAdoptedAt : compact.diagnostics.unitsAdoptedAt,
      )
      assert((frames[0].intervalMs ?? 0) > 0)
    }
    assert.deepEqual(compact.diagnostics.qualityChanges, [])
    assert.equal(compact.diagnostics.worldDpr, 1.5)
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
    const attempts = new Map<string, number>()
    await phone.route('**/*.glb', (route) => {
      const url = route.request().url()
      const n = (attempts.get(url) ?? 0) + 1
      attempts.set(url, n)
      return n === 1 && !url.includes('gunship-v2-') ? route.abort() : route.continue()
    })
    await phone.reload()
    await phone.waitForSelector(
      '#space[data-model=fallback][data-units=fallback][data-debris=fallback][data-gunship=gunship-v2][data-dock=fallback]',
    )
    await phone.waitForSelector('#music[data-status=off]')
    await phone.locator('#start').tap()
    await phone.waitForSelector('#sound[data-status=ready]')
    assert.equal(await phone.locator('#music').getAttribute('data-status'), 'off')
    assert.equal(phoneTracks.length, beforeReload, 'disabled preference skips prefetch and decode')
    await phone.locator('#pause').tap()
    await phone.locator('#home').tap()
    await phone.waitForSelector('#space[data-model=swift-v2][data-units=blender][data-debris=blender][data-dock=ready]')
    assert.equal(attempts.size, 6)
    for (const [url, n] of attempts) assert.equal(n, url.includes('gunship-v2-') ? 1 : 2)
    await phone.locator('#start').tap()
    // No stage audio must still allow a full launch. Retrying should not require a page reload.
    await phone.route('**/*.m4a', (route) => route.abort())
    await phone.locator('#music').tap()
    await phone.waitForSelector('#music[data-status=unavailable]')
    await phone.waitForSelector('#sound[data-status=ready]')
    await phone.unroute('**/*.m4a')
    await phone.locator('#music').tap()
    await phone.waitForSelector('#music[data-status=playing]')
    await interruptGraphics(phone)
    await phone.close()
    await checkBoot(browser, base)
    await checkEnglish(browser, base, errors)
    assert.deepEqual(errors, [])
    console.log(engine, 'production play, pause/resize, resume, restart, music, downloads and English OK')
  } finally {
    await browser.close()
  }
}
const selected = process.argv[2]
if (process.argv.length > 3 || (selected !== undefined && selected !== 'chrome' && selected !== 'webkit'))
  throw Error('Usage: npm run test:browser -- [chrome|webkit]')
const server = await preview({ build: { outDir: process.env.SF2_DIST ?? 'dist' }, logLevel: 'error', preview: { host: '127.0.0.1', port: 0, open: false } })
try {
  const base = server.resolvedUrls!.local[0]
  // Pass an engine name to run just one, so both can run side by side.
  for (const engine of ['chrome', 'webkit'] as const)
    if (!selected || selected === engine) await check(base, engine)
} finally {
  await server.close()
}
