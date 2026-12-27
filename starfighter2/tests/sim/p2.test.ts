import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { IDLE_INPUT, MAX_REPLAY_TICKS, type Replay, type SimEvent } from '../../src/contract'
import { ReplayFormatError, countInputTicks, createSim, decodeInputs, runReplay, validateReplay } from '../../src/sim'
import { GUNSHIP_02, type TurretSpec } from '../../src/sim/data/levels'
import { FLAK_FIZZLE_RADIUS, TURRET_HOLD_RADIUS, spawnFromSpec } from '../../src/sim/systems/ai'
import type { SimImpl } from '../../src/sim/sim'
import type { Entity } from '../../src/sim/world'
import { analyzeReplay, classify } from '../../tools/sim/analyze'
import { lockerBot, shooterBot } from '../../tools/sim/bots'
import { runBot } from '../../tools/sim/common'
import { searchSafePath } from '../../tools/sim/reach'
import { aimAt, emptySim, fire, ofType, stepUntil, steps } from './helpers'

const TURRET: TurretSpec = { type: 'turret', x: 100, y: 200, first: 0, interval: 120, riseTicks: 36, speed: 160 / 60 }

function placeTurret(sim: SimImpl, over: Partial<TurretSpec> = {}) {
  return spawnFromSpec(sim.world, { ...TURRET, ...over }) as Entity
}

describe('turret and flak', () => {
  it('flak rises harmlessly with the dock, then solidifies aimed at the player', () => {
    const sim = emptySim({ scrollBelow: 0 })
    const turret = placeTurret(sim)
    let ev = steps(sim, 1)
    const fired = ofType(ev, 'enemyFire').find(e => e.id === turret.id)
    expect(fired?.pattern).toBe('flak')
    const flak = sim.world.entities.find(e => e.kind === 'flak')!
    expect(flak).toMatchObject({ band: 'plane', transKind: 2, harmful: false, owner: turret.id })
    ev = steps(sim, TURRET.riseTicks - 1)
    expect(flak.harmful).toBe(false)
    expect(flak.trans).toBeLessThan(1)
    ev = steps(sim, 1)
    expect(ofType(ev, 'flakSolid').map(e => e.id)).toEqual([flak.id])
    expect(flak).toMatchObject({ harmful: true, transKind: 0, trans: 1 })
    const p = sim.world.player
    // 速度方向指向转实那一刻的玩家位置
    const cross = flak.vx * (p.y - flak.y) - flak.vy * (p.x - flak.x)
    expect(Math.abs(cross)).toBeLessThan(1e-6 * Math.hypot(p.x - flak.x, p.y - flak.y) * 10)
    expect(Math.hypot(flak.vx, flak.vy)).toBeCloseTo(TURRET.speed, 9)
  })

  it('flak rides the dock scroll while rising', () => {
    const sim = emptySim()
    placeTurret(sim)
    steps(sim, 1)
    const flak = sim.world.entities.find(e => e.kind === 'flak')!
    const y0 = flak.y
    steps(sim, 10)
    expect(flak.y - y0).toBeCloseTo(10 * sim.tuning.scrollBelow, 9)
  })

  it('a turret holds fire when the player is within the hold radius', () => {
    const sim = emptySim({ scrollBelow: 0 })
    const p = sim.world.player
    const turret = placeTurret(sim, { x: p.x + TURRET_HOLD_RADIUS - 5, y: p.y })
    const ev = steps(sim, 1)
    expect(ofType(ev, 'enemyFire').filter(e => e.id === turret.id)).toHaveLength(0)
  })

  it('flak fizzles harmlessly when it would solidify on top of the player', () => {
    const sim = emptySim({ scrollBelow: 0 })
    const p = sim.world.player
    placeTurret(sim, { x: p.x + TURRET_HOLD_RADIUS + 2, y: p.y })
    steps(sim, 1)
    const flak = sim.world.entities.find(e => e.kind === 'flak')!
    p.x = flak.x - FLAK_FIZZLE_RADIUS + 10
    const ev = steps(sim, TURRET.riseTicks)
    expect(ofType(ev, 'despawn').find(d => d.id === flak.id)?.reason).toBe('fizzle')
    expect(ofType(ev, 'flakSolid')).toHaveLength(0)
    expect(ofType(ev, 'playerHit')).toHaveLength(0)
  })

  it('turrets take 2 locks, score 200 × locks, and do not cancel their flak', () => {
    const sim = emptySim({ scrollBelow: 0 })
    const turret = placeTurret(sim, { x: 240, y: 300, first: 1 })
    aimAt(sim, turret)
    sim.world.player.y = turret.y + sim.tuning.reticleOffset
    const ev = stepUntil(sim, () => turret.locks === 2)
    expect(ofType(ev, 'enemyFire').length).toBeGreaterThan(0)
    const flak = sim.world.entities.find(e => e.kind === 'flak' && !e.dead)!
    const out = steps(sim, 1, fire('lift'))
    expect(ofType(out, 'kill')[0]).toMatchObject({ kind: 'turret', by: 'lock', score: 400, mult: 2 })
    expect(ofType(out, 'cancel')).toHaveLength(0)
    expect(flak.dead).toBe(false)
  })
})

