import { Entity } from '../../src/sim/world'
import { readFileSync, readdirSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import type { Replay, SimEvent } from '../../src/contract'
import { createOverlay } from '../../src/render/overlay'
import { chargeHistory } from '../../src/render/weapon'
import { previewSettings } from '../../src/engine/vfx'
import { createSim, decodeInputs, jumpTo } from '../../src/sim'
import { BOTS } from '../../tools/sim/bots'
import { runBot } from '../../tools/sim/common'

afterEach(() => vi.unstubAllGlobals())
// Run the production draw path on every tick. The screenshot suite covers actual pixels.
function headless() {
  const noop = () => {}
  const context = new Proxy(
    {
      createRadialGradient: () => ({ addColorStop: noop }),
      measureText: (label: string) => ({ width: label.length * 9 }),
    },
    { get: (target, key) => Reflect.get(target, key) ?? noop },
  )
  const canvas = {
    clientWidth: 480,
    clientHeight: 720,
    getContext: () => context,
  } as unknown as HTMLCanvasElement
  vi.stubGlobal('document', { createElement: () => canvas })
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
    },
  )
  vi.stubGlobal('devicePixelRatio', 1)
  return canvas
}
const load = (file: string): Replay => JSON.parse(readFileSync(file, 'utf8'))
const seventh = 'tests/fixtures/replays/sf2-m0-3600-7.json'
const cases = ['tests/fixtures/replays', 'public/replays'].flatMap((dir) =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.json'))
    .map((name) => dir + '/' + name),
)
const fixtures = [
  ...cases.map((name) => ({ name, replay: () => load(name) })),
  ...Object.entries(BOTS).map(([name, bot]) => ({
    name,
    replay: () => runBot(bot(), { seed: 1, levelId: 'm0' }).replay,
  })),
]
it.each(fixtures)('V1/V8 checks every tick of $name', ({ name, replay }) => {
  const r = replay()
  const marks = new Set<string>()
  // Mac 01 t3547 still has the fading beam from t3530 on the same turret.
  const overlay = createOverlay(headless(), (signal, id, volleyTick) =>
    marks.add(signal + id + (volleyTick === undefined ? '' : '@' + volleyTick)),
  )
  const sim = createSim(r.init)
  const events: SimEvent[] = []
  const pending = new Map<number, { start: number; core: boolean }>()
  for (const input of decodeInputs(r.inputs)) {
    sim.step(input)
    const s = sim.snapshot
    events.length = 0
    sim.drainEvents(events)
    marks.clear()
    overlay.advance(s, events)
    overlay.draw(s, sim.tuning, 1, false, true)
    function check(valid: boolean, message: string) {
      if (!valid) throw Error(name + ' tick ' + s.tick + ' ' + message)
    }
    for (const e of s.entities) {
      if (e.kind === 'flak' || e.kind === 'bullet') {
        check(marks.delete('solid' + e.id) === e.harmful, 'solid ' + e.id)
        check(marks.delete('warning' + e.id) === !e.harmful, 'warning ' + e.id)
      }
      if (e.kind === 'gunship') {
        check(marks.has('charging' + e.id) === (e.fireIn >= 1 && e.fireIn <= 30), 'charge ' + e.id)
        check(marks.has('ceased' + e.id) === (e.harmful && e.fireIn === -1), 'cease ' + e.id)
        check(marks.has('sliding' + e.id) === (e.x !== e.px && e.y === e.py), 'slide ' + e.id)
      }
    }
    for (const mark of marks) check(!mark.startsWith('solid') && !mark.startsWith('warning'), 'stale ' + mark)
    for (const e of events) {
      if (e.t === 'coreBreak') pending.set(e.core, { start: s.tick, core: true })
      if (e.t === 'kill' && e.by === 'lock' && e.kind !== 'gunship')
        pending.set(e.id, { start: s.tick, core: false })
      if (e.t === 'cancel')
        for (let i = 0; i < e.shards; i++) check(marks.has('crystal' + i), 'missing shard ' + i)
    }
    for (const [id, p] of pending) {
      const arrived = s.tick === p.start + 2
      const beam = id + '@' + p.start
      check(marks.has('held' + beam) === !arrived, 'held ' + beam)
      check(marks.has('arrived' + beam) === arrived, 'arrival ' + beam)
      check(marks.has((p.core ? 'fracture' : 'burst') + id) === arrived, 'break ' + id)
      if (arrived) pending.delete(id)
    }
    if (name === seventh && s.tick === 2844)
      check(marks.has('dim597') && marks.has('ready597'), 'coincident turret')
    if (name === 'public/replays/pressure.json' && s.tick >= 2900 && s.tick <= 2945)
      check(![...marks].some((v) => v.startsWith('charging')), 'phantom charge')
  }
  expect(sim.snapshot.tick).toBe(r.ticks)
})
it.each([
  [seventh, 748, 2],
  ['tests/fixtures/replays/round-07/simulated-lift-749.json', 749, 1],
  ['tests/fixtures/replays/round-07/simulated-lift-750.json', 750, 144],
  ['tests/fixtures/replays/round-07/simulated-hold.json', 2344, 32],
] as const)('recognizes interruption at %s tick %i', (file, tick, n) => {
  const r = load(file)
  const { sim } = jumpTo(r, tick - 1)
  const gun = sim.snapshot.entities.find((e) => e.kind === 'gunship')!
  const id = gun.id
  expect(gun.fireIn).toBe(n)
  const history = chargeHistory(),
    withFire = chargeHistory()
  history.advance(sim.snapshot, [])
  withFire.advance(sim.snapshot, [])
  sim.step(decodeInputs(r.inputs)[tick - 1])
  const events: SimEvent[] = []
  sim.drainEvents(events)
  expect(events.some((e) => e.t === 'coreBreak' && e.ship === id)).toBe(true)
  history.advance(sim.snapshot, events)
  expect(history.cuts.size).toBe(n <= 30 ? 1 : 0)
  if (n <= 30) expect(history.cuts.get(id)?.remaining).toBe(n)
  withFire.advance(sim.snapshot, [
    ...events,
    { t: 'enemyFire', id, pattern: 'fan', count: 4, x: 0, y: 0, tick },
  ])
  expect(withFire.cuts.size).toBe(0)
  history.reset()
  history.advance(sim.snapshot, events)
  expect(history.cuts.size).toBe(0)
})
it('defaults to both round-eight hints and keeps gain-only and no-hint comparisons', () => {
  const { sim } = jumpTo(load(seventh), 2250)
  for (const option of ['', '?perf=1', '?lockHints=gain', '?lockHints=both', '?lockHints=off']) {
    const marks = new Set<string>()
    const overlay = createOverlay(headless(), (sig, id) => marks.add(sig + id), previewSettings(option))
    overlay.advance(sim.snapshot, [])
    overlay.draw(sim.snapshot, sim.tuning, 1, false, true)
    expect(marks.has('gain300')).toBe(option !== '?lockHints=off')
    expect(marks.has('clearCount5')).toBe(['', '?perf=1', '?lockHints=both'].includes(option))
  }
})

