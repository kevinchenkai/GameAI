import { readFileSync } from 'node:fs'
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
  expect(meter.report().gunshipBursts).toMatchObject([
    { tick: 60, peakTick: 57, maxMs: 50, sample: { count: 2 } },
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
