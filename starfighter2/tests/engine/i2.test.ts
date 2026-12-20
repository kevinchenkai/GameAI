import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { CONTRACT_VERSION, IDLE_INPUT } from '../../src/contract'
import { FrameMeter } from '../../src/engine/frames'
import { Flight, verifyReplay } from '../../src/engine/session'
import { entityDepth } from '../../src/render/range'

function sample(name: string) {
  const file = new URL('../../public/replays/' + name + '.json', import.meta.url)
  const checked = verifyReplay(JSON.parse(readFileSync(file, 'utf8')))
  expect(checked.warnings).toEqual([])
  return checked
}

it('seeks directly into the crowded encounter and keeps playing the original recording', () => {
  const { replay, inputs } = sample('pressure')
  const flight = new Flight(replay.init, replay.meta, inputs)
  flight.seek(replay, 2814)
  expect(flight.watching).toBe(true)
  expect(flight.events).toHaveLength(0)
  const { entities } = flight.sim.snapshot
  const ship = entities.find((e) => e.kind === 'gunship')!
  expect(entities.find((e) => e.kind === 'core')).toMatchObject({
    parent: ship.id,
    x: ship.x - 80,
    y: ship.y + 40,
  })
  const rising = entities.filter((e) => e.kind === 'flak' && !e.harmful)
  expect(rising).toHaveLength(2)
  const first = rising.find((e) => e.trans > 0.8)!
  const id = first.id
  expect(entityDepth(first, true)).toBeGreaterThan(1000)
  expect(entityDepth(first, false)).toBe(1000)
  for (let i = 0; i < 5; i++) flight.step(IDLE_INPUT)
  expect(flight.events.filter((e) => e.t === 'flakSolid')).toMatchObject([{ id, tick: 2819 }])
  const live = flight.sim.snapshot.entities.find((e) => e.id === id)!
  expect(live.harmful).toBe(true)
  expect(entityDepth(live, true)).toBe(1000)
  while (!flight.finished) flight.step(IDLE_INPUT)
  // The browser re-records the verified inputs under the current display contract.
  expect(flight.export()).toEqual({ ...replay, contract: CONTRACT_VERSION })
})

it('checks the full sample statistics even when all recorded hashes are unchanged', () => {
  const { replay } = sample('locker')
  expect(replay.final.stats).toMatchObject({ coresBroken: 2, hitsTaken: 0 })
  replay.final.stats!.shards++
  expect(() => verifyReplay(replay)).toThrow()
})

it('measures real frame intervals across overlapping windows and excludes pauses', () => {
  const meter = new FrameMeter()
  meter.record(0, 2500)
  meter.record(10, 2520)
  meter.record(50, 2814)
  meter.interrupt()
  meter.record(5050, 2820)
  meter.record(5070, 3000)
  meter.record(5080, 3120)
  const report = meter.report()
  expect(report.all).toEqual({ count: 4, fps: 50, p95Ms: 40, slowFrames: 1 })
  expect(report.pressure).toEqual({ count: 3, fps: 42.9, p95Ms: 40, slowFrames: 1 })
  expect(report.crossing).toEqual({ count: 1, fps: 25, p95Ms: 40, slowFrames: 1 })
  expect(report.finale).toEqual({ count: 2, fps: 66.7, p95Ms: 20, slowFrames: 0 })
})

it('plays the Chrome touch export through both lift volleys and all sixty hashes', () => {
  const { replay, inputs } = sample('i2')
  const flight = new Flight(replay.init, replay.meta, inputs)
  expect(replay.hashes).toHaveLength(60)
  expect(replay.final.stats).toMatchObject({
    result: 'won',
    coresBroken: 2,
    volleys: { lift: 2 },
    cancels: 9,
  })
  while (!flight.finished) flight.step(IDLE_INPUT)
  // The browser re-records the verified inputs under the current display contract.
  expect(flight.export()).toEqual({ ...replay, contract: CONTRACT_VERSION })
})

it('records first appearances, quality and long frames without counting paused time', () => {
  const meter = new FrameMeter()
  meter.record(1, 1199, 1)
  meter.record(19, 1200, 1)
  meter.interrupt()
  meter.record(4000, 1319, 2)
  meter.record(4050, 1320, 0)
  expect(meter.report()).toMatchObject({
    startTick: 1199,
    firstTurret: { count: 1, p95Ms: 18 },
    firstDart: { count: 1, slowFrames: 1 },
    tiers: { low: 1, medium: 1, high: 0 },
    longest: { tick: 1320, ms: 50 },
    all: { count: 2 },
  })
})
