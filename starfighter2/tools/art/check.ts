// npm run art:check [-- --legacy] — local only. Nothing in tests/fixtures/replays is published.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { runBot } from '../sim/common'
import { shooterBot, idleBot } from '../sim/bots'
import type { Replay } from '../../src/contract'
import { phaseReplay, phases, solidTick } from './phaseReplay'
import { runReplay } from '../../src/sim'
import type { renderSeries } from './frame'

const preview = process.argv.includes('--vfx')
const legacy = process.argv.includes('--legacy')
const width = Number(process.env.ART_WIDTH || 390)
const height = Number(process.env.ART_HEIGHT || 844)
const dir =
  '.checks/' +
  (preview ? 'vfx/' : '') +
  (process.argv.includes('--full') ? 'full-art/' : 'art/') +
  (legacy ? 'legacy' : 'swift') +
  '-' +
  width +
  'x' +
  height
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => i + a)
const cases: Record<string, number[]> = {
  r1: [2460, 2520, 2536, 2547, 2560, 1047],
  r2: [3496, 3497, 3538, 3539, 3550, 3556, 2819, 1353, 3555],
  r3: [
    895, 900, 905, 917, 918, 925, 926, 2225, 2240, 2255, 2262, 2263, 2275, 1600, 1616, 1622, 1630, 1631, 1660,
    1691, 3520, 3536, 3538, 3539, 3541, 3550, 3575, 3244, 3247, 1476, 571,
  ],
  r4: [767, 1478, 2240, 2608, 2842, 2843, 2848, 3582, 3588],
  r5: [711, 1330, 1521, 1523, 2236, 2237, 2843, 2846, 2847, 2975, 3338, 3359, 3539, 3547],
  pressure: [2814, 2819, 2843, 2939],
  shooter: [...range(1157, 1190), ...range(2540, 2580), ...range(3505, 3525)],
}
cases.r1.push(2250, 2525, 2546)
cases.r3.push(...range(631, 638), 882, 893, 2203, 2221, 2231)
cases.r5.push(690, 705, 719)
cases.shooter.push(843, 844, 999, 1000, 1156, 2303, 2304, 2421, 2422, 2539)
const full = process.argv.includes('--full')
for (const [from, to] of [
  [600, 660],
  [2100, 2160],
])
  cases.r3.push(...(full ? range(from, to) : [from, from + 30, to - 2, to - 1, to]))
for (const [from, to] of [
  [1379, 1623],
  [2939, 3189],
])
  cases.pressure.push(...(full ? range(from, to) : [from, from + 60, to - 60, to - 1, to]))
