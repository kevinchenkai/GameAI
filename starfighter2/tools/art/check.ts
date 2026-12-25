// npm run art:check [-- --legacy] — local only. Nothing in tests/fixtures/replays is published.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { startSession } from './session'
import { runBot } from '../sim/common'
import { shooterBot, idleBot, lockerBot } from '../sim/bots'
import type { Replay } from '../../src/contract'
import { phaseReplay, phases, solidTick } from './phaseReplay'
import { runReplay } from '../../src/sim'
import type { checkHearts } from './hearts'
import type { renderSeries } from './frame'
import { captureMode } from './artifacts'
import { summarize, wingKinds } from './contrast'

function splitFlagshipReplay() {
  const bot = lockerBot(true)
  const steer = bot.act
  bot.act = (s) => {
    const input = steer(s)
    return s.entities.some((e) => e.flagship && e.hp === e.hpMax && e.locks === 3)
      ? { ...input, fire: 'lift', pointerDown: false }
      : input
  }
  const { replay, events } = runBot(bot, { seed: 1, levelId: 'm1b' })
  const damage = events.flatMap((e) =>
    e.t === 'damage' && e.by === 'lock' && e.tick >= 9540 ? [[e.tick, e.hp]] : [],
  )
  assert.deepEqual(damage, [
    [9672, 5],
    [9756, 1],
    [9915, 0],
  ])
  return replay
}

