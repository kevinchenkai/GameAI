import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import type { Replay, SimEvent } from '../../src/contract'
import { FrameMeter } from '../../src/engine/frames'
import { cannonFX } from '../../src/render/ordnance'
import { createSim, decodeInputs, runReplay } from '../../src/sim'

const replay: Replay = JSON.parse(readFileSync('tests/fixtures/replays/sf2-m0-3600-9.json', 'utf8'))

it('replays round nine and places three-tick drone flashes exactly at projectile birth', () => {
  expect(runReplay(replay).ok).toBe(true)
  const sim = createSim(replay.init)
  const fx = cannonFX()
  const samples: number[] = []
  const events: SimEvent[] = []
  for (const input of decodeInputs(replay.inputs)) {
    sim.step(input)
    events.length = 0
    sim.drainEvents(events)
    fx.step(sim.snapshot, events)
    for (const muzzle of fx.muzzles) {
      samples.push(sim.snapshot.tick)
      if (sim.snapshot.tick !== muzzle.tick) continue
      const birth = events.find((e) => e.t === 'spawn' && e.kind === 'bullet')
      expect(birth).toMatchObject({ x: muzzle.x, y: muzzle.y })
    }
  }
  expect(samples).toEqual([879, 880, 881, 1029, 1030, 1031, 1179, 1180, 1181])
})

// Reproduce the late double-turret choice without writing a second recording or altering movement.
it.each([
  [3387, 8100, 3],
  [3391, 7700, 2],
  [3548, 8500, 4],
])('round nine release at %i preserves the already airborne flak hit', (release, score, locks) => {
  const sim = createSim(replay.init)
  const events: SimEvent[] = []
  const hits: number[] = []
  for (const [i, input] of decodeInputs(replay.inputs).entries()) {
    const tick = i + 1
    const shifted =
      tick >= 3387 && tick < release
        ? { ...input, pointerDown: true, fire: null }
        : tick === release
          ? { ...input, pointerDown: false, fire: 'lift' as const }
          : input
    sim.step(shifted)
    events.length = 0
    sim.drainEvents(events)
    for (const e of events)
      if (e.t === 'playerHit') {
        expect(e.by).toBe(723)
        hits.push(tick)
      }
    if (tick === 3548) expect(events.find((e) => e.t === 'volley')).toMatchObject({ locks })
  }
  expect(hits).toEqual([3424])
  expect(sim.snapshot.result?.score).toBe(score)
})
it('replays a four-lock sidestep with only the final touch gesture changed', () => {
  const variant: Replay = JSON.parse(readFileSync('tests/fixtures/replays/r9-simulated-dodge.json', 'utf8'))
  const inputs = decodeInputs(replay.inputs)
  for (let tick = 3387; tick < 3457; tick++) {
    const a = inputs[tick - 1]
    const drag = tick >= 3397 && tick < 3413 ? 16 : tick >= 3440 && tick < 3456 ? -16 : 0
    inputs[tick - 1] = { ...a, pointerDown: true, fire: null, dragDx: a.dragDx + drag }
  }
  expect(variant.init).toEqual(replay.init)
  expect(decodeInputs(variant.inputs)).toEqual(inputs)
  expect(runReplay(variant).ok).toBe(true)
  const sim = createSim(variant.init)
  const events: SimEvent[] = []
  for (const input of inputs) {
    sim.step(input)
    events.length = 0
    sim.drainEvents(events)
    if (sim.snapshot.tick === 3548) expect(events.find((e) => e.t === 'volley')).toMatchObject({ locks: 4 })
  }
  expect(sim.snapshot.result).toMatchObject({ score: 8500, hitsTaken: 0, kills: 33 })
})

it('distinguishes ordinary 30 Hz intervals from stalls around the first ship breakup', () => {
  const meter = new FrameMeter()
  meter.record(0, 706)
  meter.record(33, 708)
  meter.record(67, 710)
  meter.record(116, 713)
  meter.record(250, 715)
  meter.interrupt()
  meter.record(6000, 720)
  expect(meter.report().cadence).toEqual({ under25: 0, from25to40: 2, from40to50: 1, atLeast50: 1 })
  expect(meter.report().checkpoints).toContainEqual(
    expect.objectContaining({ tick: 715, peakTick: 715, maxMs: 134, count: 4 }),
  )
})
