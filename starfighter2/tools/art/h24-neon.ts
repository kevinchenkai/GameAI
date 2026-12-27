// Independent H2.4 scenery, readability, phone-replay, fallback, lifecycle, and startup audit.
// Screenshots are written strictly to H24_OUT (or a private tmpdir), never inside the git repo.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium, webkit, type Browser, type Page, type Route } from 'playwright-core'
import type { Replay } from '../../src/contract'
import { runReplay } from '../../src/sim'

const BASE = (process.env.H24_URL ?? 'http://localhost:5174/').replace(/\/?$/, '/')
const CHECK_ONLY = process.argv.includes('--check')
const ICE_REPLAY = resolve(process.cwd(), 'docs/replay/h2.3/round-01/sf2-ice-10800.json')
const CORONA_REPLAY = resolve(process.cwd(), 'docs/replay/h2.3/round-01/sf2-corona-10800.json')

type DatasetSnapshot = Record<string, string | undefined>

interface StartupInfo {
  audioRequest?: number
  contextRequest?: number
  contextCreated?: number
  graphConnected?: number
  clipsRequested?: number
  beforeResume?: number
  resumeReturned?: number
  cueScheduled?: number
  audioReturned?: number
  audioReadyObserved?: number
  launchClipCached?: number
  models?: Record<string, Record<string, number>>
  columns?: string[]
  samples?: number[][]
}

interface ExportedReplay extends Replay {
  trialFrames?: {
    frames: number
    fps: number
    p95Ms: number
    maxMs: number
    over25: number
    over50: number
  }
  startup?: StartupInfo
}

interface ShotMeta {
  file: string
  url: string
  viewport: string
  dataset: DatasetSnapshot
  tick: string
  gray?: boolean
  note?: string
}

async function canReach(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) })
    return res.ok
  } catch {
    return false
  }
}

function isBinaryAsset(route: Route, pattern: RegExp): boolean {
  const req = route.request()
  const url = req.url()
  if (req.resourceType() === 'script') return false
  if (url.includes('?url') || url.includes('&url')) return false
  return pattern.test(url)
}

const ANY_SCENERY = /(rift-v1|heliostat-v1)\.glb|(rift-sky|umbra-sky|frost)\.webp/
const ANY_GLB = /\.glb(\?|$)/

async function readDataset(page: Page): Promise<DatasetSnapshot> {
  return page.locator('#space').evaluate((el) => ({ ...(el as HTMLElement).dataset }))
}

async function readTick(page: Page): Promise<string> {
  return (await page.locator('#tick').textContent())?.trim() ?? ''
}

async function waitForTick(page: Page, tick: number): Promise<void> {
  await page.waitForFunction(
    (t) => (document.querySelector('#tick')?.textContent ?? '').endsWith('t' + t),
    tick,
  )
}

async function waitForReady(page: Page, fleet: 'ice' | 'corona', scenery = true): Promise<DatasetSnapshot> {
  await page.waitForFunction(
    ([f, needScenery]) => {
      const ds = (document.querySelector('#space') as HTMLElement | null)?.dataset
      if (!ds) return false
      if (ds[f] !== 'ready') return false
      if (needScenery && ds.scenery !== 'ready') return false
      if (!needScenery && ds.scenery === 'loading') return false
      return true
    },
    [fleet, scenery] as const,
    { timeout: 12000 },
  )
  return readDataset(page)
}

async function setGrayscale(page: Page, enabled: boolean): Promise<void> {
  await page.evaluate((on) => {
    const main = document.querySelector('main') as HTMLElement | null
    if (main) main.style.filter = on ? 'grayscale(1)' : ''
  }, enabled)
}

async function checkOverflow(page: Page, selector: string): Promise<boolean> {
  return page
    .locator(selector)
    .evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1)
}

async function seekTo(page: Page, tick: number): Promise<void> {
  await page.locator('#seek').evaluate((el, val) => {
    const input = el as HTMLInputElement
    input.value = String(val)
    input.dispatchEvent(new Event('change'))
  }, tick)
  await waitForTick(page, tick)
  await page.waitForTimeout(120)
}

