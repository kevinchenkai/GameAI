import { expect, it } from 'vitest'
import { IDLE_INPUT, type SimEvent, type SimInit } from '../../src/contract'
import { createRecorder, createSim, jumpTo, runReplay, UPGRADES } from '../../src/sim'
import { LEVEL_M0, LEVEL_M1 } from '../../src/sim/data/levels'
import { lockerBot, shooterBot } from '../../tools/sim/bots'
import { runBot } from '../../tools/sim/common'

const init: SimInit = { levelId: 'm1', seed: 1 }

it('keeps the M0 schedule intact, then ramps up the air formations in both later minutes', () => {
  expect(LEVEL_M1.length).toBe(10800)
  expect(LEVEL_M1.spawns.filter((s) => s.tick <= 3600)).toEqual(LEVEL_M0.spawns)
  const air = [0, 1, 2].map(
    (i) =>
      LEVEL_M1.spawns.filter(
        ({ tick, spec }) =>
          Math.floor(tick / 3600) === i && (spec.type === 'drone' || spec.type === 'gunship'),
      ).length,
  )
  expect(air).toEqual([25, 43, 49])
  const m0 = { ...init, levelId: 'm0' } as const
  const sim = createSim(m0)
  expect(sim.snapshot.player.weaponLevel).toBeUndefined()
  expect(createRecorder(m0).finish(sim).sim).toBe('0.2.0')
})

it('guarantees the upgrades even without kills, fires the new patterns and resets on restart', () => {
  const sim = createSim({
    ...init,
    mode: { volley: 'lift', invincible: true },
    tuning: { shotDamage: 0, lockTicks: 100000 },
  })
  const events: SimEvent[] = []
  const fired = new Map<number, number[]>()
  for (let t = 1; t <= 8106; t++) {
    events.length = 0
    sim.step(IDLE_INPUT)
    sim.drainEvents(events)
    const shots = events.filter((e) => e.t === 'spawn' && e.kind === 'shot')
    if (shots.length)
      fired.set(
        t,
        shots.map((e) => e.x - sim.snapshot.player.x),
      )
    if (t === 2699 || t === 5399 || t === 8099)
      expect(sim.snapshot.player.weaponLevel).toBe(Math.ceil(t / 2700))
    if (t % 2700 === 0)
      expect(sim.snapshot.player).toMatchObject({ weaponLevel: t / 2700 + 1, upgradedAt: t, defeated: 0 })
    if (t === 8101) {
      const wing = sim.snapshot.entities.filter(
        (e) => e.kind === 'shot' && Math.abs(e.px - sim.snapshot.player.x) === 22,
      )
      expect(wing).toHaveLength(2)
      expect(wing[0].x).toBeLessThan(wing[0].px)
      expect(wing[1].x).toBeGreaterThan(wing[1].px)
    }
  }
  expect(fired.get(2701)).toEqual([-7])
  expect(fired.get(2705)).toEqual([7])
  expect(fired.get(5401)).toEqual([-7, 7])
  expect(fired.get(8101)).toEqual([-7, 7, -22, 22])
  expect(fired.get(8106)).toEqual([-7, 7])
  expect(createSim(init).snapshot.player).toMatchObject({ weaponLevel: 1, defeated: 0, upgradedAt: 0 })
})

// Two full pilots, three seek-and-resume passes and hash verification share this case.
it(
  'replays all three minutes and reconstructs rank, timing and firing cadence across seeks',
  { timeout: 20000 },
  () => {
    const { replay, events } = runBot(lockerBot(true), init)
    expect(replay).toMatchObject({
      ticks: 10800,
      sim: '0.4.1',
      final: { status: 'won', stats: { coresBroken: 6 } },
    })
    expect(replay.hashes).toHaveLength(180)
    const upgrades: number[] = []
    const checked = runReplay(replay, {
      onStep(sim) {
        const { tick, player } = sim.snapshot
        if (tick === player.upgradedAt) upgrades.push(tick)
      },
    })
    expect(checked.ok).toBe(true)
    expect(checked.warnings).toEqual([])
    expect(checked.sim.snapshot.player.defeated).toBe(replay.final.stats!.kills)
    expect(upgrades).toHaveLength(3)
    for (const [i, tick] of upgrades.entries()) {
      const next = UPGRADES[i]
      expect(tick).toBeGreaterThanOrEqual(next.earliest * 60)
      expect(tick).toBeLessThanOrEqual(next.guaranteed * 60)
      const { sim, recorder } = jumpTo(replay, tick - 1)
      expect(sim.snapshot.player.weaponLevel).toBe(i + 1)
      recorder.step(sim, checked.inputs[tick - 1])
      expect(sim.snapshot.player.weaponLevel).toBe(i + 2)
      expect(runReplay(recorder.finish(sim)).ok).toBe(true)
      for (let j = tick; j < checked.inputs.length; j++) recorder.step(sim, checked.inputs[j])
      expect(recorder.finish(sim).final).toEqual(replay.final)
    }
    expect(
      events.filter((e) => e.t === 'volley' && e.locks === 4 && e.hits.length > 1).length,
    ).toBeGreaterThanOrEqual(2)
    expect(
      events.some(
        (e) =>
          e.t === 'volley' && e.tick > 159 * 60 && e.hits.some((h) => h.kind === 'core' && h.locks === 4),
      ),
    ).toBe(true)
    const shooter = runBot(shooterBot(), init).replay
    expect(shooter.final.status).toBe('won')
    expect(shooter.final.stats!.score).toBeLessThan(replay.final.stats!.score)
  },
)