describe('dart and gunship-02', () => {
  it('darts are plane-band contact hazards that the main shot can kill', () => {
    const sim = emptySim()
    const dart = spawnFromSpec(sim.world, { type: 'drone', kind: 'dart', x: 240, y: 300, enterTicks: 0, vx: 0, vy: 0, swayAmp: 0, swayPeriod: 1 }) as Entity
    expect(dart).toMatchObject({ kind: 'dart', band: 'plane', harmful: true, hp: 4 })
    const ev = stepUntil(sim, () => dart.dead)
    expect(ofType(ev, 'kill').find(k => k.id === dart.id)).toMatchObject({ by: 'shot', score: 150 })
  })

  it('gunship-02 core sits 80 px outside the hull axis: aiming the hull never locks it', () => {
    const sim = emptySim()
    const ship = spawnFromSpec(sim.world, { ...GUNSHIP_02, enterTicks: 0, firstFire: 1e9, advance: 0 }) as Entity
    const core = sim.world.entities.find(e => e.parent === ship.id)!
    expect(core.x - ship.x).toBe(-80)
    const p = sim.world.player
    p.x = ship.x
    p.y = core.y + sim.tuning.reticleOffset
    expect(ofType(steps(sim, 120), 'lockGained')).toHaveLength(0)
    p.x = core.x
    expect(ofType(steps(sim, 30), 'lockGained').length).toBeGreaterThan(0)
  })
})

describe('m0 level', () => {
  it('runs the full 60 s with the pure main-shot bot and with lockers', { timeout: 20000 }, () => {
    const shooter = runBot(shooterBot(), { seed: 1, levelId: 'm0' })
    expect(shooter.replay.final.status).toBe('won')
    expect(shooter.replay.final.tick).toBe(3600)
    const locker = runBot(lockerBot(true), { seed: 1, levelId: 'm0' })
    expect(locker.replay.final.stats?.coresBroken).toBe(2)
    expect(ofType(locker.events, 'flakSolid').length).toBeGreaterThan(0)
    expect(locker.replay.final.stats!.score).toBeGreaterThan(shooter.replay.final.stats!.score * 1.3)
  })

  it('spawns every enemy kind of M0a', () => {
    const sim = createSim({ seed: 1, levelId: 'm0', mode: { volley: 'lift', invincible: true } })
    const events: SimEvent[] = []
    while (sim.snapshot.status === 'playing') { sim.step({ ...IDLE_INPUT }); sim.drainEvents(events) }
    const kinds = new Set(ofType(events, 'spawn').map(e => e.kind))
    for (const k of ['drone', 'dart', 'gunship', 'core', 'turret', 'mine', 'bullet', 'flak', 'shot']) expect(kinds).toContain(k)
  })

  it('reachability: a zero-hit route exists and its replay reproduces', () => {
    const r = searchSafePath({ seed: 1, levelId: 'm0' }, { beam: 6, decision: 10 })
    expect(r.ok).toBe(true)
    expect(r.replay!.final.stats).toMatchObject({ result: 'won', hitsTaken: 0 })
    expect(runReplay(JSON.parse(JSON.stringify(r.replay))).ok).toBe(true)
  }, 30_000)
})

