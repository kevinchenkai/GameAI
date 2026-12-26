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
const types = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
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

async function open(browser, path, { locale = 'zh-CN', before, block } = {}) {
  const context = await browser.newContext({
    locale,
    viewport: { width: 393, height: 852 },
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
  await context.addInitScript({ content: [before ? inline(before) : '', shell, inline(fakeBridge)].join('\n') })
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
  async 'result and live language switch, en'(browser) {
    const app = await open(browser, '/?replay=pressure&at=57', { locale: 'en-US' })
    await app.at('result')
    assert.deepEqual(await app.screen(), { state: 'result', ready: true, lost: false, lang: 'en' })
    assert.equal(await app.back(), 'done')
    await app.at('title')
    await app.tap('lang')
    await app.page.waitForFunction(() => window.__calls.at(-1)?.data.lang === 'zh')
    await play(app)
    assert.equal(await app.back(), 'done')
    assert.equal((await app.screen()).lang, 'zh')
  },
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
    const app = await open(browser, '/', { locale: 'en-US' })
    await app.ready()
    await play(app)
    await app.page.waitForTimeout(1200)
    assert.equal(await app.back(), 'done')
    await app.tap('save')
    await app.page.waitForFunction(() => window.__calls.some((c) => c.method === 'saveReplay'))
    assert.equal(JSON.parse((await app.calls('saveReplay'))[0].json).diagnostics, undefined)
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
