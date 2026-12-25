import { readFileSync } from 'node:fs'
import { reviewLocks } from '../../tools/sim/fourlock'
import { expect, it } from 'vitest'
import { IDLE_INPUT, type SimEvent } from '../../src/contract'
import { Flight, FlightStats, verifyReplay } from '../../src/engine/session'
import { FrameMeter, IdleBaseline } from '../../src/engine/frames'

const r11 = verifyReplay(JSON.parse(readFileSync('tests/fixtures/replays/sf2-m0-3600-11.json', 'utf8')))

it('retains the peak after release or lock loss and counts distinct targets once per volley', () => {
  const stats = new FlightStats()
  const pos = { x: 0, y: 0, tick: 50 }
  const a = { ...pos, id: 1, kind: 'core', locks: 3 } as const
  const b = { ...pos, id: 2, kind: 'mine', locks: 1 } as const
  stats.observe([
    { ...pos, t: 'lockGained', total: 4, target: 2, targetLocks: 1 },
    { ...pos, t: 'volley', locks: 4, cause: 'full', hits: [a, b] },
    { ...pos, t: 'volley', locks: 3, cause: 'lift', hits: [a] },
    { ...pos, t: 'volley', locks: 2, cause: 'timeout', hits: [b, b] },
    { ...pos, t: 'volley', locks: 4, cause: 'auto', hits: [b, a] },
    { ...pos, t: 'lockLost', target: 2, count: 1 },
  ])
  expect(stats).toMatchObject({ peakLocks: 4, multiVolleys: 2 })
})

it('keeps full-flight results after forward and backward seeks without re-emitting past effects', () => {
  const { replay, inputs } = r11
  const flight = new Flight(replay.init, replay.meta, inputs)
  for (const tick of [3599, 200, 2233, 0]) {
    flight.seek(replay, tick)
    expect(flight.events).toHaveLength(0)
    if (tick < 300) expect(flight.stats).toMatchObject({ peakLocks: 0, multiVolleys: 0 })
    while (!flight.finished) flight.step(IDLE_INPUT)
    expect(flight.stats).toMatchObject({ peakLocks: 3, multiVolleys: 3 })
    expect(flight.export().final).toEqual(replay.final)
  }
})

it('locates the two real explosions rather than assuming a fixed release tick', () => {
  const flight = new Flight(r11.replay.init, {}, r11.inputs)
  const meter = new FrameMeter()
  while (!flight.finished) {
    const tick = flight.sim.snapshot.tick
    if (tick % 2 === 0) meter.record((tick * 1000) / 60, tick)
    flight.step(IDLE_INPUT)
    meter.observe(flight.events)
  }
  expect(meter.report().transitions).toEqual([
    { kind: 'gunship', tick: 765, intervalMs: 33.33 },
    { kind: 'gunship', tick: 2233, intervalMs: 33.33 },
  ])
  expect(meter.report().gunshipBursts).toMatchObject([
    { killTick: 765, tick: 773, sample: { count: 16 }, maxMs: 33.33 },
    { killTick: 2233, tick: 2241, sample: { count: 16 }, maxMs: 33.33 },
  ])
})

it('measures immediate shot kills, excludes interruptions, and reports peak displayed tick', () => {
  const meter = new FrameMeter()
  meter.record(0, 54)
  meter.record(50, 57)
  const kill: SimEvent = {
    t: 'kill',
    id: 1,
    kind: 'gunship',
    by: 'shot',
    tick: 60,
    x: 0,
    y: 0,
    score: 10,
    mult: 1,
  }
  meter.observe([kill])
  meter.interrupt()
  meter.record(900, 60)
  meter.record(916, 61)
  meter.record(1016, 80)
  expect(meter.report().transitions).toEqual([{ kind: 'gunship', tick: 60, intervalMs: null }])
  expect(meter.report().gunshipBursts).toMatchObject([
    { tick: 60, peakTick: 57, maxMs: 50, sample: { count: 2 } },
  ])
})

it('traces actual displayed frames through chain flashes, including skipped and repeated ticks', () => {
  const meter = new FrameMeter()
  meter.record(10, 98)
  meter.observe([
    { t: 'kill', kind: 'gunship', by: 'lock', id: 2, tick: 99, x: 0, y: 0, score: 900, mult: 3 },
  ])
  expect([98, 99, 113, 129, 130, 4699, 4700, 4872, 4900, 4901].filter(t => meter.traceFrame(t)))
    .toEqual([99, 113, 129, 4700, 4872, 4900])
  meter.submitted(100, 1, 10, 10.25, 11.5, 12)
  meter.record(19, 100)
  meter.submitted(100, 1, 19, 19, 20, 21)
  meter.record(27, 100)
  meter.submitted(102, 0, 27, 27, 28, 28)
  meter.interrupt()
  meter.record(900, 102)
  const report = meter.report()
  expect(report.transitions).toEqual([{ kind: 'gunship', tick: 99, intervalMs: 9 }])
  expect(report.details).toEqual([
    { tick: 100, tier: 1, updateMs: 0.25, drawMs: 1.25, hudMs: 0.5, intervalMs: 9 },
    { tick: 100, tier: 1, updateMs: 0, drawMs: 1, hudMs: 1, intervalMs: 8 },
    { tick: 102, tier: 0, updateMs: 0, drawMs: 1, hudMs: 0, intervalMs: null },
  ])
})