const low = process.argv.includes('--low')
const compare = process.argv.includes('--units')
const preview = compare || process.argv.includes('--vfx')
const legacy = process.argv.includes('--legacy')
const width = Number(process.env.ART_WIDTH || (compare ? 360 : 390))
const height = Number(process.env.ART_HEIGHT || (compare ? 800 : 844))
const mode = captureMode(process.argv.slice(2))
const strict = process.argv.includes('--strict')
const sample: Record<string, number[]> = {
  r1: [170, 2547],
  r7: [748],
  r8: [180, 1374, 2860],
  hold8: [2231, 2275],
  r9: [3423],
  pressure: [294, 396],
  i1: [600],
  shooter: [3515, 3518],
  m1b: [9680, 9731, 9770, 9814],
  m1: [3793, 4178, 4934, 7560, 8160, 9660, 10520],
}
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
if (compare && (legacy || full)) throw Error('--units uses the fixed B0 sample and Swift V2')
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
  cases.r1.push(120, 170, 220, 1215, 1320, 1321, 1337, 1350, 1365)
  cases.pressure.push(...range(3000, 3480).filter((t) => full || t % 30 === 0))
  cases.r7.push(718, 719, 732, 746, ...range(747, 756), 2229, 2230, ...range(2842, 2850))
  cases.lift749 = range(748, 752)
  cases.lift750 = range(748, 752)
  cases.hold7 = [2274, 2275, 2324, 2343, 2344, 2345, 2346, 2352]
  cases.pressure.push(1324, 1326, 1378, 1379, 2807, ...range(2900, 2945))
}
// Keep the 395 pre-review screenshot ticks independent from the new stress fixtures.
const holdImages = [2218, 2230, 2231, 2233, 2250, 2260, 2275, 2293, 2325, 2326]
if (compare) {
  for (const name of Object.keys(cases))
    if (!/^(r[1-8]|pressure|hold[78]?|lift749|lift750)$/.test(name)) delete cases[name]
  cases.hold8 = holdImages
} else if (preview) {
  cases.r3.push(3261, 3270, 3282)
  cases.r2.push(381, 416, 458)
  cases.i1 = [600]
  cases.m1bSplit = [...range(9671, 9675), ...range(9755, 9759), ...range(9914, 9918)]
  cases.m1b = [9620, 9680, ...range(9726, 9733), 9740, 9770, ...range(9803, 9806), ...range(9810, 9816)]
  cases.m1 = [
    2503,
    3599,
    3600,
    3670,
    4050,
    ...range(4116, 4125),
    ...range(4709, 4755),
    4767,
    4870,
    5399,
    5400,
    5401,
    5940,
    6244,
    7199,
    7200,
    7560,
    7620,
    8099,
    8100,
    8101,
    8160,
    ...range(8329, 8354),
    8366,
    9200,
    9540,
    9600,
    9660,
    9728,
    9730,
    9750,
    10170,
    10450,
    10799,
    10800,
  ]
  // Paired warning and release, split shots, twin muzzle lanes and the last escort.
  cases.m1.push(
    3728,
    3740,
    3793,
    3810,
    4110,
    4111,
    4134,
    4144,
    4145,
    4169,
    4178,
    4186,
    4187,
    4188,
    4205,
    4258,
    4868,
    4934,
    4970,
    5107,
    5108,
    5109,
    6245,
    6848,
    6910,
    7020,
    7535,
    7559,
    7577,
    7630,
    7688,
    7890,
    8010,
    8070,
    9150,
    9240,
    9359,
    9410,
    9910,
    10175,
    10216,
    10217,
    10448,
    10520,
    10640,
    10720,
  )
  for (const fire of [3770, 4910, 7991, 8030, 10490, 10571]) cases.m1.push(...range(fire - 1, fire + 2))
  // No-kill stress run includes airframes that have normally been destroyed by this point.
  cases.m1Pressure = [5040, 6540, 7671, 8160, 8400, 9360, 10260, 10413, 10800]
  cases.r10 = [800, 808, 1968, 2252, 2260, 3535]
  cases.r11 = [
    ...sequence(750, 780, [764, 765, 773]),
    ...range(1628, 1634),
    ...sequence(1763, 1805, [1763, 1781, 1802]),
    ...sequence(2207, 2244, [2207, 2231, 2233, 2241]),
    3241,
    3251,
    3463,
  ]
  cases.r9 = [
    // Sample the orbit once per second as well as the two shock fronts and chain reactions.
    ...Array.from({ length: 60 }, (_, i) => i * 60 + 1),
    ...range(721, 746),
    ...range(2243, 2273),
    170,
    227,
    600,
    ...range(705, 720),
    726,
    ...range(879, 882),
    1029,
    1030,
    1179,
    2231,
    2235,
    3359,
    3387,
    3396,
    3404,
    ...range(3412, 3426),
    3530,
    3548,
  ]
  cases.pressure.push(294, ...range(396, 402))
  cases.r8.push(...range(180, 190), ...range(1374, 1380))
}
for (const name of Object.keys(cases)) cases[name] = [...new Set(cases[name])]
const files: Record<string, string> = {
  i1: 'public/replays/i1.json',
  r1: 'tests/fixtures/replays/sf2-m0-3600.json',
  r2: 'tests/fixtures/replays/sf2-m0-3600-2.json',
  r3: 'tests/fixtures/replays/sf2-m0-3600-3.json',
  r4: 'tests/fixtures/replays/sf2-m0-3600-4.json',
  r5: 'tests/fixtures/replays/sf2-m0-3600-5.json',
  r6: 'tests/fixtures/replays/sf2-m0-3600-6.json',
  r7: 'tests/fixtures/replays/sf2-m0-3600-7.json',
  r8: 'tests/fixtures/replays/sf2-m0-3600-8.json',
  r9: 'tests/fixtures/replays/sf2-m0-3600-9.json',
  r10: 'tests/fixtures/replays/sf2-m0-3600-10.json',
  r11: 'tests/fixtures/replays/sf2-m0-3600-11.json',
  hold8: 'tests/fixtures/replays/round-08/simulated-hold.json',
  lift749: 'tests/fixtures/replays/round-07/simulated-lift-749.json',
  lift750: 'tests/fixtures/replays/round-07/simulated-lift-750.json',
  hold7: 'tests/fixtures/replays/round-07/simulated-hold.json',
  hold: 'tests/fixtures/replays/round-06/simulated-hold.json',
  pressure: 'public/replays/pressure.json',
}
const label = [
  compare ? 'units' : preview ? 'vfx' : 'art',
  legacy ? 'legacy' : 'swift',
  width + 'x' + height,
  ...(low ? ['low'] : []),
  ...(full ? ['full'] : []),
].join('-')
const { run, browser, base, close } = await startSession(label, mode)
let passed = false
try {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: Number(process.env.ART_DPR || (compare ? 2 : 1)),
  })
  const page = await context.newPage()
  const browserErrors: string[] = []
  page.on('pageerror', (e) => browserErrors.push(e.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') browserErrors.push(msg.text())
  })
  const checkUrl =
    base +
    'tools/art/check.html' +
    '?vfx=' +
    Number(preview) +
    (low ? '&quality=low' : '') +
    (legacy ? '&model=legacy' : '')
  const reference = compare ? await page.context().newPage() : undefined
  if (reference) {
    reference.on('pageerror', (e) => browserErrors.push(e.message))
    await reference.goto(checkUrl + '&units=legacy')
    await reference.waitForFunction(() => 'renderSeries' in window)
    await reference.waitForSelector('[data-units=legacy]')
  }
  await page.goto(checkUrl)
  await page.waitForFunction(() => 'renderSeries' in window)
  if (preview && !compare) {
    const flights: Replay[] = range(1, 11).map((n) => JSON.parse(readFileSync(files['r' + n], 'utf8')))
    const layers = await page.evaluate(
      (input) =>
        (window as Window & typeof globalThis & { checkHearts: typeof checkHearts }).checkHearts(input),
      flights,
    )
    console.log('H1–H5 overlay pixels', layers)
  }
  await page.exposeFunction('saveArtFrame', (id: string, png: string) => {
    run.write(id + '.png', Buffer.from(png.split(',')[1], 'base64'))
  })
  const results: (Awaited<ReturnType<typeof renderSeries>>[number] & { id: string })[] = []
  const baseline: Pick<(typeof results)[number], 'id' | 'samples'>[] = []
  for (const [name, ticks] of Object.entries(cases)) {
    const phase = phases.find((n) => name === 'phase' + n)
    const replay: Replay =
      phase !== undefined
        ? phaseReplay(JSON.parse(readFileSync(files.r8, 'utf8')), phase)
        : name === 'm1bSplit'
          ? splitFlagshipReplay()
          : name === 'm1' || name === 'm1b'
            ? runBot(lockerBot(true), { seed: 1, levelId: name }).replay
            : name === 'm1Pressure'
              ? runBot(idleBot, {
                  seed: 1,
                  levelId: 'm1',
                  mode: { volley: 'lift', invincible: true },
                  tuning: { shotDamage: 0, lockTicks: 1e9 },
                }).replay
              : name === 'shooter' || name === 'idle'
                ? runBot(name === 'idle' ? idleBot : shooterBot(), { seed: 1, levelId: 'm0' }).replay
                : JSON.parse(readFileSync(files[name], 'utf8'))
    if (!runReplay(replay).ok) throw Error(name + ' replay mismatch')
    for (const depth of [true, false]) {
      const capture = (target: typeof page) =>
        target.evaluate(
          async (args) =>
            (window as Window & typeof globalThis & { renderSeries: typeof renderSeries }).renderSeries(args),
          {
            replay,
            ticks,
            depth,
            images: mode === 'all' ? ticks : (sample[name] ?? []),
            output: {
              name,
              strict,
              mode: target === page ? mode : 'none',
              lethal: phase === undefined ? undefined : solidTick + phase,
            },
          },
        )
      const rows = await capture(page)
      if (reference) {
        for (const { tick, samples } of await capture(reference))
          baseline.push({ id: name + '-' + tick + '-d' + Number(depth), samples })
      }
      for (const row of rows) {
        const id = name + '-' + row.tick + '-d' + Number(depth)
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
  run.write('report.json', JSON.stringify(results, null, 2))
  if (preview && !compare) {
    const wings = summarize(
      results.filter((row) => row.id.startsWith('m1-')),
      wingKinds,
    )
    console.table(wings.map(({ depth, kind, n, p10 }) => ({ depth, kind, n, p10 })))
    assert(
      wings.every((row) => row.n >= 5 && row.p10 >= 3),
      'M1 fighter contrast',
    )
    for (const depth of [0, 1]) {
      const at = (name: string, tick: number) =>
        results.find((r) => r.id === name + '-' + tick + '-d' + depth)!
      const near = at('r9', 3423).near.find((round) => round.id === 723)
      assert(near && near.ratio >= 3 && near.gap < 2, 'Round 9 flak under the nose')
      const overload = at('m1Pressure', 7671).units
      assert(overload.instances === 16 && at('m1Pressure', 8400).units.batches === 6, 'M1 pressure coverage')
      console.log('M1 pressure 7671', overload.triangles + overload.support)
      const peak = at('pressure', 294).units
      const first = at('i1', 600).units
      if (peak.instances !== 14 || !peak.triangles || !first.gunship || first.instances !== 12)
        throw Error('Missing peak instances')
      console.log(
        'depth',
        depth,
        'pressure 294',
        peak.triangles + peak.support,
        'i1 600',
        first.triangles + first.support + first.gunship,
      )
      for (const [name, tick, kind, count] of [
        ['r8', 180, 'drone', 5],
        ['r8', 1374, 'dart', 2],
        ['pressure', 396, 'drone', 10],
      ] as const)
        if (!at(name, tick).hits.some((h) => h.kind === kind && h.count >= count))
          throw Error('Missing hit fixture ' + name + ' ' + tick)
    }
  }
  if (compare) {
    if (results.length !== 790 || baseline.length !== 790)
      throw Error('Expected 395 B0 ticks, two depth modes')
    // Compare the same objects on the same ticks even if the fixture selection changes later.
    const keys = (rows: typeof baseline) => rows.map((row) => [row.id, ...row.samples.map((u) => u.id)])
    assert.deepEqual(keys(results), keys(baseline))
    const previous = summarize(baseline)
    const summary = summarize(results).map((r, i) => ({ ...r, legacy: previous[i].p10 }))
    run.write('legacy.json', JSON.stringify(baseline))
    run.write('contrast.json', JSON.stringify(summary, null, 2))
    console.table(summary.map(({ worst, ...m }) => ({ ...m, min: worst.ratio, frame: worst.frame })))
    if (summary.some((r) => r.p10 < r.legacy || r.p10 < (r.kind === 'turret' ? 2.5 : 3)))
      throw Error('B0 P10 regression')
  }
  console.log('Peak lane median:', Math.max(...results.map((row) => row.lane)).toFixed(4))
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
  if (!compare)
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
  if (strict && crowded.length) process.exitCode = 1
  const failures = results.filter((x) => x.errors.length)
  console.log(
    run.dir,
    results.length,
    'frames;',
    failures.length,
    'flagged',
    failures.slice(0, 4).map((r) => [r.id, r.errors]),
  )
  if (failures.length) process.exitCode = 1
  passed = !process.exitCode
} finally {
  await close(passed)
}