const sequence = (from: number, to: number, key: number[]) => (full ? range(from, to) : key)
cases.r6 = [
  312,
  316,
  518,
  736,
  2185,
  2194,
  2203,
  3600,
  ...sequence(736, 836, [735, 737, 743, 744, 750, 761, 787, 835, 836]),
  ...sequence(2224, 2324, [2223, 2224, 2226, 2232, 2245, 2264, 2298, 2324]),
  ...range(3357, 3365),
  ...range(3524, 3530),
]
// Human round 7: paired hits on different targets, a one-tick intercept and a five-round clear.
cases.r7 = [
  ...range(183, 188),
  686,
  687,
  688,
  ...sequence(747, 848, [747, 748, 750, 756, 761, 772, 790, 847, 848]),
  ...sequence(2249, 2351, [2249, 2251, 2253, 2259, 2262, 2265, 2275, 2283, 2304, 2349, 2351]),
  2843,
  2844,
  2880,
]
cases.shooter.push(...range(839, 852), ...range(1001, 1007), 1198, 1226, 1255, 1256)
cases.hold = [
  ...sequence(2203, 2302, [2203, 2231, 2259, 2274, 2275, 2277, 2284, 2301, 2302]),
  2306,
  2310,
  2317,
  2328,
  2334,
]
cases.idle = [1063, 1123, 1205]
cases.r1.push(...sequence(2546, 2600, [2546, 2547, 2554, 2555, 2561, 2570, 2578, 2595, 2600]))
cases.r3.push(...sequence(900, 960, [918, 922, 926, 930, 942, 949, 960]))
cases.r5.push(...range(1521, 1530))
cases.r2.push(...range(3550, 3560))
cases.pressure.push(1325, 2951, 2953)
cases.shooter.push(1155, 2538)
if (preview) {
  for (const phase of phases) cases['phase' + phase] = range(solidTick - 1, solidTick + phase + 6)
  cases.r8 = [2218, ...range(2230, 2243), ...range(2858, 2872), ...range(3350, 3363)]
  cases.hold8 = range(2218, 2330)
  cases.r1.push(1320, 1321, 1337, 1350, 1365)
  cases.pressure.push(...range(3000, 3480).filter((t) => full || t % 30 === 0))
  cases.r7.push(718, 719, 732, 746, ...range(747, 756), 2229, 2230, ...range(2842, 2850))
  cases.lift749 = range(748, 752)
  cases.lift750 = range(748, 752)
  cases.hold7 = [2274, 2275, 2324, 2343, 2344, 2345, 2346, 2352]
  cases.pressure.push(1324, 1326, 1378, 1379, 2807, ...range(2900, 2945))
}
for (const name of Object.keys(cases)) cases[name] = [...new Set(cases[name])]
const files: Record<string, string> = {
  r1: 'tests/fixtures/replays/sf2-m0-3600.json',
  r2: 'tests/fixtures/replays/sf2-m0-3600-2.json',
  r3: 'tests/fixtures/replays/sf2-m0-3600-3.json',
  r4: 'tests/fixtures/replays/sf2-m0-3600-4.json',
  r5: 'tests/fixtures/replays/sf2-m0-3600-5.json',
  r6: 'tests/fixtures/replays/sf2-m0-3600-6.json',
  r7: 'tests/fixtures/replays/sf2-m0-3600-7.json',
  r8: 'tests/fixtures/replays/sf2-m0-3600-8.json',
  hold8: 'tests/fixtures/replays/round-08/simulated-hold.json',
  lift749: 'tests/fixtures/replays/round-07/simulated-lift-749.json',
  lift750: 'tests/fixtures/replays/round-07/simulated-lift-750.json',
  hold7: 'tests/fixtures/replays/round-07/simulated-hold.json',
  hold: 'tests/fixtures/replays/round-06/simulated-hold.json',
  pressure: 'public/replays/pressure.json',
}
const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, hmr: false, open: false },
})
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', headless: true }).catch(async (error) => {
  await server.close()
  throw error
})
try {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: Number(process.env.ART_DPR || 1),
  })
  const browserErrors: string[] = []
  page.on('pageerror', (e) => browserErrors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') browserErrors.push(msg.text())
  })
  await page.goto(
    server.resolvedUrls!.local[0] +
      'tools/art/check.html' +
      '?vfx=' +
      Number(preview) +
      (legacy ? '&model=legacy' : ''),
  )
  await page.waitForFunction(() => 'renderSeries' in window)
  mkdirSync(dir, { recursive: true })
  const results = []
  for (const [name, ticks] of Object.entries(cases)) {
    const phase = phases.find((n) => name === 'phase' + n)
    const replay: Replay =
      phase !== undefined
        ? phaseReplay(JSON.parse(readFileSync(files.r8, 'utf8')), phase)
        : name === 'shooter' || name === 'idle'
          ? runBot(name === 'idle' ? idleBot : shooterBot(), { seed: 1, levelId: 'm0' }).replay
          : JSON.parse(readFileSync(files[name], 'utf8'))
    if (!runReplay(replay).ok) throw Error(name + ' replay mismatch')
    for (const depth of [true, false]) {
      const rows = await page.evaluate(
        async (args) =>
          (window as Window & typeof globalThis & { renderSeries: typeof renderSeries }).renderSeries(args),
        {
          replay,
          ticks,
          depth,
          images:
            name === 'hold8'
              ? [2218, 2230, 2231, 2233, 2250, 2260, 2275, 2293, 2325, 2326]
              : name === 'pressure' && full
                ? ticks.filter((t) => t < 3190 || t % 30 === 0)
                : ticks,
        },
      )
      for (const { png, ...row } of rows) {
        const id = name + '-' + row.tick + '-d' + Number(depth)
        if (phase !== undefined && row.tick === solidTick + phase) {
          if (!row.crossings.length || !row.markers.some((m) => m.lethal))
            row.errors.push('phase missing lethal target or solid')
        }
        if (name === 'hold8' && row.tick < 2326 && !row.hint) row.errors.push('missing hold panel')
        if (png) writeFileSync(dir + '/' + id + '.png', Buffer.from(png.split(',')[1], 'base64'))
        results.push({ id, ...row })
      }
      console.log(
        name,
        Number(depth),
        rows.length,
        'frames',
        rows.filter((r) => r.errors.length).length,
        'flagged',
      )
    }
  }
  if (browserErrors.length) throw Error(browserErrors.slice(0, 2).join('\n'))
  writeFileSync(dir + '/report.json', JSON.stringify(results, null, 2))
  const crowded = results.filter((row) => row.rawRatios.some((r) => r < 3))
  console.log(
    'Full annulus below 3:1 (includes neighbouring rounds):',
    crowded.length,
    'frames.',
    'Minimum raw:',
    Math.min(...results.flatMap((row) => row.rawRatios)).toFixed(2),
    'Minimum against background:',
    Math.min(...results.flatMap((row) => row.ratios)).toFixed(2),
  )
  const close = results.flatMap((row) => row.near)
  for (const depth of [0, 1]) {
    for (const tick of [3515, 3518]) {
      const pair = results.find((row) => row.id === 'shooter-' + tick + '-d' + depth)?.near
      if (!pair || pair.length < 2) throw Error('F12 missing close pair at ' + tick)
    }
  }
  console.log(
    'A4b (net clearance <=48):',
    close.length,
    'rounds. Minimum:',
    Math.min(...close.map((b) => b.ratio)).toFixed(3),
  )
  if (process.argv.includes('--strict') && crowded.length) process.exitCode = 1
  const failures = results.filter((x) => x.errors.length)
  console.log(
    dir,
    results.length,
    'frames;',
    failures.length,
    'flagged',
    failures.slice(0, 4).map((r) => [r.id, r.errors]),
  )
  if (failures.length) process.exitCode = 1
} finally {
  await browser.close()
  await server.close()
}
