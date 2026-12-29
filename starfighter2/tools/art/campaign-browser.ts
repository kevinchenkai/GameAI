// Test the actual production entry, then feed deterministic pilots to a separate
// accelerated test build. No jump/debug hooks or pilot tapes enter the shipped app.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, webkit, type Page } from 'playwright-core'
import { build, preview } from 'vite'
import { runReplay } from '../../src/sim'
import { sampleStage } from '../../src/h1/stage-sample'
import { runBot } from '../sim/common'
import { lockerBot } from '../sim/bots'
import type { Replay } from '../../src/contract'

const tapes = {
  m1b: runBot(lockerBot(true), { seed: 1, levelId: 'm1b' }).replay,
  ice: sampleStage('ice').replay,
  corona: sampleStage('corona').replay,
}
const root = await mkdtemp(join(tmpdir(), 'sf2-campaign-'))
const shell = await readFile('android-app/android/app/src/main/assets/shell.js', 'utf8')
const ready = 'html[data-ready] main[data-screen=title]'
const result = 'main[data-screen=result]'
async function exported(page: Page) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.tap('#save')])
  const data = JSON.parse(await readFile(await file.path(), 'utf8')) as Replay
  assert.ok(runReplay(data).ok)
  return data
}
// Optional real-time boundary check. The pilot is accelerated but the browser's
// fetch and timeout clocks are real, including while the second chapter is paused.
async function slowHandoff(base: string, page: Page) {
  const pattern = '**/ice-v3-*.glb'
  let requests = 0
  await page.route(pattern, async route => {
    if (++requests === 1) await page.waitForTimeout(8600)
    await route.continue()
  })
  await page.goto(base + '?lang=en&perf=1')
  await page.tap('#start')
  await page.waitForSelector(result)
  await page.waitForTimeout(1500)
  assert.equal(requests, 1)
  await page.tap('#continue')
  await page.waitForSelector('main[data-screen=playing] #space[data-ice=loading]')
  await page.tap('#pause')
  await page.waitForSelector('main[data-screen=paused] #space[data-ice=ready]')
  assert.equal(requests, 1, 'a slow claimed fleet must not restart at the prefetch deadline')
  const out = await exported(page) as Replay & {startup:{models:{fleet:{prefetched:number,ready:number}}}}
  const {prefetched, ready} = out.startup.models.fleet
  assert.ok(prefetched < 0 && ready - prefetched >= 8000)
  console.log('Slow fleet handoff:', requests, 'request, ready after', ready - prefetched, 'ms')
}