it('holds a single two-line panel across the fan, updates departing rounds, clears on T and guides once', () => {
  const r = load('tests/fixtures/replays/round-08/simulated-hold.json')
  const inputs = decodeInputs(r.inputs)
  const { sim } = jumpTo(r, 2217)
  const overlay = createOverlay(headless()),
    blind = createOverlay(headless(), undefined, previewSettings('?guide=0'))
  let anchor: typeof overlay.hintBox
  for (let tick = 2218; tick <= 2330; tick++) {
    sim.step(inputs[tick - 1])
    const s = sim.snapshot
    overlay.advance(s, [])
    blind.advance(s, [])
    expect(blind.teaching).toBe(false)
    expect(blind.hintBox).toEqual(overlay.hintBox)
    if (tick === 2218) expect(overlay.teaching).toBe(true)
    if (tick === 2230) anchor = overlay.hintBox
    if (tick === 2231) expect(overlay.hintBox).toEqual({ ...anchor, count: 5 })
    if (tick === 2325) expect(overlay.hintBox?.count).toBeLessThan(5)
    if (tick < 2326) expect(overlay.hintBox?.height).toBe(40)
    else expect(overlay.hintBox).toBeUndefined()
  }
  const later = jumpTo(r, 2230).sim.snapshot
  overlay.advance({ ...later, tick: 3200 }, [])
  expect(overlay.teaching).toBe(false)
  overlay.reset()
  overlay.advance(later, [])
  expect(overlay.teaching).toBe(true)
})

