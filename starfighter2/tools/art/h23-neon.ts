// Independent H2.3 multi-viewport, model comparison, fallback, and replay timeline audit.
// Outputs screenshots only to H23_OUT (or a private tmpdir), never inside the git repo.
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium, type Browser, type Page, type Route } from 'playwright-core'
import type { Replay } from '../../src/contract'
import { runReplay } from '../../src/sim'

const BASE = (process.env.H23_URL ?? 'http://localhost:5174/').replace(/\/?$/, '/')
const CHECK_ONLY = process.argv.includes('--check')
const CORONA_REPLAY = resolve(process.cwd(), 'docs/replay/h2.2/round-01/sf2-corona-10800.json')
const REPLAY_TICKS = [6040, 7666, 7667, 7702, 7717, 7718, 9500] as const

type DatasetSnapshot = Record<string, string | undefined>

interface ShotMeta {
  file: string
  url: string
  viewport: string
  dataset: DatasetSnapshot
  tick: string
  gray?: boolean
  note?: string
}

interface ExportedReplay extends Replay {
  trialFrames?: Record<string, unknown>
}

async function canReach(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) })
    return res.ok
  } catch {
    return false
  }
}

function isBinaryGlb(route: Route): boolean {
  const req = route.request()
  const url = req.url()
  if (req.resourceType() === 'script') return false
  if (url.includes('?url') || url.includes('&url')) return false
  return /\.glb(\?|$)/.test(url)
}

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