async function play(base: string, page: Page, fast: boolean) {
  const errors: string[] = [], fetched: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', r => fetched.push(r.url()))
  page.on('console', m => { if (/Shader Error|INVALID_OPERATION/.test(m.text())) errors.push(m.text()) })
  page.setDefaultTimeout(20000)
  const pick = async (id: string) => {
    await page.tap('#choose')
    await page.tap('[data-mission=' + id + ']')
    await page.waitForSelector(ready)
    assert.equal(new URL(page.url()).searchParams.get('level'), id)
    assert.equal(new URL(page.url()).searchParams.get('guide'), '0')
  }
  if (fast) {
    const inputs = Object.fromEntries(Object.entries(tapes).map(([id, tape]) => [id, runReplay(tape).inputs]))
    await page.addInitScript(value => Object.assign(window, { testInputs: value }), inputs)
    await page.goto(base + '?lang=en&perf=1')
    await page.tap('#start')
    for (const [id, tape] of Object.entries(tapes)) {
      await page.waitForSelector(result)
      const out = await exported(page) as Replay & {
        diagnostics: { viaNext: boolean; music: string; soundVersion: number; musicSession: { failures: number; starts: number } }
        startup?: { models: Record<string, { prefetched?: number }> }
      }
      assert.equal(out.diagnostics.viaNext, id !== 'm1b')
      const track = id === 'm1b' ? 'sf2-ring' : id === 'ice' ? 'sf2-rift' : 'sf2-corona'
      assert.equal(out.diagnostics.music, track)
      assert.equal(out.diagnostics.soundVersion, 3)
      assert.equal(out.diagnostics.musicSession.failures, 0)
      assert.ok(out.diagnostics.musicSession.starts > 0, track + ' must decode and start')
      assert.equal(fetched.filter(url => url.includes('/' + track + '-') && url.endsWith('.m4a')).length, 1)
      if (id !== 'm1b') {
        for (const key of ['fleet', 'scenery']) assert.ok(out.startup!.models[key].prefetched! < 0)
      }
      // By the time we leave the results screen the next chapter has already
      // requested its assets. Entering it must not request them a second time.
      for (const stem of ['ice-v3-', 'rift-v1-', 'rift-sky-', 'frost-'])
        assert.equal(fetched.filter(url => url.includes('/' + stem)).length, 1, stem)
      for (const stem of ['corona-v2-', 'heliostat-v1-', 'umbra-sky-'])
        assert.equal(fetched.filter(url => url.includes('/' + stem)).length, id === 'm1b' ? 0 : 1, stem)
      assert.equal(out.init.levelId, id)
      assert.equal(out.ticks, 10800)
      assert.deepEqual(out.hashes, tape.hashes)
      assert.deepEqual(out.final, tape.final)
      assert.equal(await page.evaluate(id => localStorage.getItem('sf2.best.' + id), id), String(out.final.stats!.score))
      const another = id !== 'corona'
      assert.equal(await page.isVisible('#again'), another)
      assert.equal(await page.innerText('#continue'), another ? 'Next stage' : 'Fly again')
      assert.ok(await page.locator('#panel').evaluate(p => {
        const {left,right,top,bottom} = p.getBoundingClientRect()
        return [...p.querySelectorAll('button:not([hidden])')].every(b => {
          const r = b.getBoundingClientRect()
          return r.left >= left && r.right <= right && r.top >= top && r.bottom <= bottom &&
            b.scrollWidth <= b.clientWidth + 1
        })
      }))
      if (another) await page.tap('#continue')
    }
    await page.tap('#home')
    assert.match(await page.innerText('#mission-name'), /Corona/)
    if (process.argv.includes('--slow')) await slowHandoff(base, page)
  } else {
    // Observe actual Web Audio starts from the production build, including the
    // short worker-mixed cannon and the non-looping 180 s stage buffer.
    await page.addInitScript(() => {
      const original = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (...args) {
        const b = this.buffer
        if (b && b.sampleRate === 24000 && b.length === 3360) document.body.dataset.pulse = 'yes'
        if (b && Math.abs(b.duration - 180) < 0.15 && !this.loop) document.body.dataset.score = 'yes'
        original.apply(this, args)
      }
    })
    await page.goto(base + '?guide=0')
    await page.waitForSelector('#space[data-units=blender]')
    assert.equal(await page.getAttribute('html','lang'), 'en')
    await page.waitForSelector('#space[data-dock=ready]')
    assert.match(await page.innerText('#mission-name'), /^Ring Breakout *· 180 s$/i)
    assert.match(await page.innerText('#objective'), /Break cores/)
    await page.tap('#choose')
    assert.equal(await page.locator('#missions button').count(), 4)
    await page.keyboard.press('Escape')
    await page.waitForSelector(ready)
    assert.ok(!fetched.some(x => /rift-|ice-v3|heliostat|umbra-sky|corona-v/.test(x)))
    await page.tap('#lang')
    assert.equal(await page.innerText('#start'), '开始任务')
    await pick('ice')
    await page.waitForSelector('#space[data-ice=ready][data-scenery=ready]')
    assert.equal(await page.innerText('#start'), '开始任务')
    await page.tap('#previous')
    assert.match(await page.innerText('#craft'), /破冰犁/)
    await page.tap('#next')
    assert.match(await page.innerText('#craft'), /雨燕/)
    await page.tap('#mission')
    assert.ok(new URL(page.url()).searchParams.get('level') === 'm0')
    await page.tap('#mission')
    assert.ok(new URL(page.url()).searchParams.get('level') === 'ice')
    await page.reload()
    await page.waitForSelector('#space[data-ice=ready][data-scenery=ready]')
    assert.equal(await page.getAttribute('html', 'lang'), 'zh-CN')
    assert.equal(await page.getAttribute('body', 'data-sector'), 'ice')
    assert.equal(await page.locator('#sector').evaluate(el => getComputedStyle(el).color), 'rgb(164, 229, 255)')
    await page.tap('#lang')
    for (const id of ['corona','ice','m1b','ice','corona']) await pick(id)
    await page.waitForSelector('#space[data-corona=ready][data-ice=off][data-scenery=ready]')
    await page.tap('#previous')
    assert.match(await page.innerText('#craft'), /Eclipse/)
    await page.tap('#start')
    await page.waitForSelector('body[data-pulse=yes][data-score=yes] #music[data-status=playing]')
    assert.match(fetched.filter(url => url.endsWith('.m4a')).at(-1)!, /sf2-corona-/)
    await page.waitForFunction(() => document.querySelector('progress')!.value > .003)
    await page.tap('#pause')
    assert.equal((await exported(page)).init.levelId, 'corona')
    await page.tap('#home')
    await page.setInputFiles('#file', { name: 'ice.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(tapes.ice)) })
    await page.waitForSelector('main[data-screen=playing] #space[data-ice=ready]')
    await page.waitForSelector('#music[data-status=playing]')
    assert.match(fetched.filter(url => url.endsWith('.m4a')).at(-1)!, /sf2-rift-/)
    await page.tap('#pause')
    assert.equal((await exported(page)).init.levelId, 'ice')
    await page.tap('#home')
    assert.match(await page.innerText('#mission-name'), /Corona/)
    await page.route('**/replays/rift.json', route => route.fulfill({json:tapes.ice}))
    await page.goto(base + '?replay=rift&at=179&level=corona&lang=EN')
    await page.waitForSelector(result)
    assert.deepEqual((await exported(page)).final, tapes.ice.final)
    assert.equal(await page.isVisible('#again'), false)
    assert.equal(await page.evaluate(() => localStorage.getItem('sf2.best.ice')), null)
    await page.tap('#home')
    assert.match(await page.innerText('#mission-name'), /Corona/)
    // Use the Android bridge's real observer with a fake native endpoint.
    await page.addInitScript(`
      window.Capacitor = {nativePromise: async (_, method, report) => {
        if (method === 'screen') document.documentElement.dataset.bridge = report.state + '/' + report.lang
      }};
      ${shell}
    `)
    await page.goto(base + '?level=ice&lang=CN')
    await page.waitForSelector(ready)
    assert.equal(await page.getAttribute("html","data-bridge"), "title/zh", JSON.stringify(errors))
    await page.tap('#lang')
    await page.waitForSelector('html[data-bridge="title/en"] #start')
    await page.tap('#start')
    await page.waitForSelector('html[data-bridge="playing/en"]')
    await page.tap('#pause')
    await page.waitForSelector('html[data-bridge="paused/en"]')
    await page.tap('#home')
    await page.goto(base + '?level=corona')
    await page.waitForSelector('html[data-bridge="title/en"] #start')
    assert.match(await page.innerText('#mission-name'), /Corona/)
    assert.equal(await page.getAttribute('body', 'data-sector'), 'corona')
    assert.equal(await page.locator('#sector').evaluate(el => getComputedStyle(el).color), 'rgb(220, 189, 255)')
  }
  assert.deepEqual(errors, [])
}
try {
  for (const fast of [false,true]) {
    const outDir = join(root, fast ? 'fixture' : 'production')
    await build({ logLevel:'error', build:{ outDir }, plugins: fast ? [{
      name:'local-pilot', enforce:'pre',
      transform(code,id) {
        if (!id.endsWith('/src/main.ts')) return
        return code.replace('controls.read(flight.sim.tuning)', 'window.testInputs[flight.sim.init.levelId][flight.sim.snapshot.tick]')
          .replace('clock.advance(stamp, step)', '(() => { for(let i=0;i<120;i++) step(); return 1 })()')
      },
    }] : [] })
    const server = await preview({ logLevel:'error', build:{outDir}, preview:{port:0,host:'127.0.0.1',open:false} })
    try {
      for (const engine of ['chrome','webkit']) {
        const browser = engine === 'chrome' ? await chromium.launch({channel:'chrome'}) :
          await webkit.launch({executablePath:process.env.WEBKIT_PATH})
        try {
          const page = await browser.newPage({ viewport:{width:320,height:568}, locale:'en-US', isMobile:true, hasTouch:true })
          await play(server.resolvedUrls!.local[0],page,fast)
          console.log(engine, fast ? 'accelerated 01 → 02 → 03, score slots and 540 hashes OK' :
            'production cold load, switch, EN/ZH, replay isolation and shell locale OK')
        } finally { await browser.close() }
      }
    } finally { await server.close() }
  }
} finally { await rm(root,{recursive:true,force:true}) }
