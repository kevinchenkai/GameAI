// Browser smoke check. Frame intervals here only describe this machine.
import { readFileSync } from 'node:fs'
import { captureMode } from './artifacts'
import { startSession } from './session'
import type { FrameMeter } from '../../src/engine/frames'
import type { SimSnapshot } from '../../src/contract'
declare global {
  interface Window {
    __sf2: {
      loadReplay(data: unknown, at: number): void
      snapshot(): SimSnapshot
      frames(): ReturnType<FrameMeter['report']>
    }
  }
}

const preview = process.argv.includes('--vfx')
const mode = captureMode(process.argv.slice(2))
const { run, browser, base, close } = await startSession(preview ? 'flight-vfx' : 'flight', mode)
let passed = false
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
  })
  const shot = async (name: string) => {
    if (mode !== 'none') run.write(name + '.png', await page.screenshot())
  }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(base)
  await page.waitForSelector('[data-gunship="gunship-v2"][data-model="swift-v2"][data-units="blender"]')
  for (const variant of ['B', 'A']) {
    await page.locator('#previous').tap()
    await page.waitForFunction((id) => document.querySelector('#craft')?.textContent?.endsWith(id), variant)
    await shot('hangar-' + variant)
  }
  const metrics: Record<string, unknown> = {}
  for (const version of preview ? ['off', '1'] : ['gunship-v2', 'legacy', 'fallback']) {
    if (version === 'fallback') await page.route('**/gunship-v2.glb', (route) => route.abort())
    await page.goto(
      base +
        '?replay=pressure&at=41&perf=1' +
        (preview ? '&vfx=' + version : version === 'legacy' ? '&gunship=legacy' : ''),
    )
    await page.waitForSelector('[data-gunship="' + (preview ? 'gunship-v2' : version) + '"]')
    await page.waitForFunction(
      () =>
        window.__sf2.snapshot().tick > 2480 &&
        window.__sf2.snapshot().entities.some((e) => e.kind === 'gunship'),
    )
    await shot(version)
    if (version !== 'fallback') {
      await page.waitForFunction(() => window.__sf2.snapshot().tick >= 3121, null, { timeout: 60000 })
      metrics[version] = await page.evaluate(() => window.__sf2.frames())
    }
    console.log(version, metrics[version] ?? 'played')
  }
  if (preview) {
    await page.goto(base + '?vfx=1&perf=1')
    await page.waitForSelector('[data-gunship="gunship-v2"][data-model="swift-v2"][data-units="blender"]')
    await page.waitForSelector('[data-debris="blender"]')
    await page.locator('#start').tap()
    for (const [key, file, at, until] of [
      ['r1', 'sf2-m0-3600.json', 41, 2650],
      ['hold', 'round-06/simulated-hold.json', 36, 2405],
      ['r6', 'sf2-m0-3600-6.json', 55, 3600],
    ] as const) {
      const data = JSON.parse(readFileSync('tests/fixtures/replays/' + file, 'utf8'))
      await page.evaluate(({ data, at }) => window.__sf2.loadReplay(data, at), { data, at })
      await page.waitForFunction((t) => window.__sf2.snapshot().tick >= t, until, { timeout: 30000 })
      metrics[key] = await page.evaluate(() => window.__sf2.frames())
    }
    await page.waitForSelector('main[data-screen="result"]')
    await shot('result')
    // Lose just the fragment asset. The original hull should still load, die and retire.
    await page.route('**/gunship-debris.glb', (route) => route.abort())
    await page.goto(base + '?vfx=1')
    await page.waitForSelector('[data-gunship="gunship-v2"][data-debris="fallback"]')
    const seventh = JSON.parse(readFileSync('tests/fixtures/replays/sf2-m0-3600-7.json', 'utf8'))
    await page.evaluate((data) => window.__sf2.loadReplay(data, 37), seventh)
    await page.waitForFunction(() => window.__sf2.snapshot().tick >= 2275)
    await shot('debris-fallback')
    await page.waitForFunction(() => window.__sf2.snapshot().tick >= 2351)
    await page.unroute('**/gunship-debris.glb')
    for (const units of ['legacy', 'fallback']) {
      if (units === 'fallback') await page.route('**/units-v1.glb', (route) => route.abort())
      await page.goto(base + (units === 'legacy' ? '?units=legacy' : ''))
      await page.waitForSelector('[data-gunship="gunship-v2"][data-units="' + units + '"]')
      await page.locator('#start').tap()
      await page.waitForFunction(() => window.__sf2.snapshot().tick > 70)
      await page.locator('#pause').tap()
      await page.waitForSelector('main[data-screen="paused"]')
      await page.locator('#home').tap()
      await page.locator('#start').tap()
      await page.evaluate((data) => window.__sf2.loadReplay(data, 37), seventh)
      await page.waitForFunction(() => window.__sf2.snapshot().tick >= 2240)
      await shot('units-' + units)
      console.log('units', units, 'played')
    }
  }
  if (errors.length) throw Error(errors.join('\n'))
  run.write('metrics.json', JSON.stringify(metrics, null, 2))
  passed = true
} finally {
  await close(passed)
}
