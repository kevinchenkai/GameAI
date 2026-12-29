// Runs the exact web files about to be packaged with the real shell.js and a fake native bridge.
// node contract.mjs [web dir]. Needs Google Chrome. It cannot check plugin registration, R8 or system dialogs.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const here = fileURLToPath(new URL('.', import.meta.url))
const web = resolve(process.argv[2] ?? join(here, 'www'))
const shell = await readFile(join(here, 'android/app/src/main/assets/shell.js'), 'utf8')
const ORIGIN = 'https://localhost'
// Stands for what Sf2Shell reads from Android. Longer than any real one, to leave room on narrow screens.
const APK = 'v88.88-b88 (888)'
const types = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
}
const fakeBridge = () => {
  window.__calls = []
  window.Capacitor = {
    nativePromise: async (plugin, method, data) => {
      window.__calls.push({ plugin, method, data })
      return {}
    },
  }
}

async function open(browser, path, { locale = 'zh-CN', before, block, width = 393, height = 852 } = {}) {
  const context = await browser.newContext({
    locale,
    viewport: { width, height },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
  })
  context.setDefaultTimeout(20000)
  const blocked = { pattern: block }
  await context.route(ORIGIN + '/**', async (route) => {
    const { pathname } = new URL(route.request().url())
    if (blocked.pattern?.test(pathname)) return route.abort()
    const file = pathname === '/webview.html' ? join(here, 'webview.html') : join(web, pathname === '/' ? 'index.html' : pathname)
    try {
      await route.fulfill({ body: await readFile(file), contentType: types[extname(file)] ?? '' })
    } catch {
      await route.fulfill({ status: 404, body: '' })
    }
  })
  // Capacitor 9.2.1 loads plugins before it adds its own script, so shell.js really does run first.
  // One script, because Playwright does not promise an order between several.
  const inline = (fn) => `;(${fn})();`
  const version = `window.__sf2Apk = ${JSON.stringify(APK)};`
  await context.addInitScript({ content: [before ? inline(before) : '', version, shell, inline(fakeBridge)].join('\n') })
  const page = await context.newPage()
  const seen = { errors: [], downloads: 0 }
  page.on('pageerror', (e) => seen.errors.push(e.message))
  page.on('download', () => seen.downloads++)
  await page.goto(ORIGIN + path)
  const calls = (method) =>
    page.evaluate((m) => window.__calls.filter((c) => c.plugin === 'Sf2Shell' && c.method === m).map((c) => c.data), method)
  return {
    page,
    seen,
    blocked,
    calls,
    back: () => page.evaluate(() => window.__sf2Back()),
    screen: async () => {
      const { page: opened, ...rest } = (await calls('screen')).at(-1)
      assert.equal(opened, await page.evaluate(() => performance.timeOrigin))
      return rest
    },
    ready: () => page.waitForSelector('html[data-ready]', { state: 'attached' }),
    at: (state) => page.waitForSelector(`main[data-screen=${state}]`),
    tap: (id) => page.locator('#' + id).tap(),
  }
}
const loseGraphics = (app) =>
  app.page.evaluateHandle(() => {
    const lose = document.querySelector('#space').getContext('webgl2').getExtension('WEBGL_lose_context')
    lose.loseContext()
    return lose
  })
async function play(app) {
  await app.tap('start')
  await app.at('playing')
}
async function switchTo(app, lang) {
  await app.tap('lang')
  await app.page.waitForFunction((want) => window.__calls.at(-1)?.data.lang === want, lang)
}
// The first stage is covered by the plain and perf exports.
async function exportStage(browser, id) {
  const app = await open(browser, '/')
  await app.ready()
  await app.tap('choose')
  await app.at('levels')
  await app.page.locator(`#missions [data-mission=${id}]`).tap()
  await app.at('title')
  assert.equal((await app.screen()).state, 'title')
  await play(app)
  await app.page.waitForSelector('#music[data-status=playing]')
  await app.page.waitForTimeout(1200)
  assert.equal(await app.back(), 'done')
  await app.tap('save')
  await app.page.waitForFunction(() => window.__calls.some((c) => c.method === 'saveReplay'))
  const [{ name, json }] = await app.calls('saveReplay')
  const replay = JSON.parse(json)
  assert(replay.ticks > 0 && replay.init.levelId === id)
  assert.equal(name, `sf2-${id}-${replay.ticks}.json`)
  assert.equal(await app.back(), 'again')
  assert.equal(await app.back(), 'done')
  await app.at('title')
  assert.deepEqual(app.seen.errors, [])
}