describe('clone (search support)', () => {
  it('a clone steps identically to the original', () => {
    const a = createSim({ seed: 3, levelId: 'm0' }) as SimImpl
    for (let i = 0; i < 700; i++) a.step(IDLE_INPUT)
    const b = a.clone()
    expect(b.hash()).toBe(a.hash())
    for (let i = 0; i < 900; i++) {
      const input = { ...IDLE_INPUT, dragDx: (i % 40) - 20, fire: i % 97 === 0 ? 'lift' as const : null }
      a.step(input)
      b.step(input)
    }
    expect(b.hash()).toBe(a.hash())
    expect(b.snapshot.score).toBe(a.snapshot.score)
  })
})

describe('replay validation', () => {
  const good = () => JSON.parse(JSON.stringify(runBot(lockerBot(), { seed: 1, levelId: 'gunship-01' }).replay)) as Replay

  it('accepts a good replay', () => {
    expect(validateReplay(good())).toEqual([])
  })

  it.each([
    ['hash count', (r: Replay) => { r.hashes.pop() }],
    ['input length', (r: Replay) => { r.ticks += 1; r.final.tick += 1; r.hashes = r.hashes.slice(0, Math.floor(r.ticks / 60)) }],
    ['oversized ticks', (r: Replay) => { r.ticks = MAX_REPLAY_TICKS + 1 }],
    ['bad run', (r: Replay) => { r.inputs += ',x.y' }],
    ['unknown level', (r: Replay) => { (r.init as { levelId: string }).levelId = 'nope' }],
    ['final tick', (r: Replay) => { r.final.tick -= 1 }],
    ['stats vs status', (r: Replay) => { r.final.stats = null }],
    ['tuning', (r: Replay) => { r.init.tuning = { lockCap: 1000 } }],
  ])('rejects %s before replaying', (_name, mutate) => {
    const r = good()
    mutate(r)
    expect(validateReplay(r).length).toBeGreaterThan(0)
    expect(() => runReplay(r)).toThrow(ReplayFormatError)
  })

  it('refuses to expand a huge run', () => {
    const bomb = 'v1:' + (2 ** 40).toString(36) + '.0.0.5'
    expect(() => countInputTicks(bomb, MAX_REPLAY_TICKS)).toThrow()
    expect(() => decodeInputs(bomb, MAX_REPLAY_TICKS)).toThrow()
  })

  it('reports tampered settlement fields as errors', () => {
    const r = good()
    r.final.stats!.score += 1
    const check = runReplay(r)
    expect(check.ok).toBe(false)
    expect(check.mismatches).toEqual([])
    expect(check.errors).toContain('结算字段不一致')
  })
})

describe('regression: I1 browser replay (sim 0.1.0)', () => {
  it('public/replays/i1.json still reproduces bit-exactly without version warnings', () => {
    const replay = JSON.parse(readFileSync(new URL('../../public/replays/i1.json', import.meta.url), 'utf8')) as Replay
    const check = runReplay(replay)
    expect(check.mismatches).toEqual([])
    expect(check.errors).toEqual([])
    expect(check.warnings).toEqual([])
    expect(check.ok).toBe(true)
  })
})

describe('active-core analysis', () => {
  it('classifies by entry and volley cause', () => {
    expect(classify('player-moved', 'broken', 'lift')).toBe('active')
    expect(classify('player-moved', 'broken', 'full')).toBe('active')
    expect(classify('player-moved', 'broken', 'timeout')).toBe('uncertain')
    expect(classify('target-moved', 'broken', 'full')).toBe('passive')
    expect(classify('overlap-at-start', 'broken', 'timeout')).toBe('passive')
    expect(classify('target-moved', 'broken', 'lift')).toBe('uncertain')
    expect(classify('never', 'shot', null)).toBe('not-broken')
  })

  it('reads bot replays: locker is active on both ships, shooter never breaks', () => {
    const locker = analyzeReplay(runBot(lockerBot(), { seed: 1, levelId: 'm0' }).replay)
    expect(locker.map(c => c.verdict)).toEqual(['active', 'active'])
    expect(locker[1].offsetX).toBe(-80)
    expect(locker[1].maxLateralTowardCore).toBeGreaterThanOrEqual(40)
    expect(locker[0].path.length).toBeGreaterThan(0)
    const shooter = analyzeReplay(runBot(shooterBot(), { seed: 1, levelId: 'm0' }).replay)
    expect(shooter.map(c => c.outcome)).toEqual(['shot', 'shot'])
    expect(shooter[1].maxLateralTowardCore!).toBeLessThan(40)
  })
})