it('omits live lock marks on the result screen without changing the held locks', () => {
  const replay = load('tests/fixtures/replays/sf2-m0-3600-11.json')
  const { sim } = jumpTo(replay, 3462)
  for (const input of decodeInputs(replay.inputs).slice(3462)) {
    sim.step({ ...input, pointerDown: true, fire: null })
  }
  const marks: string[] = []
  const overlay = createOverlay(headless(), (signal) => marks.push(signal))
  const s = sim.snapshot
  overlay.draw(s, sim.tuning, 1, false, true)
  expect(marks).toContain('mult')
  expect(marks).toContain('ready')
  for (const tail of [0, 12]) {
    marks.length = 0
    overlay.draw(s, sim.tuning, 1, false, true, tail)
    expect(marks).not.toContain('mult')
    expect(marks).not.toContain('ready')
    expect(s.player.lockTotal).toBe(2)
  }
})

it('keeps the cancel, arrival and danger ticks exact at fractional display samples', () => {
  const replay = load(seventh)
  const inputs = decodeInputs(replay.inputs)
  const marks = new Set<string>()
  const overlay = createOverlay(headless(), (signal, id) => marks.add(signal + id))
  const events: SimEvent[] = []
  for (const [start, end] of [
    [748, 751],
    [2251, 2254],
    [2842, 2845],
  ]) {
    const { sim } = jumpTo(replay, start - 1)
    sim.drainEvents(events)
    overlay.reset()
    let core = -1
    for (let tick = start; tick <= end; tick++) {
      sim.step(inputs[tick - 1])
      events.length = 0
      sim.drainEvents(events)
      for (const e of events) if (e.t === 'coreBreak') core = e.core
      overlay.advance(sim.snapshot, events)
      for (const alpha of [0, 0.5, 0.99]) {
        marks.clear()
        overlay.draw(sim.snapshot, sim.tuning, alpha, false, true)
        if (tick === 748 || tick === 2251) expect(core).toBeGreaterThan(0)
        if (tick === 2251) expect(marks.has('crystal0')).toBe(true)
        if (core >= 0 && tick <= start + 2) {
          expect(marks.has('held' + core)).toBe(tick < start + 2)
          expect(marks.has('arrived' + core)).toBe(tick === start + 2)
          expect(marks.has('fracture' + core)).toBe(tick === start + 2)
        }
        for (const e of sim.snapshot.entities) {
          if (e.kind !== 'flak') continue
          expect(marks.has('solid' + e.id)).toBe(e.harmful)
          expect(marks.has('warning' + e.id)).toBe(!e.harmful)
        }
      }
    }
  }
})

it('keeps the observed legacy ring duration across new locks unless the deadline changes', () => {
  const canvas = headless()
  const ctx = canvas.getContext('2d')!
  let fraction = -1
  const sim = createSim({ levelId: 'm0', seed: 1 })
  const s = sim.snapshot
  const overlay = createOverlay(canvas, undefined, previewSettings('?vfx=0'))
  ctx.arc = (_x, _y, radius, start, end) => {
    if (radius === s.player.reticle.r - 5) fraction = (end - start) / (2 * Math.PI)
  }
  function sample(tick: number, remaining: number, locks: number) {
    const snapshot = { ...s, tick, player: { ...s.player, autoFireIn: remaining, lockTotal: locks } }
    overlay.advance(snapshot, [])
    fraction = -1
    overlay.draw(snapshot, sim.tuning, 1, false, true)
    return fraction
  }
  sample(100, -1, 0)
  expect(sample(101, 150, 1)).toBeCloseTo(1)
  expect(sample(176, 75, 1)).toBeCloseTo(0.5)
  expect(sample(177, 48, 4)).toBeCloseTo(1)
  expect(sample(201, 24, 4)).toBeCloseTo(0.5)
  sample(225, -1, 0)
  expect(sample(226, 36, 1)).toBeCloseTo(1)
  expect(sample(244, 18, 2)).toBeCloseTo(0.5)
  overlay.reset()
  expect(sample(300, 75, 1)).toBeCloseTo(0.5)
})