async function downloadReplay(page: Page): Promise<{ buffer: Buffer; replay: ExportedReplay }> {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#save')])
  const buffer = await readFile(await dl.path())
  const replay = JSON.parse(buffer.toString()) as ExportedReplay
  return { buffer, replay }
}

async function capture(
  page: Page,
  outDir: string,
  shots: ShotMeta[],
  name: string,
  gray = false,
  note?: string,
): Promise<void> {
  const vp = page.viewportSize()
  const viewport = vp ? `${vp.width}x${vp.height}` : 'unknown'
  if (gray) await setGrayscale(page, true)
  await page.waitForTimeout(110)
  const file = `${name}.png`
  await page.screenshot({ path: join(outDir, file) })
  const dataset = await readDataset(page)
  const tick = await readTick(page)
  if (gray) await setGrayscale(page, false)
  shots.push({
    file,
    url: page.url(),
    viewport,
    dataset,
    tick,
    ...(gray ? { gray: true } : {}),
    ...(note ? { note } : {}),
  })
}

async function attachErrorCollectors(page: Page, errors: string[]): Promise<void> {
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (msg) => {
    const text = msg.text()
    if (/Shader Error|VALIDATE_STATUS false|INVALID_OPERATION/.test(text)) {
      errors.push(`webgl: ${text}`)
    }
  })
}

async function launchBrowser(engine: 'chrome' | 'webkit'): Promise<Browser> {
  return engine === 'chrome'
    ? chromium.launch({ channel: 'chrome' })
    : webkit.launch({ executablePath: process.env.WEBKIT_PATH })
}

async function preflight(browser: Browser) {
  const ok = await canReach(BASE + 'h2.html')
  if (!ok) return { reachable: false, base: BASE, errors: [`Cannot reach ${BASE}h2.html`] }
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const page = await ctx.newPage()
  page.setDefaultTimeout(12000)
  const errors: string[] = []
  await attachErrorCollectors(page, errors)

  const probe = async (level: 'ice' | 'corona') => {
    const fetched: string[] = []
    const onReq = (req: { url: () => string; resourceType: () => string }) => {
      const url = req.url()
      if (req.resourceType() !== 'script' && !url.includes('?url') && /\.(glb|webp)(\?|$)/.test(url)) {
        fetched.push(url)
      }
    }
    page.on('request', onReq)
    await page.goto(`${BASE}h2.html?lang=zh&level=${level}`)
    await page.waitForSelector('#lobby')
    const dataset = await waitForReady(page, level, true)
    const title = await page.title()
    const hero = (await page.locator('.hero small').textContent())?.trim() ?? ''
    page.off('request', onReq)
    return { title, hero, dataset, assets: [...new Set(fetched)] }
  }

  const ice = await probe('ice')
  const corona = await probe('corona')
  await ctx.close()
  return {
    reachable: true,
    base: BASE,
    h24Title: ice.title.includes('H2.4'),
    ice,
    corona,
    errors,
  }
}