it('discards idle warmup and restarts the control sample after switching apps', () => {
  const baseline = new IdleBaseline()
  baseline.sample(0)
  baseline.sample(500)
  baseline.interrupt()
  baseline.sample(5000)
  baseline.sample(5290)
  for (let now = 5300; now < 7300; now += 20) baseline.sample(now)
  expect(baseline.result).toBeNull()
  baseline.sample(7300)
  expect(baseline.result).toMatchObject({ count: 100, fps: 50, p95Ms: 20 })
})

function flyRound11(until: number, hold: (tick: number) => boolean) {
  const flight = new Flight(r11.replay.init)
  const events: SimEvent[] = []
  for (let tick = 1; tick <= until; tick++) {
    const input = r11.inputs[tick - 1]
    flight.step(hold(tick) ? { ...input, fire: null, pointerDown: true } : input)
    events.push(...flight.events)
  }
  return { flight, events }
}

it('counts a full automatic volley after skipping both releases', () => {
  const { flight, events } = flyRound11(3600, (t) => t === 2233 || t === 2325)
  expect(events).toContainEqual(expect.objectContaining({ t: 'volley', tick: 2328, cause: 'full', locks: 4 }))
  expect(flight.stats).toMatchObject({ peakLocks: 4, multiVolleys: 3 })
  expect(reviewLocks(flight.export()).second).toMatchObject({ status: '已四锁', actual: { cause: 'full' } })
  expect(flight.sim.snapshot.result).toMatchObject({ score: 8370, cancels: 7 })
})

it('retains a peak of four even when three targets scroll away before the first volley', () => {
  const flight = new Flight({ seed: 1, levelId: 'm0', mode: { volley: 'lift', invincible: true } })
  const events: SimEvent[] = []
  while (!flight.finished) {
    flight.step({ ...IDLE_INPUT, pointerDown: true, dragDy: flight.sim.snapshot.tick ? 0 : 1 << 14 })
    events.push(...flight.events)
  }
  expect(events).toContainEqual(expect.objectContaining({ t: 'lockGained', tick: 610, total: 4 }))
  expect(events.filter((e) => e.t === 'lockLost' && e.tick < 760)).toMatchObject([
    { tick: 652, count: 1 },
    { tick: 688, count: 1 },
    { tick: 725, count: 1 },
  ])
  const volleys = events.filter((e) => e.t === 'volley')
  expect(volleys[0]).toMatchObject({ tick: 760, cause: 'timeout', locks: 1 })
  expect(Math.max(...volleys.map((v) => v.locks))).toBe(1)
  expect(flight.stats).toMatchObject({ peakLocks: 4, multiVolleys: 0 })
})

it('keeps unspent locks in the final snapshot without inventing a release or loss', () => {
  const { flight, events } = flyRound11(3600, (t) => t >= 3463)
  expect(flight.sim.snapshot.entities.find((e) => e.id === 705)).toMatchObject({ kind: 'turret', locks: 2 })
  expect(events.some((e) => e.tick >= 3463 && (e.t === 'lockLost' || e.t === 'volley'))).toBe(false)
  expect(flight.stats).toMatchObject({ peakLocks: 3, multiVolleys: 3 })
  expect(flight.sim.snapshot.result?.score).toBe(7640)
})

it.each([
  [2207, 3, 2],
  [2233, 3, 2],
  [2280, 4, 2],
  [3599, 3, 3],
])(
  'restores counters but no final result from a paused export at tick %i',
  (tick, peakLocks, multiVolleys) => {
    const { flight } = flyRound11(tick, (t) => tick === 2280 && t >= 2233)
    expect(flight.stats).toMatchObject({ peakLocks, multiVolleys })
    const { replay, inputs } = verifyReplay(flight.export())
    expect(replay.final.stats).toBeNull()
    expect(reviewLocks(replay).second.status).toBe('回放未结束')
    const viewer = new Flight(replay.init, replay.meta, inputs)
    viewer.seek(replay, tick)
    expect(viewer.finished).toBe(true)
    expect(viewer.sim.snapshot.result).toBeNull()
    expect(viewer.stats).toMatchObject({ peakLocks, multiVolleys })
  },
)

it('disqualifies both replay playback and debug takeover from personal records', () => {
  const flight = new Flight(r11.replay.init)
  expect(flight.eligibleForRecord).toBe(true)
  const playback = new Flight(r11.replay.init, {}, r11.inputs)
  expect(playback.eligibleForRecord).toBe(false)
  for (const session of [flight, playback]) {
    session.seek(r11.replay, 3597, true)
    while (!session.finished) session.step(IDLE_INPUT)
    expect(session.watching).toBe(false)
    expect(session.eligibleForRecord).toBe(false)
  }
})

it('measures late M1 waves separately from the 50–60 s M0 finale', () => {
  const meter = new FrameMeter()
  for (const [i, second] of [0, 50, 126, 127, 139, 140, 169, 174, 175].entries())
    meter.record(20 * i, 60 * second)
  expect(meter.report()).toMatchObject({
    finale: { count: 1 },
    m1Crossfire: { count: 2, fps: 50 },
    m1Withdrawal: { count: 2, fps: 50 },
  })
})

it('measures the animation interval after each model or quality change without counting pause time', () => {
  const meter = new FrameMeter()
  meter.record(100, 151)
  meter.transition('swift', 151)
  meter.transition('units', 151)
  meter.record(108.33, 151)
  meter.transition('quality', 152)
  meter.interrupt()
  meter.record(10108, 152)
  meter.record(10125, 153)
  expect(meter.report().transitions).toEqual([
    { kind: 'swift', tick: 151, intervalMs: 8.33 },
    { kind: 'units', tick: 151, intervalMs: 8.33 },
    { kind: 'quality', tick: 152, intervalMs: null },
  ])
})
