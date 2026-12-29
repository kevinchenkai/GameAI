import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { IDLE_INPUT, type SimEvent } from '../../src/contract'
import { Flight, verifyReplay } from '../../src/engine/session'
import { entityDepth } from '../../src/render/range'

const stub = { seed: 1, levelId: 'stub-gunship-01' } as const

it('reproduces the Chrome touch recording in Node, including its final statistics', () => {
  const json = readFileSync(new URL('../../public/replays/i1.json', import.meta.url), 'utf8')
  const { replay, inputs } = verifyReplay(JSON.parse(json))
  expect(replay.hashes).toHaveLength(24)
  const flight = new Flight(replay.init, replay.meta, inputs)
  const result = finish(flight)
  expect(result.final).toEqual(replay.final)
  expect(result.final.stats).toMatchObject({ score: 1940, coresBroken: 1, cancels: 4, volleys: { lift: 1 } })
})

function finish(flight: Flight) {
  while (!flight.finished) flight.step(IDLE_INPUT)
  return flight.export()
}

it('keeps the original H5 metadata through playback and seeking without changing hashes', () => {
  const old = finish(new Flight(stub))
  const meta = { h5Version: '1.2.3', build: 'index-original.js' }
  const tagged = finish(new Flight(stub, meta))
  expect(tagged).toEqual({ ...old, meta })
  for (const file of [old, tagged]) {
    const { replay, inputs } = verifyReplay(file)
    const viewer = new Flight(replay.init, replay.meta, inputs)
    viewer.seek(file, 213)
    expect(finish(viewer)).toEqual(file)
  }
})

it('keeps the fixed demo isolated from player input, including on catch-up frames', () => {
  const flight = new Flight(stub)
  const events: SimEvent[] = []
  for (let i = 0; i < 545; ++i) {
    flight.step({ ...IDLE_INPUT, fire: 'mouse', dragDx: 100 })
    events.push(...flight.events)
  }
  expect(flight.sim.snapshot.player.x).toBe(240)
  expect(events.filter((e) => e.t === 'volley')).toMatchObject([{ tick: 360, locks: 4, cause: 'lift' }])
  expect(events.filter((e) => e.t === 'end')).toHaveLength(1)
  expect(flight.export().hashes).toHaveLength(9)
})

it('can take over a recording without re-emitting old events or losing its prefix', () => {
  const flight = new Flight(stub)
  const saved = finish(flight)
  const verified = verifyReplay(JSON.parse(JSON.stringify(saved)))
  const replay = new Flight(saved.init, saved.meta, verified.inputs)
  expect(finish(replay)).toEqual(saved)
  flight.seek(saved, 361, true)
  expect(flight.events).toHaveLength(0)
  flight.step(IDLE_INPUT)
  expect(flight.events.every((e) => e.tick === 362)).toBe(true)
  expect(finish(flight)).toEqual(saved)
})

it('rejects truncated, oversized or inconsistent replay files', () => {
  const saved = finish(new Flight(stub))
  expect(() => verifyReplay({ ...saved, hashes: [] })).toThrow()
  expect(() => verifyReplay({ ...saved, init: { ...saved.init, levelId: 'constructor' } })).toThrow(
    '未知关卡',
  )
  expect(() => verifyReplay({ ...saved, init: { ...saved.init, tuning: { toString: 1 } } })).toThrow(
    'init.tuning',
  )
  const malformed = { ...saved.final, stats: { ...saved.final.stats, volleys: null } }
  expect(() => verifyReplay({ ...saved, final: malformed })).toThrow('结算字段不一致')
  expect(() => verifyReplay({ ...saved, inputs: 'v1:aaaaaaa.0.0.5' })).toThrow()
  expect(() => verifyReplay({ ...saved, final: { ...saved.final, stats: null } })).toThrow()
})

it('supports a partial recording, then switches from playback to live input', () => {
  const flight = new Flight({ levelId: 'gunship-01', seed: 1 })
  for (let i = 0; i < 300; ++i) flight.step(IDLE_INPUT)
  const saved = flight.export()
  const replay = new Flight(saved.init, {}, verifyReplay(saved).inputs)
  expect(finish(replay).final).toEqual(saved.final)
  replay.seek(saved, 100, true)
  replay.step({ ...IDLE_INPUT, dragDx: 16 })
  expect(replay.sim.snapshot.player.x).toBe(241.25)
  expect(replay.watching).toBe(false)
})

it('interpolates entry into the correct band and rising rounds toward the plane', () => {
  expect(entityDepth({ band: 'below', transKind: 1, trans: 0.5 }, true)).toBe(1425)
  expect(entityDepth({ band: 'plane', transKind: 2, trans: 0.5 }, true)).toBe(1125)
  expect(entityDepth({ band: 'below', transKind: 1, trans: 0.5 }, false)).toBe(1000)
})

it('checks all four turret timing variants using ordinary replay inputs', async () => {
  const { phases, phaseReplay, solidTick } = await import('../../tools/art/phaseReplay')
  const source = JSON.parse(readFileSync('tests/fixtures/replays/sf2-m0-3600-8.json', 'utf8'))
  for (const phase of phases) {
    const variant = phaseReplay(source, phase)
    expect(variant.ticks).toBe(solidTick + phase + 6)
    expect(verifyReplay(variant).inputs).toHaveLength(variant.ticks)
  }
})
