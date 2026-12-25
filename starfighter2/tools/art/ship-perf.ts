import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { Replay, SimEvent } from '../../src/contract'
import { runReplay } from '../../src/sim'
import { lockerBot, shooterBot } from '../sim/bots'
import { runBot } from '../sim/common'
import { startSession } from './session'
import type { shipSamples } from './ship-samples'

const args = process.argv.slice(2)
const file = args.find((a) => !a.startsWith('--'))
const medium = args.includes('--medium')
const legacy = args.includes('--legacy')
const replay: Replay = file
  ? JSON.parse(readFileSync(file, 'utf8'))
  : runBot(args.includes('--shooter') ? shooterBot() : lockerBot(true), { levelId: 'm1b', seed: 1 }).replay
const kills: number[] = [],
  events: SimEvent[] = []
const check = runReplay(replay, {
  onStep(sim) {
    events.length = 0
    sim.drainEvents(events)
    for (const e of events) if (e.t === 'kill' && e.kind === 'gunship') kills.push(e.tick)
  },
})
assert(check.ok, check.errors.join(', '))
assert(kills.length, 'Replay must include a destroyed gunship')

type Rows = Awaited<ReturnType<typeof shipSamples>>
const { run, browser, base, close } = await startSession('ship-perf', 'none')
let passed = false
try {
  const page = await browser.newPage({
    viewport: medium ? { width: 402, height: 714 } : { width: 375, height: 650 },
    deviceScaleFactor: medium ? 3 : 3.25,
    isMobile: true,
    hasTouch: true,
  })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const quality = medium ? 'medium' : 'high'
  await page.goto(base + 'tools/art/check.html?quality=' + quality + (legacy ? '&gunship=legacy' : ''))
  await page.waitForFunction(() => 'shipProfile' in window)
  const rows = await page.evaluate(
    ({ replay, kills }) =>
      (
        window as Window & typeof globalThis & { shipProfile: (r: Replay, t: number[]) => Promise<Rows> }
      ).shipProfile(replay, kills),
    { replay, kills },
  )
  const status = await page.locator('#scene').evaluate((el) => ({ ...el.dataset }))
  assert.equal(status.gunship, legacy ? 'legacy' : 'gunship-v2')
  assert.equal(status.debris, 'blender')
  assert.deepEqual(errors, [])
  run.write('metrics.json', JSON.stringify({ status, quality, kills, rows }))
  console.log('Chrome', browser.version(), status, 'kills', kills)
  console.table(
    [-1, 0, 1, 2, 8, 12, 14, 15, 22, 30].map((age) => {
      const sample = rows.filter((r) => r.age === age)
      const pct = (key: 'draw' | 'total' | 'uploadBytes', q: number) =>
        Number(
          sample
            .map((r) => r[key])
            .sort((a, b) => a - b)
            [Math.ceil(q * sample.length) - 1].toFixed(2),
        )
      return {
        age,
        n: sample.length,
        links: sample.reduce((n, r) => n + r.links, 0),
        bytesP50: pct('uploadBytes', 0.5),
        drawP50: pct('draw', 0.5),
        drawP95: pct('draw', 0.95),
        totalP50: pct('total', 0.5),
      }
    }),
  )
  // The 400-slot particle matrix alone takes 25,600 bytes if uploaded in full.
  // Leave room for all live instances and background updates in the M1 clips.
  const chain = rows.filter((r) => r.age !== null && r.age >= 12 && r.age <= 15)
  if (chain.length) {
    const median = chain.map((r) => r.uploadBytes).sort((a, b) => a - b)[Math.floor(chain.length / 2)]
    assert(median > 0 && median < 25_600, 'Check partial instance uploads during the blast')
  }
  const wings = rows.filter((r) => r.tick === 7200 && r.weaponLevel === 4)
  if (wings.length) {
    assert.deepEqual(wings.map((r) => r.pass), [0, 1, 2], 'Missing cold or repeat wing-gun samples')
    assert(wings.every((r) => !r.links), 'Shader linked on first wing-gun display')
    console.table(wings.map(({ pass, tick, links, draw }) => ({ pass, tick, links, draw })))
  }
  const deaths = rows.filter((r) => r.age === 0)
  assert.equal(deaths.length, kills.length * 3)
  assert.deepEqual(
    rows.filter((r) => r.links && r.age !== null && r.age >= 0).map((r) => r.tick),
    [],
    'Shader linked during ship breakup',
  )
  passed = true
} finally {
  await close(passed)
}