it('yields M1B combo guidance to an incoming round without hiding the shot, locks or available clear', () => {
  const sim = createSim({ levelId: 'm1b', seed: 1 })
  const p = { ...sim.snapshot.player, lockTotal: 2 }
  const core = new Entity(1, 'core', 'below', 220, 320)
  const mine = new Entity(2, 'mine', 'below', 55, 180)
  const bullet = new Entity(3, 'flak', 'plane', p.x, p.y - 68)
  core.targetable = mine.targetable = true
  core.locks = 2
  bullet.owner = core.parent = 4
  bullet.py -= 2.6
  const s = { ...sim.snapshot, tick: 6262, player: p, entities: [core, mine, bullet] }
  const marks = new Set<string>()
  const hud = createOverlay(headless(), (sig, id) => marks.add(sig + id))
  function draw() {
    marks.clear()
    hud.advance(s, [])
    hud.draw(s, sim.tuning, 1, false, true)
    s.tick++
  }
  draw()
  expect(marks.has('warning3') && marks.has('gain450')).toBe(true)
  bullet.harmful = true
  draw()
  expect(hud.danger).toBe(true)
  expect(hud.teaching).toBe(false)
  expect(marks.has('mult2') && marks.has('solid3')).toBe(true)
  expect([...marks].filter((m) => /^(gain|candidate|pointer)/.test(m))).toEqual([])
  bullet.py = bullet.y + 2.6
  draw()
  expect(marks.has('gain450')).toBe(true)
  bullet.py = bullet.y - 2.6
  bullet.x = bullet.px = p.x + 40
  draw()
  expect(marks.has('gain450')).toBe(true)
  bullet.x = bullet.px = p.x
  core.locks = p.lockTotal = 3
  draw()
  expect(hud.danger).toBe(false)
  expect(marks.has('clearCount1') && marks.has('solid3')).toBe(true)
  core.locks = p.lockTotal = 2
  s.levelId = 'm1'
  draw()
  expect(hud.danger).toBe(false)
})

it('keeps an active warning across lifts until the round passes, without warning every unlocked pilot', () => {
  const sim = createSim({ levelId: 'm1b', seed: 1 })
  const p = { ...sim.snapshot.player }
  const core = new Entity(1, 'core', 'below', 200, 300)
  core.targetable = true
  const bullet = new Entity(2, 'bullet', 'plane', p.x, p.y - 68)
  bullet.harmful = true
  bullet.py -= 2.6
  const s = { ...sim.snapshot, player: p, entities: [core, bullet], tick: 6261 }
  const hud = createOverlay(headless())
  hud.advance(s, [])
  expect(hud.danger).toBe(false)
  for (let tick = 6262; tick <= 6288; tick++) {
    s.tick = tick
    p.lockTotal = core.locks = tick < 6275 || tick === 6284 ? 1 : 0
    bullet.py = bullet.y
    bullet.y += 2.4
    hud.advance(s, [])
    expect(hud.danger).toBe(true)
    expect(hud.teaching).toBe(false)
  }
  s.tick++
  bullet.py = bullet.y
  bullet.y = p.y + 1
  hud.advance(s, [])
  expect(hud.danger).toBe(false)
  core.locks = p.lockTotal = 1
  bullet.y = p.y - 40
  bullet.py = bullet.y - 2.6
  hud.advance(s, [])
  expect(hud.danger).toBe(true)
  hud.reset()
  expect(hud.danger).toBe(false)
})

it('uses the matching flakSolid event on the scroll-to-flight tick, then resumes velocity tracking', () => {
  const sim = createSim({ levelId: 'm1b', seed: 1 })
  const p = { ...sim.snapshot.player, lockTotal: 1 }
  const flak = new Entity(12, 'flak', 'plane', p.x - 70, p.y)
  flak.harmful = true
  flak.py -= 1.5
  const s = { ...sim.snapshot, player: p, entities: [flak], tick: 101 }
  const hud = createOverlay(headless())
  const solid = { t: 'flakSolid', id: 12, x: flak.x, y: flak.y, tick: s.tick } as const
  hud.advance(s, [
    { ...solid, id: 13 },
    { ...solid, tick: 100 },
  ])
  expect(hud.danger).toBe(false)
  hud.advance(s, [solid])
  expect(hud.danger).toBe(true)
  s.tick++
  flak.py = flak.y
  flak.x += 2.66
  hud.advance(s, [])
  expect(hud.danger).toBe(true)
  s.tick++
  flak.px = flak.x
  flak.x -= 2.66
  hud.advance(s, [])
  expect(hud.danger).toBe(false)
})