it('fields 21 specialist fighters after the M0 opening and keeps their weapons distinct', () => {
  const sim = createSim({
    ...init,
    mode: { volley: 'lift', invincible: true },
    tuning: { shotDamage: 0, lockTicks: 1e9 },
  })
  const counts = { manta: 0, pike: 0, bastion: 0 }
  const events: SimEvent[] = []
  const fired = new Set<number>()
  const divers = new Set<number>()
  while (sim.snapshot.status === 'playing') {
    sim.step(IDLE_INPUT)
    events.length = 0
    sim.drainEvents(events)
    const { entities, player } = sim.snapshot
    for (const event of events) {
      if (
        event.t === 'spawn' &&
        (event.kind === 'manta' || event.kind === 'pike' || event.kind === 'bastion')
      ) {
        expect(event.tick).toBeGreaterThan(3600)
        counts[event.kind]++
        expect(entities.find((e) => e.id === event.id)).toMatchObject({ harmful: false, targetable: false })
      }
      if (event.t !== 'enemyFire' || (event.pattern !== 'trident' && event.pattern !== 'twin')) continue
      const twin = event.pattern === 'twin'
      const craft = entities.find((e) => e.id === event.id)!
      expect(craft.kind).toBe(twin ? 'bastion' : 'manta')
      expect(craft.harmful).toBe(true)
      expect(craft.targetable).toBe(false)
      expect(event.y).toBe(craft.py + (twin ? 16 : 12))
      expect(player.y - event.y).toBeGreaterThanOrEqual(96)
      const volley = entities.filter((e) => e.kind === 'bullet' && e.owner === event.id && e.py === event.y)
      expect(volley.length).toBe(event.count)
      expect(volley.map((e) => e.px)).toEqual(
        twin ? [craft.px - 14, craft.px + 14] : [craft.px, craft.px, craft.px],
      )
      expect(volley.map((e) => Math.sign(e.x - e.px))).toEqual(twin ? [0, 0] : [-1, 0, 1])
      expect(volley.every((e) => e.harmful && e.y > e.py)).toBe(true)
      fired.add(event.id)
    }
    for (const e of entities) if (e.kind === 'pike' && e.dash?.inTicks === 0) divers.add(e.id)
  }
  expect(counts).toEqual({ manta: 5, pike: 10, bastion: 6 })
  expect(fired.size).toBe(11)
  expect(divers.size).toBe(10)
})

it('commits a pike to one heading for its entire warning and dive, including a seek during the warning', () => {
  const config: SimInit = { ...init, mode: { volley: 'lift', invincible: true }, tuning: { shotDamage: 0 } }
  const sim = createSim(config)
  const recorder = createRecorder(config)
  for (let i = 0; i < 4145; i++) recorder.step(sim, IDLE_INPUT)
  const pike = sim.snapshot.entities.find((e) => e.kind === 'pike')!
  const { id, x, y } = pike
  const { vx, vy } = pike.dash!
  expect(vx).toBeLessThan(0)
  expect(Math.hypot(vx, vy)).toBeCloseTo(330 / 60)
  expect(vx / vy).toBeCloseTo((sim.snapshot.player.x - x) / (sim.snapshot.player.y - y))
  for (let t = 0; t <= 52; t++) {
    if (t) recorder.step(sim, { ...IDLE_INPUT, axisX: 1 })
    const current = sim.snapshot.entities.find((e) => e.id === id)!
    expect(current.dash).toEqual({ vx, vy, inTicks: Math.max(0, 42 - t) })
    expect(current.x).toBeCloseTo(x + vx * Math.max(0, t - 41))
    expect(current.y).toBeCloseTo(y + vy * Math.max(0, t - 41))
  }
  const replay = recorder.finish(sim)
  const resumed = jumpTo(replay, 4178).sim
  expect(resumed.snapshot.entities.find((e) => e.id === id)!.dash).toEqual({ vx, vy, inTicks: 9 })
  while (resumed.snapshot.tick < replay.ticks) resumed.step({ ...IDLE_INPUT, axisX: 1 })
  expect(resumed.hash()).toBe(replay.final.hash)
})