async function waitForModelsSettled(page: Page, timeoutMs = 8000): Promise<DatasetSnapshot> {
  await page.waitForFunction(
    () => {
      const ds = (document.querySelector('#space') as HTMLElement | null)?.dataset
      if (!ds) return false
      return !Object.values(ds).some((v) => v === 'loading')
    },
    { timeout: timeoutMs },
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
  await page.waitForTimeout(100)
  const file = `${name}.png`
  await page.screenshot({ path: join(outDir, file) })
  const dataset = await readDataset(page)
  const tick = await readTick(page)
  if (gray) await setGrayscale(page, false)
  shots.push({ file, url: page.url(), viewport, dataset, tick, ...(gray ? { gray: true } : {}), ...(note ? { note } : {}) })
}

async function preflight(browser: Browser) {
  const reused5174 = await canReach(BASE + 'h2.html')
  if (!reused5174) {
    return {
      reused5174: false,
      base: BASE,
      errors: [`Cannot reach ${BASE}h2.html`],
    }
  }
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const page = await ctx.newPage()
  page.setDefaultTimeout(10000)
  const errors: string[] = []
  const glbRequests: Record<'ice' | 'corona', string[]> = { ice: [], corona: [] }
  page.on('pageerror', (e) => errors.push(e.message))

  const probe = async (level: 'ice' | 'corona') => {
    const onReq = (req: { url: () => string; resourceType: () => string }) => {
      const url = req.url()
      if (req.resourceType() !== 'script' && !url.includes('?url') && /\.glb(\?|$)/.test(url)) {
        glbRequests[level].push(url)
      }
    }
    page.on('request', onReq)
    await page.goto(`${BASE}h2.html?lang=zh&level=${level}`)
    await page.waitForSelector('#lobby')
    await page.waitForTimeout(1000)
    const dataset = await waitForModelsSettled(page).catch(() => readDataset(page))
    const title = await page.title()
    const hero = (await page.locator('.hero small').textContent())?.trim() ?? ''
    const perfMarks = await page.evaluate(() => ({
      marks: performance.getEntriesByType('mark').map((e) => e.name),
      measures: performance.getEntriesByType('measure').map((e) => ({ name: e.name, duration: Math.round(e.duration) })),
    }))
    page.off('request', onReq)
    return { title, hero, dataset, glbRequests: [...new Set(glbRequests[level])], perfMarks }
  }

  const icePreflight = await probe('ice')
  const coronaPreflight = await probe('corona')
  await ctx.close()

  return {
    reused5174,
    base: BASE,
    h23Title: icePreflight.title.includes('H2.3'),
    icePreflight,
    coronaPreflight,
    errors,
  }
}

async function runFull(browser: Browser, outDir: string) {
  await mkdir(outDir, { recursive: true })
  const shots: ShotMeta[] = []
  const errors: string[] = []
  const report: Record<string, unknown> = { base: BASE, outDir }

  const ctx = await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true })
  const page = await ctx.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))

  // 1. Multi-viewport lobby (320x568 ZH & EN, muted)
  await page.goto(BASE + 'h2.html?lang=zh&level=ice')
  await page.waitForSelector('#lobby')
  const title = await page.title()
  const hero = (await page.locator('.hero small').textContent())?.trim() ?? ''
  report.title = title
  report.hero = hero
  assert.ok(title.includes('H2.3'), `Expected H2.3 title, got: ${title}`)

  // Mute via button if enabled
  const soundLabel = (await page.locator('#sound').textContent()) ?? ''
  if (!soundLabel.includes('静音') && !soundLabel.includes('Muted')) {
    await page.tap('#sound')
  }
  const iceLobbyDataset = await waitForModelsSettled(page)
  const zhFit = await checkOverflow(page, '#lobby')
  await capture(page, outDir, shots, 'lobby-320-zh-muted', false, `fit=${zhFit}`)
  await page.tap('#lang')
  await page.waitForTimeout(150)
  const enFit = await checkOverflow(page, '#lobby')
  await capture(page, outDir, shots, 'lobby-320-en-muted', false, `fit=${enFit}`)
  report.lobby = { zhFit, enFit, iceLobbyDataset }

  // 2. Startup timing telemetry on live Ice & Corona launch
  const startupTiming: Record<string, unknown> = {}
  for (const level of ['ice', 'corona'] as const) {
    await page.goto(`${BASE}h2.html?lang=zh&level=${level}`)
    await page.waitForSelector('#lobby')
    await waitForModelsSettled(page)
    const t0 = Date.now()
    await page.tap('#launch')
    await page.waitForFunction(() => (document.querySelector('#tick')?.textContent?.length ?? 0) >= 2)
    const firstTickMs = Date.now() - t0
    await page.waitForTimeout(400)
    await page.tap('#pause')
    const { replay } = await downloadReplay(page)
    const perf = await page.evaluate(() => ({
      marks: performance.getEntriesByType('mark').map((e) => ({ name: e.name, start: Math.round(e.startTime) })),
      measures: performance.getEntriesByType('measure').map((e) => ({ name: e.name, duration: Math.round(e.duration) })),
    }))
    startupTiming[level] = {
      firstTickMs,
      sim: replay.sim,
      version: replay.contract,
      trialFrames: replay.trialFrames ?? null,
      perf,
      dataset: await readDataset(page),
    }
  }
  report.startupTiming = startupTiming

  // 3. Ice high-cut Crooks (t3760 y=150, t5620 y=166) across viewports + legacy comparison
  const sampleShot = async (
    name: string,
    level: 'ice' | 'corona',
    at: number,
    vp: { width: number; height: number },
    extra = '',
    gray = false,
    note?: string,
  ) => {
    await page.setViewportSize(vp)
    await page.goto(`${BASE}h2.html?level=${level}&sample=1&at=${at}${extra}`)
    await page.waitForSelector('#panel.folded')
    await waitForTick(page, at)
    await waitForModelsSettled(page)
    await capture(page, outDir, shots, name, gray, note)
  }

  await sampleShot('ice-crook150-320', 'ice', 3760, { width: 320, height: 568 }, '&lang=zh')
  await sampleShot('ice-crook150-390', 'ice', 3760, { width: 390, height: 844 }, '&lang=zh')
  await sampleShot('ice-crook150-390-legacy', 'ice', 3760, { width: 390, height: 844 }, '&lang=zh&units=legacy')
  await sampleShot('ice-crook150-1280', 'ice', 3760, { width: 1280, height: 720 }, '&lang=zh')
  await sampleShot('ice-crook166-390', 'ice', 5620, { width: 390, height: 844 }, '&lang=zh')
  await sampleShot('ice-crook166-390-legacy', 'ice', 5620, { width: 390, height: 844 }, '&lang=zh&units=legacy')

  // 4. Ice corner downward prompt & retraction check (via takeover from sample at t3660 and t5520)
  for (const [startAt, holdTarget, name] of [
    [3660, 3756, 'ice-crook150-prompt-retract'],
    [5520, 5616, 'ice-crook166-prompt-retract'],
  ] as const) {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(`${BASE}h2.html?level=ice&sample=1&at=${startAt}&lang=zh`)
    await page.waitForSelector('#panel.folded')
    await waitForTick(page, startAt)
    await waitForModelsSettled(page)
    await page.tap('#fold')
    await page.tap('#resume') // take over in live mode from sample state
    await page.waitForTimeout(Math.round(((holdTarget - startAt) / 60) * 1000) + 120)
    await page.tap('#pause')
    await page.tap('#fold')
    await capture(page, outDir, shots, name, false, `takeover ${startAt}->${await readTick(page)}`)
  }

  // 5. Icebreaker (t9288, t9312, t9420) GLB vs legacy + grayscale
  await sampleShot('ice-breaker-9288-390', 'ice', 9288, { width: 390, height: 844 }, '&lang=zh')
  await sampleShot('ice-breaker-9312-390', 'ice', 9312, { width: 390, height: 844 }, '&lang=zh')
  await sampleShot('ice-breaker-9312-390-legacy', 'ice', 9312, { width: 390, height: 844 }, '&lang=zh&units=legacy')
  await sampleShot('ice-breaker-9312-390-gray', 'ice', 9312, { width: 390, height: 844 }, '&lang=zh', true)
  await sampleShot('ice-breaker-9420-390', 'ice', 9420, { width: 390, height: 844 }, '&lang=zh')
  await sampleShot('ice-breaker-9420-390-gray', 'ice', 9420, { width: 390, height: 844 }, '&lang=zh', true)

  // 6. Corona 5 units (glider, scribe, chord, relay, eclipse) GLB vs legacy + gray + 320 EN + 1280
  await sampleShot('corona-410-390', 'corona', 410, { width: 390, height: 844 }, '&lang=zh')
  await sampleShot('corona-410-390-legacy', 'corona', 410, { width: 390, height: 844 }, '&lang=zh&units=legacy')
  await sampleShot('corona-455-390-idle', 'corona', 455, { width: 390, height: 844 }, '&lang=zh')
  await sampleShot('corona-2228-390', 'corona', 2228, { width: 390, height: 844 }, '&lang=zh')
  await sampleShot('corona-2228-390-legacy', 'corona', 2228, { width: 390, height: 844 }, '&lang=zh&units=legacy')
  await sampleShot('corona-2228-390-gray', 'corona', 2228, { width: 390, height: 844 }, '&lang=zh', true)
  await sampleShot('corona-7683-390', 'corona', 7683, { width: 390, height: 844 }, '&lang=zh')
  await sampleShot('corona-9412-390', 'corona', 9412, { width: 390, height: 844 }, '&lang=zh')
  await sampleShot('corona-9412-390-legacy', 'corona', 9412, { width: 390, height: 844 }, '&lang=zh&units=legacy')
  await sampleShot('corona-9412-390-gray', 'corona', 9412, { width: 390, height: 844 }, '&lang=zh', true)
  await sampleShot('corona-9412-320-en', 'corona', 9412, { width: 320, height: 568 }, '&lang=en')
  await sampleShot('corona-9412-1280', 'corona', 9412, { width: 1280, height: 720 }, '&lang=zh')

  // 7. H2.2 round-01 Corona 10,800-tick replay import, immediate pause, seek, resume, takeover, export
  const replayBuf = await readFile(CORONA_REPLAY)
  const originalReplay = JSON.parse(replayBuf.toString()) as Replay
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(BASE + 'h2.html?lang=zh&level=corona')
  await page.waitForSelector('#lobby')
  await waitForModelsSettled(page)
  await page.locator('#file').setInputFiles({
    name: 'sf2-corona-10800.json',
    mimeType: 'application/json',
    buffer: replayBuf,
  })
  await page.waitForSelector('#pause')
  await page.tap('#pause')
  const immediateSeekMax = Number(await page.locator('#seek').getAttribute('max'))
  const immediateSeekVal = Number((await page.locator('#seek').inputValue()) || '0')
  const immediateTick = await readTick(page)
  const immediateResult = (await page.locator('#result').textContent())?.trim() ?? ''

  const seekResults: Record<string, { ok: boolean; tick?: string; error?: string }> = {}
  for (const t of REPLAY_TICKS) {
    if (t > immediateSeekMax) {
      seekResults[String(t)] = { ok: false, error: `seek.max=${immediateSeekMax} < ${t}` }
      continue
    }
    await seekTo(page, t)
    await page.tap('#fold')
    await capture(page, outDir, shots, `replay-corona-${t}`, false, `sourceSim=${originalReplay.sim}`)
    seekResults[String(t)] = { ok: true, tick: await readTick(page) }
    await page.tap('#fold')
  }

  // Resume/takeover from latest seek (if possible) or original position, advance, pause, export
  if (immediateSeekMax >= 9500) {
    await seekTo(page, 9500)
  }
  await page.tap('#resume')
  await page.waitForTimeout(350)
  await page.tap('#pause')
  const { replay: exported } = await downloadReplay(page)
  const verify = runReplay(exported)
  report.replayTimeline = {
    sourceFile: 'docs/replay/h2.2/round-01/sf2-corona-10800.json',
    sourceSim: originalReplay.sim,
    sourceTicks: originalReplay.ticks,
    immediateSeekMax,
    immediateSeekVal,
    immediateTick,
    immediateResult,
    seekResults,
    takeoverExport: {
      ok: verify.ok,
      sim: exported.sim,
      contract: exported.contract,
      ticks: exported.ticks,
      note: exported.meta?.note ?? null,
    },
  }
  await ctx.close()

  // 8. Clean-context GLB 503 fallback test (skip Vite ?url script imports)
  const fallbackCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const fallbackPage = await fallbackCtx.newPage()
  fallbackPage.setDefaultTimeout(12000)
  const fallbackErrors: string[] = []
  fallbackPage.on('pageerror', (e) => fallbackErrors.push(e.message))
  const blockedUrls: string[] = []
  await fallbackPage.route('**/*', (route) => {
    if (isBinaryGlb(route)) {
      blockedUrls.push(route.request().url())
      return route.fulfill({ status: 503, body: '' })
    }
    return route.continue()
  })
  const fallbackResults: Record<string, DatasetSnapshot> = {}
  for (const [level, at] of [
    ['ice', 9312],
    ['corona', 9412],
  ] as const) {
    await fallbackPage.goto(`${BASE}h2.html?level=${level}&sample=1&at=${at}&lang=zh`)
    await fallbackPage.waitForSelector('#panel.folded')
    await waitForTick(fallbackPage, at)
    await fallbackPage.waitForTimeout(400)
    fallbackResults[level] = await waitForModelsSettled(fallbackPage)
    await capture(fallbackPage, outDir, shots, `fallback-${level}-${at}`, false, 'glb-503')
  }
  report.fallback = { blockedUrls: [...new Set(blockedUrls)], fallbackResults, pageErrors: fallbackErrors }
  await fallbackCtx.close()

  // 9. Clean-context rapid-switch race test with 450ms delayed binary GLB fetch
  const raceCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const racePage = await raceCtx.newPage()
  racePage.setDefaultTimeout(15000)
  const raceErrors: string[] = []
  racePage.on('pageerror', (e) => raceErrors.push(e.message))
  const delayedUrls: string[] = []
  await racePage.route('**/*', async (route) => {
    if (isBinaryGlb(route)) {
      delayedUrls.push(route.request().url())
      await new Promise((r) => setTimeout(r, 450))
      return route.continue()
    }
    return route.continue()
  })
  await racePage.goto(BASE + 'h2.html?level=corona&lang=zh')
  await racePage.waitForSelector('nav button')
  await racePage.locator('nav').evaluate((nav) => {
    for (const id of ['ice', 'corona', 'ice', 'corona', 'ice']) {
      nav.querySelector<HTMLButtonElement>(`[data-clip=${id}]`)!.click()
    }
  })
  await racePage.waitForTimeout(900)
  const raceEndIce = await waitForModelsSettled(racePage)
  await racePage.tap('[data-clip=corona]')
  await racePage.waitForTimeout(900)
  const raceEndCorona = await waitForModelsSettled(racePage)
  report.rapidSwitch = {
    delayedUrls: [...new Set(delayedUrls)],
    raceEndIce,
    raceEndCorona,
    pageErrors: raceErrors,
  }
  await raceCtx.close()

  report.errors = errors
  report.shots = shots
  await writeFile(join(outDir, 'report.json'), JSON.stringify(report, null, 2))
  console.log(JSON.stringify({ outDir, shotCount: shots.length, errors: errors.length }, null, 2))
}

async function main() {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    if (CHECK_ONLY) {
      console.log(JSON.stringify(await preflight(browser), null, 2))
      return
    }
    const outDir = process.env.H23_OUT || (await mkdtemp(join(tmpdir(), 'sf2-h23-neon-')))
    try {
      await runFull(browser, outDir)
    } catch (err) {
      if (!process.env.H23_OUT) await rm(outDir, { recursive: true, force: true })
      throw err
    }
  } finally {
    await browser.close()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