const cases = {
  async 'back press, zh'(browser) {
    const app = await open(browser, '/')
    await app.ready()
    assert.deepEqual(await app.screen(), { state: 'title', ready: true, lost: false, lang: 'zh' })
    assert.equal(await app.back(), 'none')
    await play(app)
    // An answer that comes after the shell has left the app must not touch the game.
    assert.equal(await app.page.evaluate(() => window.__sf2Back(Date.now() - 1)), 'none')
    assert.equal((await app.screen()).state, 'playing')
    assert.equal(await app.back(), 'done')
    await app.at('paused')
    // Within two seconds of page load the first press must still only warn.
    assert.equal(await app.back(), 'again')
    await app.page.waitForTimeout(2100)
    assert.equal(await app.back(), 'again')
    await app.tap('continue')
    await app.at('playing')
    assert.equal(await app.back(), 'done')
    assert.equal(await app.back(), 'again')
    assert.equal(await app.back(), 'done')
    await app.at('title')
    assert.deepEqual(app.seen.errors, [])
  },
  async 'result and live language switch'(browser) {
    const app = await open(browser, '/?replay=pressure&at=57')
    await app.at('result')
    assert.deepEqual(await app.screen(), { state: 'result', ready: true, lost: false, lang: 'zh' })
    assert.equal(await app.back(), 'done')
    await app.at('title')
    await switchTo(app, 'en')
    await play(app)
    assert.equal(await app.back(), 'done')
    assert.equal((await app.screen()).lang, 'en')
  },
  async 'Chinese first, then the saved choice, on an English system'(browser) {
    const app = await open(browser, '/', { locale: 'en-US' })
    await app.ready()
    assert.equal(await app.page.evaluate(() => navigator.language), 'en-US')
    assert.equal((await app.screen()).lang, 'zh')
    assert.match(await app.page.locator('#start').innerText(), /[\u4e00-\u9fff]/)
    for (const lang of ['en', 'zh']) {
      await switchTo(app, lang)
      await app.page.reload()
      await app.ready()
      assert.equal((await app.screen()).lang, lang)
      assert.equal(/[\u4e00-\u9fff]/.test(await app.page.locator('#start').innerText()), lang === 'zh')
    }
  },
  async 'both versions in the hangar'(browser) {
    for (const [width, height] of [
      [320, 480],
      [320, 711],
      [393, 852],
    ]) {
      const app = await open(browser, '/', { width, height })
      await app.ready()
      for (const lang of ['zh', 'en']) {
        if (lang === 'en') await switchTo(app, lang)
        const seen = await app.page.evaluate(() => {
          const version = document.getElementById('version')
          const part = (pseudo) => JSON.parse(getComputedStyle(version, pseudo).content)
          const line = version.getBoundingClientRect()
          return {
            text: part('::before') + version.textContent + part('::after'),
            fits: version.scrollWidth <= version.clientWidth && line.left >= 0 && line.right <= innerWidth && line.bottom <= innerHeight,
            covered: ['craft', 'hint', 'start', 'best'].filter((id) => {
              const box = document.getElementById(id).getBoundingClientRect()
              return box.left < line.right && line.left < box.right && box.top < line.bottom && line.top < box.bottom
            }),
          }
        })
        const { text, ...layout } = seen
        assert.match(text, /^H5 v\d+\.\d+\.\d+ · APK /)
        assert(text.endsWith(' · APK ' + APK))
        assert.deepEqual(layout, { fits: true, covered: [] }, `${width}x${height} ${lang}`)
      }
      await play(app)
      assert.equal(await app.page.locator('#version').isVisible(), false)
      assert.deepEqual(app.seen.errors, [])
    }
  },
  async 'no storage'(browser) {
    const app = await open(browser, '/', {
      before: () => {
        Object.defineProperty(window, 'localStorage', {
          get() {
            throw new DOMException('denied', 'SecurityError')
          },
        })
      },
    })
    await app.ready()
    await play(app)
    assert.equal(await app.back(), 'done')
    assert.deepEqual(app.seen.errors, [])
  },
  async 'window focus lost'(browser) {
    const app = await open(browser, '/')
    await app.ready()
    const blur = () => app.page.evaluate(() => window.__sf2Blur())
    await blur()
    assert.equal((await app.screen()).state, 'title')
    await play(app)
    await blur()
    await app.at('paused')
    // Coming back must not count as the first of two back presses.
    assert.equal(await app.back(), 'again')
    await blur()
    assert.equal((await app.screen()).state, 'paused')
    assert.equal(await app.back(), 'again')
    await app.tap('continue')
    await app.at('playing')
  },
  async 'audio sleeps in the background'(browser) {
    const app = await open(browser, '/', {
      before: () => {
        window.__audio = []
        window.AudioContext = class extends window.AudioContext {
          constructor(...options) {
            super(...options)
            window.__audio.push(this)
          }
        }
      },
    })
    await app.ready()
    await play(app)
    const all = (state) => app.page.waitForFunction((s) => window.__audio.length && window.__audio.every((c) => c.state === s), state)
    const show = (visible) =>
      app.page.evaluate((v) => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: !v })
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: v ? 'visible' : 'hidden' })
        document.dispatchEvent(new Event('visibilitychange'))
      }, visible)
    await all('running')
    for (const round of [1, 2]) {
      await show(false)
      await all('suspended')
      assert.equal((await app.screen()).state, 'paused', `round ${round}`)
      await show(true)
      await all('running')
      await app.tap('continue')
      await app.at('playing')
      await app.page.waitForFunction(() => document.querySelector('#sound').dataset.status === 'ready')
    }
    assert.deepEqual(app.seen.errors, [])
  },
  async 'level picker, back'(browser) {
    const app = await open(browser, '/')
    await app.ready()
    for (const round of [1, 2]) {
      await app.tap('choose')
      await app.at('levels')
      // The shell needs this report to take over back before it is pressed.
      assert.deepEqual(await app.screen(), { state: 'levels', ready: true, lost: false, lang: 'zh' }, `round ${round}`)
      assert.equal(await app.back(), 'done')
      await app.at('title')
      assert.equal(await app.page.locator('#levels').isVisible(), false)
      assert.equal(await app.back(), 'none')
    }
    await play(app)
  },
  'stage export, ice': (browser) => exportStage(browser, 'ice'),
  'stage export, corona': (browser) => exportStage(browser, 'corona'),
  async 'replay export, reload'(browser) {
    const app = await open(browser, '/?perf=1')
    for (const round of [1, 2]) {
      await app.ready()
      await play(app)
      await app.page.waitForTimeout(1500)
      assert.equal(await app.back(), 'done')
      await app.tap('save')
      await app.page.waitForFunction(() => window.__calls.some((c) => c.method === 'saveReplay'))
      const saves = await app.calls('saveReplay')
      assert.equal(saves.length, 1, 'shell.js must bind once per load')
      assert.match(saves[0].name, /^sf2-m1b-\d+\.json$/)
      const replay = JSON.parse(saves[0].json)
      assert(replay.ticks > 0 && replay.diagnostics.build.startsWith('index-'))
      if (round === 1) await app.page.reload()
    }
    assert.equal(app.seen.downloads, 0)
  },
  async 'plain replay export, en'(browser) {
    const app = await open(browser, '/', { before: () => localStorage.setItem('sf2.lang', 'en') })
    await app.ready()
    assert.equal((await app.screen()).lang, 'en')
    await play(app)
    await app.page.waitForTimeout(1200)
    assert.equal(await app.back(), 'done')
    await app.tap('save')
    await app.page.waitForFunction(() => window.__calls.some((c) => c.method === 'saveReplay'))
    const { diagnostics, meta } = JSON.parse((await app.calls('saveReplay'))[0].json)
    assert.equal(diagnostics, undefined)
    const shown = await app.page.evaluate(() => [
      document.getElementById('version').textContent,
      document.querySelector('script[type=module][src]').src.split('/').pop(),
    ])
    assert.deepEqual(['v' + meta.h5Version, meta.build], shown)
    // A replay the page cannot read still reaches the shell, which refuses it and tells the player.
    await app.page.evaluate(() => {
      window.fetch = () => Promise.reject(Error('gone'))
    })
    await app.tap('save')
    await app.page.waitForFunction(() => window.__calls.filter((c) => c.method === 'saveReplay').length === 2)
    assert.equal((await app.calls('saveReplay'))[1].json, '')
  },
  async 'graphics lost, then restored'(browser) {
    const app = await open(browser, '/')
    await app.ready()
    await play(app)
    const extension = await loseGraphics(app)
    await app.at('paused')
    assert.equal(await app.back(), 'lost-run')
    assert.equal(await app.back(), 'lost-run')
    await extension.evaluate((lose) => lose.restoreContext())
    await app.page.waitForSelector('#home:enabled')
    assert.equal(await app.back(), 'again')
    assert.equal(await app.back(), 'done')
    await app.at('title')
  },
  async 'graphics lost in the hangar'(browser) {
    const app = await open(browser, '/')
    await app.ready()
    const extension = await loseGraphics(app)
    await app.page.waitForSelector('#start:disabled')
    // The shell needs this report to take over back, which belongs to the system in the hangar.
    assert.deepEqual(await app.screen(), { state: 'title', ready: true, lost: true, lang: 'zh' })
    assert.equal(await app.back(), 'lost')
    await extension.evaluate((lose) => lose.restoreContext())
    await app.page.waitForSelector('#start:enabled')
    assert.equal((await app.screen()).lost, false)
    assert.equal(await app.back(), 'none')
    // Losing the graphics closes the level picker first, so back still offers the reload.
    await app.tap('choose')
    await app.at('levels')
    const again = await loseGraphics(app)
    await app.page.waitForSelector('#start:disabled')
    assert.deepEqual(await app.screen(), { state: 'title', ready: true, lost: true, lang: 'zh' })
    assert.equal(await app.back(), 'lost')
    await again.evaluate((lose) => lose.restoreContext())
    await app.page.waitForSelector('#start:enabled')
    await play(app)
  },
  async 'script failure, then retry'(browser) {
    const app = await open(browser, '/', { block: /three-core/ })
    await app.page.waitForSelector('#boot-error:not([hidden])')
    const box = await app.page.locator('#boot-error').boundingBox()
    assert(Math.abs(box.y + box.height / 2 - 426) < 2, 'the notice must stay clear of the camera cutout')
    assert.equal(await app.back(), 'none')
    assert.equal((await app.screen()).ready, false)
    app.blocked.pattern = undefined
    await app.tap('retry')
    await app.ready()
    await app.page.waitForFunction(() => window.__calls.at(-1)?.data.ready === true)
  },
  async 'missing CSS support'(browser) {
    const app = await open(browser, '/', {
      before: () => {
        const real = CSS.supports.bind(CSS)
        CSS.supports = (...query) => !query.join().includes('dvh') && real(...query)
      },
    })
    await app.page.waitForURL(ORIGIN + '/webview.html')
    assert.match(await app.page.locator('body').innerText(), /无法启动[\s\S]*could not start/)
    assert.equal(await app.page.evaluate(() => typeof window.__sf2Back), 'undefined')
    assert.deepEqual(await app.screen(), { state: '', ready: false, lost: false, lang: 'zh' })
  },
  async 'no WebGL'(browser) {
    const app = await open(browser, '/', {
      before: () => {
        const real = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
          return String(type).startsWith('webgl') ? null : real.call(this, type, ...rest)
        }
      },
    })
    await app.page.waitForFunction(() => document.querySelector('#intro').textContent.includes('WebGL'))
    assert.equal(await app.page.locator('#start').count(), 0)
    assert.equal(await app.page.locator('#tools').isVisible(), false)
    assert.equal(await app.back(), 'none')
    assert(app.seen.errors.length > 0)
  },
}

const browser = await chromium.launch({ channel: 'chrome' })
const started = performance.now()
const results = await Promise.allSettled(Object.values(cases).map((run) => run(browser)))
await browser.close()
results.forEach((result, i) => {
  const name = Object.keys(cases)[i]
  console.log(result.status === 'fulfilled' ? `  ok    ${name}` : `  FAIL  ${name}\n${result.reason?.stack ?? result.reason}`)
})
const failed = results.filter((r) => r.status === 'rejected').length
console.log(`契约检查 ${results.length - failed}/${results.length}，${((performance.now() - started) / 1000).toFixed(1)} 秒`)
process.exit(failed ? 1 : 0)