async function runChromeAudit(browser: Browser, outDir: string) {
  const shots: ShotMeta[] = []
  const errors: string[] = []
  const report: Record<string, unknown> = {}

  const ctx = await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true })
  const page = await ctx.newPage()
  page.setDefaultTimeout(15000)
  await attachErrorCollectors(page, errors)

  // A. 320x568 Lobby ZH & EN muted
  await page.goto(BASE + 'h2.html?lang=zh&level=ice')
  await page.waitForSelector('#lobby')
  const title = await page.title()
  const hero = (await page.locator('.hero small').textContent())?.trim() ?? ''
  assert.ok(title.includes('H2.4'), `Expected H2.4 title, got: ${title}`)
  const soundLabel = (await page.locator('#sound').textContent()) ?? ''
  if (!soundLabel.includes('静音') && !soundLabel.includes('Muted')) await page.tap('#sound')
  await waitForReady(page, 'ice', true)
  const zhFit = await checkOverflow(page, '#lobby')
  await capture(page, outDir, shots, 'lobby-320-zh', false, `fit=${zhFit}`)
  await page.tap('#lang')
  await page.waitForTimeout(150)
  const enFit = await checkOverflow(page, '#lobby')
  await capture(page, outDir, shots, 'lobby-320-en', false, `fit=${enFit}`)
  report.lobby = { title, hero, zhFit, enFit }

  const sampleShot = async (
    name: string,
    level: 'ice' | 'corona',
    at: number,
    vp: { width: number; height: number },
    extra = '',
    gray = false,
    expectScenery = true,
    note?: string,
  ) => {
    await page.setViewportSize(vp)
    await page.goto(`${BASE}h2.html?level=${level}&sample=1&at=${at}${extra}`)
    await page.waitForSelector('#panel.folded')
    await waitForTick(page, at)
    await waitForReady(page, level, expectScenery)
    await capture(page, outDir, shots, name, gray, note)
  }

  // B. Timeline evolution (0s / 60s / 120s / flagship / post-kill outro) + legacy scenery compare
  const vp390 = { width: 390, height: 844 }
  const vp320 = { width: 320, height: 568 }
  const vp1280 = { width: 1280, height: 720 }

  await sampleShot('ice-20-390', 'ice', 20, vp390, '&lang=zh')
  await sampleShot('ice-20-390-legacy', 'ice', 20, vp390, '&lang=zh&scenery=legacy', false, false)
  await sampleShot('ice-2829-390', 'ice', 2829, vp390, '&lang=zh')
  await sampleShot('ice-2829-390-legacy', 'ice', 2829, vp390, '&lang=zh&scenery=legacy', false, false)
  await sampleShot('ice-3600-390', 'ice', 3600, vp390, '&lang=zh')
  await sampleShot('ice-7200-390', 'ice', 7200, vp390, '&lang=zh')
  await sampleShot('ice-9300-390', 'ice', 9300, vp390, '&lang=zh')
  await sampleShot('ice-9300-390-gray', 'ice', 9300, vp390, '&lang=zh', true)
  await sampleShot('ice-9300-320', 'ice', 9300, vp320, '&lang=zh')
  await sampleShot('ice-9300-1280', 'ice', 9300, vp1280, '&lang=zh')
  await sampleShot('ice-10200-390', 'ice', 10200, vp390, '&lang=zh')
  await sampleShot('ice-10200-390-cannon', 'ice', 10200, vp390, '&lang=zh&cannon=1')

  await sampleShot('corona-20-390', 'corona', 20, vp390, '&lang=zh')
  await sampleShot('corona-20-390-legacy', 'corona', 20, vp390, '&lang=zh&scenery=legacy', false, false)
  await sampleShot('corona-2228-390', 'corona', 2228, vp390, '&lang=zh')
  await sampleShot('corona-2228-390-legacy', 'corona', 2228, vp390, '&lang=zh&scenery=legacy', false, false)
  await sampleShot('corona-3600-390', 'corona', 3600, vp390, '&lang=zh')
  await sampleShot('corona-7200-390', 'corona', 7200, vp390, '&lang=zh')
  await sampleShot('corona-9412-390', 'corona', 9412, vp390, '&lang=zh')
  await sampleShot('corona-9412-390-gray', 'corona', 9412, vp390, '&lang=zh', true)
  await sampleShot('corona-9412-320-en', 'corona', 9412, vp320, '&lang=en')
  await sampleShot('corona-9412-1280', 'corona', 9412, vp1280, '&lang=zh')
  await sampleShot('corona-10200-390', 'corona', 10200, vp390, '&lang=zh')

  // C. Three-tier mirror array at tightest radius (t7500) + low-quality skipping frost.webp
  await sampleShot('corona-7500-low', 'corona', 7500, vp390, '&lang=zh&quality=low', false, true, 'mirrors=14')
  await sampleShot('corona-7500-med', 'corona', 7500, vp390, '&lang=zh&quality=medium', false, true, 'mirrors=28')
  await sampleShot('corona-7500-high', 'corona', 7500, vp390, '&lang=zh&quality=high', false, true, 'mirrors=48')

  const lowFetched: string[] = []
  const onLowReq = (req: { url: () => string; resourceType: () => string }) => {
    const url = req.url()
    if (req.resourceType() !== 'script' && !url.includes('?url') && /\.(glb|webp)(\?|$)/.test(url)) {
      lowFetched.push(url)
    }
  }
  page.on('request', onLowReq)
  await page.goto(`${BASE}h2.html?level=ice&quality=low&lang=zh`)
  await waitForReady(page, 'ice', true)
  page.off('request', onLowReq)
  const lowSkippedFrost = !lowFetched.some((u) => /frost.*\.webp/.test(u))
  const iceSkippedCorona = !lowFetched.some((u) => /heliostat|umbra-sky|corona-v1/.test(u))
  report.qualityTiers = { lowFetched: [...new Set(lowFetched)], lowSkippedFrost, iceSkippedCorona }

  // D. Right-edge returning crook handoff (t3826-3870, t8746-8790)
  await sampleShot('ice-3861-320', 'ice', 3861, vp320, '&lang=zh')
  await sampleShot('ice-3861-390', 'ice', 3861, vp390, '&lang=zh')
  await sampleShot('ice-3870-390', 'ice', 3870, vp390, '&lang=zh')
  await sampleShot('ice-8760-390', 'ice', 8760, vp390, '&lang=zh')

  // E. H2.3 round-01 real phone replays (Ice t7895-7927, Corona t7631 / t8421-8433) + anti-spoofing check
  const iceBuf = await readFile(ICE_REPLAY)
  const coronaBuf = await readFile(CORONA_REPLAY)
  await page.setViewportSize(vp390)
  await page.goto(`${BASE}h2.html?lang=zh&level=ice`)
  await page.waitForSelector('#lobby')
  await waitForReady(page, 'ice', true)
  await page.locator('#file').setInputFiles({ name: 'sf2-ice-10800.json', mimeType: 'application/json', buffer: iceBuf })
  await page.waitForSelector('#pause')
  await page.tap('#pause')
  const iceSeekMax = Number(await page.locator('#seek').getAttribute('max'))
  for (const t of [7895, 7896, 7926, 7927] as const) {
    await seekTo(page, t)
    await page.tap('#fold')
    if (t === 7895) {
      await capture(page, outDir, shots, 'phone-ice-7895-390', false, 'h2.3-phone')
      await capture(page, outDir, shots, 'phone-ice-7895-390-gray', true, 'h2.3-phone')
      await page.setViewportSize(vp320)
      await page.waitForTimeout(100)
      await capture(page, outDir, shots, 'phone-ice-7895-320', false, 'h2.3-phone')
      await page.setViewportSize(vp390)
      await page.waitForTimeout(100)
    } else {
      await capture(page, outDir, shots, `phone-ice-${t}-390`, false, 'h2.3-phone')
    }
    await page.tap('#fold')
  }
  const playbackExport = (await downloadReplay(page)).replay
  await page.tap('#resume')
  await page.waitForTimeout(200)
  await page.tap('#pause')
  const takeoverExport = (await downloadReplay(page)).replay
  assert.equal(runReplay(takeoverExport).ok, true)

  await page.tap('#back')
  await page.tap('[data-clip=corona]')
  await waitForReady(page, 'corona', true)
  await page.locator('#file').setInputFiles({ name: 'sf2-corona-10800.json', mimeType: 'application/json', buffer: coronaBuf })
  await page.waitForSelector('#pause')
  await page.tap('#pause')
  const coronaSeekMax = Number(await page.locator('#seek').getAttribute('max'))
  for (const t of [7631, 8421, 8422, 8433] as const) {
    await seekTo(page, t)
    await page.tap('#fold')
    await capture(page, outDir, shots, `phone-corona-${t}-390`, false, 'h2.3-phone')
    if (t === 8422) {
      await capture(page, outDir, shots, 'phone-corona-8422-390-gray', true, 'h2.3-phone')
    }
    await page.tap('#fold')
  }
  report.phoneReplays = {
    iceSeekMax,
    coronaSeekMax,
    playbackHasTrialFrames: playbackExport.trialFrames !== undefined,
    playbackHasStartup: playbackExport.startup !== undefined,
    takeoverHasTrialFrames: takeoverExport.trialFrames !== undefined,
    takeoverHasStartup: takeoverExport.startup !== undefined,
    takeoverSim: takeoverExport.sim,
    takeoverNote: takeoverExport.meta?.note ?? null,
  }
  await ctx.close()

  report.errors = errors
  return { report, shots }
}

