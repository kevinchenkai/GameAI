import { describe, expect, it } from 'vitest'
import { IDLE_INPUT, type SimEvent, type StageId } from '../../src/contract'
import { verifyReplay } from '../../src/engine/session'
import { sampleStage } from '../../src/h1/stage-sample'
import { createSim, jumpTo, runReplay, STAGES, validateReplay } from '../../src/sim'

function pressure(levelId: StageId) {
  const sim = createSim({
    levelId,
    seed: 1,
    mode: { volley: 'lift', invincible: true },
    tuning: { shotDamage: 0, lockTicks: 99999 },
  })
  const events: SimEvent[] = []
  function until(t: number, x = 240) {
    while (sim.snapshot.tick < t) {
      sim.step({ ...IDLE_INPUT, axisX: sim.snapshot.player.x < x ? 1 : sim.snapshot.player.x > x ? -1 : 0 })
      sim.drainEvents(events)
    }
    return sim.snapshot.entities
  }
  return { sim, events, until }
}

describe('H2 fixed 180 s schedules', () => {
  it('keeps the flight budget, 14 devices per mission and independent keys', () => {
    const counts = (id: StageId) => {
      const entries = STAGES[id].h1.entries
      expect(entries.every((e, i) => e.at < 10560 && (!i || e.at >= entries[i - 1].at))).toBe(true)
      const n: Record<string, number> = {}
      for (const e of entries) n[e.role] = (n[e.role] ?? 0) + 1
      return n
    }
    expect(counts('ice')).toEqual({ skim: 54, shutter: 35, crook: 16, breaker: 1, mooring: 14 })
    expect(counts('corona')).toEqual({ glider: 54, scribe: 30, chord: 13, eclipse: 1, relay: 14 })
    const ice = STAGES.ice.h1.entries
    for (let group = 1; group <= 13; group++) {
      const members = ice.filter((e) => e.group === group)
      expect(members.filter((e) => e.role === 'mooring')).toHaveLength(1)
      expect(members.some((e) => e.role === 'shutter')).toBe(true)
    }
  })
  for (const [id, cannon, score, hash] of [
    ['ice', false, 20620, 3095445753],
    ['ice', true, 3600, 170693001],
    ['corona', false, 23290, 3103739785],
    ['corona', true, 6150, 3300223152],
  ] as const)
    it(id + ' ' + (cannon ? 'main gun' : 'sweep') + ' survives normal mode and replays exactly', () => {
      const { events, replay } = sampleStage(id, cannon)
      expect(replay.init.tuning).toBeUndefined()
      expect(replay.init.mode?.invincible).toBeFalsy()
      expect(replay.sim).toBe('h2.3')
      expect(replay.hashes).toHaveLength(180)
      expect(replay.final).toMatchObject({
        hash,
        status: 'won',
        tick: 10800,
        stats: { score, hullLeft: 3, coresBroken: cannon ? 0 : id === 'ice' ? 1 : 2 },
      })
      const volleys = events.filter((e) => e.t === 'volley')
      if (cannon) expect(volleys).toHaveLength(0)
      else
        expect(
          volleys.filter(
            (e) => e.hits.length === 2 && e.locks === 4 && e.hits.every((o) => o.kind === 'turret'),
          ),
        ).toHaveLength(6)
      let gap = 0,
        max = 0
      const result = runReplay(replay, {
        onStep(sim) {
          gap = sim.snapshot.entities.some((e) => e.shootable || e.targetable) ? 0 : gap + 1
          max = Math.max(max, gap)
        },
      })
      expect(result.ok).toBe(true)
      expect(result.warnings).toEqual([])
      expect(max).toBeLessThanOrEqual(300)
      expect(() => verifyReplay(replay)).toThrow(/H2/)
      expect(validateReplay({ ...replay, sim: 'h1.2' })).not.toEqual([])
      const at = id === 'ice' ? 4240 : 2255
      const { sim, recorder } = jumpTo(replay, at)
      expect(runReplay(recorder.finish(sim)).ok).toBe(true)
      for (const input of result.inputs.slice(at)) recorder.step(sim, input)
      expect(recorder.finish(sim)).toEqual(replay)
    })
  it('crosses two single shots at the old point even after moving', () => {
    const { until, events } = pressure('corona')
    const chord = until(2220).find((e) => e.h1?.role === 'chord')!
    expect(chord.h1?.aim).toEqual({ x: 240, y: 600 })
    const rounds = until(2280, 400).filter((e) => e.owner === chord.id)
    expect(events.filter((e) => e.t === 'enemyFire' && e.id === chord.id).map((e) => e.x)).toEqual([156, 228])
    expect(rounds).toHaveLength(2)
    for (const b of rounds) {
      expect(b.echoPoint).toEqual({ x: 240, y: 600 })
      expect(b.x + ((600 - b.y) * (b.x - b.px)) / (b.y - b.py)).toBeCloseTo(240)
    }
    until(2350)
    expect(events.filter((e) => e.t === 'enemyFire' && e.id === chord.id)).toHaveLength(2)
  })
  it('lets the training relay pass, then aims the live flak only on solidification', () => {
    const { until, events } = pressure('corona')
    const e = until(2502).find((e) => e.kind === 'flak')!
    expect(e).toMatchObject({ x: 192, y: 216, harmful: false, trans: 0 })
    expect(events.filter((e) => e.t === 'enemyFire' && e.pattern === 'flak')).toHaveLength(1)
    until(2537, 110)
    expect(e.harmful).toBe(false)
    until(2538, 110)
    expect(e.harmful).toBe(true)
    const after = until(2539, 110).find((o) => o.id === e.id)!
    expect(after.x).toBeLessThan(after.px)
    expect(events.some((ev) => ev.t === 'flakSolid' && ev.tick === 2538)).toBe(true)
  })
  for (const id of ['ice', 'corona'] as const)
    it(id + ' limits warning families on the idle pressure trace and ceases fire at 176 s', () => {
      const { until, events } = pressure(id)
      let peak = 0
      for (let tick = 1; tick <= 10800; tick++) {
        const warnings = new Set<string>()
        for (const e of until(tick)) {
          if (e.kind === 'flak' && !e.harmful) warnings.add('rising')
          const a = e.h1
          if (a && (a.aim || (a.warnAt <= tick && tick < a.fireAt))) warnings.add(a.aim ? 'echo' : a.role)
        }
        peak = Math.max(peak, warnings.size)
      }
      expect(peak).toBeLessThanOrEqual(2)
      expect(events.some((e) => e.t === 'enemyFire' && e.tick >= 10560)).toBe(false)
      expect(events.some((e) => e.t === 'enemyFire' && e.tick > 10400)).toBe(true)
    })
})