async function runLifecycleAndStartup(engine: 'chrome' | 'webkit', browser: Browser, outDir?: string) {
  const errors: string[] = []
  const out: Record<string, unknown> = { engine }

  // 1. Cold start to t>=132 verifying startup.models.scenery, 9 monotonic audio marks, renderedTick & t114-130
  const sCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const sPage = await sCtx.newPage()
  sPage.setDefaultTimeout(20000)
  await attachErrorCollectors(sPage, errors)
  const firstFetch: string[] = []
  sPage.on('request', (req) => {
    const u = req.url()
    if (req.resourceType() !== 'script' && !u.includes('?url') && /\.(glb|webp)(\?|$)/.test(u)) {
      firstFetch.push(u)
    }
  })
  await sPage.goto(`${BASE}h2.html?level=ice&lang=zh`)
  await waitForReady(sPage, 'ice', true)
  await sPage.waitForTimeout(350)
  await sPage.tap('#launch')
  await sPage.waitForFunction(() => Number((document.querySelector('#tick')?.textContent ?? '').slice(1)) >= 132)
  await sPage.tap('#pause')
  const { replay } = await downloadReplay(sPage)
  const boot = replay.startup
  assert.ok(boot, `${engine}: missing replay.startup`)
  const audioMarks = [
    boot.audioRequest,
    boot.contextRequest,
    boot.contextCreated,
    boot.graphConnected,
    boot.clipsRequested,
    boot.beforeResume,
    boot.resumeReturned,
    boot.cueScheduled,
    boot.audioReturned,
  ]
  const audioAllFinite = audioMarks.every((v) => typeof v === 'number' && Number.isFinite(v))
  const audioMonotonic = audioAllFinite && audioMarks.every((v, i) => i === 0 || (v as number) >= (audioMarks[i - 1] as number))
  const samples = boot.samples ?? []
  const hasRenderedTickCol = boot.columns?.[6] === 'renderedTick'
  const coversEarly = samples.some((r) => r[0] <= 30)
  const coversFirstFlock = samples.some((r) => r[0] <= 120 && r[6] >= 120)
  const maxTickExcess = samples.reduce((acc, [tick, since]) => {
    const allowed = Math.ceil((since - (boot.audioReturned ?? 0)) * 0.06) + 1
    return Math.max(acc, tick - allowed)
  }, -999)
  out.coldStart = {
    onDemandSkippedCorona: !firstFetch.some((u) => /heliostat|umbra-sky|corona-v1/.test(u)),
    unlockMs: typeof boot.audioReturned === 'number' && typeof boot.audioRequest === 'number'
      ? Math.round((boot.audioReturned - boot.audioRequest) * 10) / 10 : null,
    contextMs: typeof boot.contextCreated === 'number' && typeof boot.contextRequest === 'number'
      ? Math.round((boot.contextCreated - boot.contextRequest) * 10) / 10 : null,
    resumeDeltaMs: typeof boot.resumeReturned === 'number' && typeof boot.beforeResume === 'number'
      ? Math.round((boot.resumeReturned - boot.beforeResume) * 10) / 10 : null,
    launchClipCached: boot.launchClipCached ?? null,
    audioMarks: {
      audioRequest: boot.audioRequest,
      contextRequest: boot.contextRequest,
      contextCreated: boot.contextCreated,
      graphConnected: boot.graphConnected,
      clipsRequested: boot.clipsRequested,
      beforeResume: boot.beforeResume,
      resumeReturned: boot.resumeReturned,
      cueScheduled: boot.cueScheduled,
      audioReturned: boot.audioReturned,
      audioReadyObserved: boot.audioReadyObserved,
    },
    audioAllFinite,
    audioMonotonic,
    models: boot.models,
    hasRenderedTickCol,
    coversEarly,
    coversFirstFlock,
    maxTickExcess,
    first3Samples: samples.slice(0, 3),
    flockSamples: samples.filter((r) => r[6] >= 114 && r[6] <= 130).slice(0, 5),
    trialFrames: replay.trialFrames ?? null,
  }
  await sCtx.close()

  // 2. Rapid switch with 450ms delayed binary GLB + scenery assets
  const rCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const rPage = await rCtx.newPage()
  rPage.setDefaultTimeout(15000)
  await attachErrorCollectors(rPage, errors)
  await rPage.route('**/*', async (route) => {
    if (isBinaryAsset(route, ANY_GLB) || isBinaryAsset(route, ANY_SCENERY)) {
      await new Promise((r) => setTimeout(r, 450))
      return route.continue()
    }
    return route.continue()
  })
  await rPage.goto(`${BASE}h2.html?level=corona&lang=zh`)
  await rPage.waitForSelector('nav button')
  await rPage.locator('nav').evaluate((nav) => {
    for (const id of ['ice', 'corona', 'ice', 'corona', 'ice']) {
      nav.querySelector<HTMLButtonElement>(`[data-clip=${id}]`)!.click()
    }
  })
  await rPage.waitForTimeout(1000)
  const raceEndIce = await waitForReady(rPage, 'ice', true)
  await rPage.tap('[data-clip=corona]')
  await rPage.waitForTimeout(1000)
  const raceEndCorona = await waitForReady(rPage, 'corona', true)
  out.rapidSwitch = { raceEndIce, raceEndCorona }
  await rCtx.close()

  // 3. Fault injection on each scenery asset + retry recovery
  const faults: Record<string, { failed: DatasetSnapshot; recovered: DatasetSnapshot }> = {}
  const faultList: Array<['ice' | 'corona', string, RegExp]> = [
    ['ice', 'rift-v1.glb', /rift-v1.*\.glb(\?|$)/],
    ['ice', 'rift-sky.webp', /rift-sky.*\.webp(\?|$)/],
    ['ice', 'frost.webp', /frost.*\.webp(\?|$)/],
    ['corona', 'heliostat-v1.glb', /heliostat-v1.*\.glb(\?|$)/],
    ['corona', 'umbra-sky.webp', /umbra-sky.*\.webp(\?|$)/],
  ]
  const fCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const fPage = await fCtx.newPage()
  fPage.setDefaultTimeout(15000)
  await attachErrorCollectors(fPage, errors)
  for (const [lv, label, re] of faultList) {
    const handler = (route: Route) =>
      isBinaryAsset(route, re) ? route.fulfill({ status: 503, body: '' }) : route.continue()
    await fPage.route('**/*', handler)
    await fPage.goto(`${BASE}h2.html?level=${lv}&sample=1&at=${lv === 'ice' ? 2829 : 2228}&lang=zh`)
    await fPage.waitForSelector(`#space[data-scenery=fallback][data-${lv}=ready]`)
    const failed = await readDataset(fPage)
    if (outDir && engine === 'chrome' && label === 'rift-v1.glb') {
      await fPage.waitForTimeout(100)
      await fPage.screenshot({ path: join(outDir, 'fallback-ice-scenery-2829.png') })
    }
    await fPage.unroute('**/*', handler)
    await fPage.tap('#fold')
    await fPage.tap('#back')
    await fPage.tap(`[data-clip=${lv}]`)
    const recovered = await waitForReady(fPage, lv, true)
    faults[label] = { failed, recovered }
  }
  out.sceneryFaults = faults
  await fCtx.close()

  // 4. Late scenery load while paused (verify canvas actually repaints!)
  const lCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const lPage = await lCtx.newPage()
  lPage.setDefaultTimeout(15000)
  await attachErrorCollectors(lPage, errors)
  await lPage.route('**/*', async (route) => {
    if (isBinaryAsset(route, /rift-v1.*\.glb|rift-sky.*\.webp|frost.*\.webp/)) {
      await new Promise((r) => setTimeout(r, 900))
      return route.continue()
    }
    return route.continue()
  })
  await lPage.goto(`${BASE}h2.html?level=ice&sample=1&at=2829&lang=zh`)
  await lPage.waitForSelector('#panel.folded')
  await lPage.waitForSelector('#space[data-ice=ready]')
  const dsBefore = await readDataset(lPage)
  const bufBefore = await lPage.locator('#space').screenshot()
  await lPage.waitForSelector('#space[data-scenery=ready]')
  await lPage.waitForTimeout(120)
  const dsAfter = await readDataset(lPage)
  const bufAfter = await lPage.locator('#space').screenshot()
  out.latePausedLoad = {
    dsBefore,
    dsAfter,
    repaintedWhilePaused: !Buffer.compare(bufBefore, bufAfter) ? false : true,
  }
  await lCtx.close()

  // 5. Real retry from post-kill outro (at=10200 -> #retry resets tick & clears defeat outro)
  const tCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const tPage = await tCtx.newPage()
  tPage.setDefaultTimeout(15000)
  await attachErrorCollectors(tPage, errors)
  await tPage.goto(`${BASE}h2.html?level=ice&sample=1&at=10200&lang=zh`)
  await tPage.waitForSelector('#panel.folded')
  await waitForReady(tPage, 'ice', true)
  const beforeRetryTick = await readTick(tPage)
  await tPage.tap('#fold')
  await tPage.tap('#retry')
  await tPage.waitForTimeout(300)
  await tPage.tap('#pause')
  const afterRetryTick = await readTick(tPage)
  const afterRetryReplay = (await downloadReplay(tPage)).replay
  out.retryFromOutro = {
    beforeRetryTick,
    afterRetryTick,
    afterRetryTicks: afterRetryReplay.ticks,
    hasStartupOnRetry: afterRetryReplay.startup !== undefined,
  }
  await tCtx.close()

  out.errors = errors
  return out
}

async function main() {
  if (CHECK_ONLY) {
    const browser = await launchBrowser('chrome')
    try {
      console.log(JSON.stringify(await preflight(browser), null, 2))
    } finally {
      await browser.close()
    }
    return
  }

  const outDir = process.env.H24_OUT || (await mkdtemp(join(tmpdir(), 'sf2-h24-neon-')))
  await mkdir(outDir, { recursive: true })
  try {
    const chrome = await launchBrowser('chrome')
    let chromeAudit: { report: Record<string, unknown>; shots: ShotMeta[] }
    let chromeLife: Record<string, unknown>
    try {
      chromeAudit = await runChromeAudit(chrome, outDir)
      chromeLife = await runLifecycleAndStartup('chrome', chrome, outDir)
    } finally {
      await chrome.close()
    }

    const wk = await launchBrowser('webkit')
    let wkLife: Record<string, unknown>
    try {
      wkLife = await runLifecycleAndStartup('webkit', wk)
    } finally {
      await wk.close()
    }

    const fullReport = {
      base: BASE,
      outDir,
      ...chromeAudit.report,
      lifecycle: { chrome: chromeLife, webkit: wkLife },
      shotCount: chromeAudit.shots.length + 1,
      shots: chromeAudit.shots,
    }
    await writeFile(join(outDir, 'report.json'), JSON.stringify(fullReport, null, 2))
    console.log(
      JSON.stringify(
        {
          outDir,
          shotCount: chromeAudit.shots.length + 1,
          chromeErrors: (chromeAudit.report.errors as string[]).length + (chromeLife.errors as string[]).length,
          webkitErrors: (wkLife.errors as string[]).length,
        },
        null,
        2,
      ),
    )
  } catch (err) {
    if (!process.env.H24_OUT) await rm(outDir, { recursive: true, force: true })
    throw err
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
