import { describe, expect, it } from 'vitest'
import { DRAG_UNIT, IDLE_INPUT } from '../../src/contract'
import { DEFAULT_TUNING } from '../../src/sim'
import { aimAt, emptySim, fire, ofType, placeBullet, placeGunship, stepUntil, steps } from './helpers'

const LOCK = DEFAULT_TUNING.lockTicks

describe('player', () => {
  it('applies drag sensitivity in logical px and clamps to bounds', () => {
    const sim = emptySim()
    const p = sim.snapshot.player
    sim.step({ ...IDLE_INPUT, dragDx: 10 * DRAG_UNIT, dragDy: -4 * DRAG_UNIT })
    expect(p.x).toBeCloseTo(DEFAULT_TUNING.spawnX + 12.5, 9)
    expect(p.y).toBeCloseTo(DEFAULT_TUNING.spawnY - 5, 9)
    sim.step({ ...IDLE_INPUT, dragDx: 100000 * DRAG_UNIT })
    expect(p.x).toBe(DEFAULT_TUNING.boundsRight)
    steps(sim, 200, { ...IDLE_INPUT, axisY: -1 })
    expect(p.y).toBe(DEFAULT_TUNING.boundsTop)
  })

  it('auto-fires 12 shots per second', () => {
    const sim = emptySim()
    const shots = ofType(steps(sim, 60), 'spawn').filter(e => e.kind === 'shot')
    expect(shots.length).toBe(12)
  })

  it('takes one hit, then is protected for invulnTicks', () => {
    const sim = emptySim()
    const [ship] = placeGunship(sim, 100, 150)
    const p = sim.world.player
    placeBullet(sim, ship, p.x, p.y)
    let ev = steps(sim, 1)
    expect(ofType(ev, 'playerHit')).toHaveLength(1)
    expect(p.hull).toBe(2)
    placeBullet(sim, ship, p.x, p.y)
    ev = steps(sim, DEFAULT_TUNING.invulnTicks - 1)
    expect(ofType(ev, 'playerHit')).toHaveLength(0)
    ev = steps(sim, 1)
    expect(ofType(ev, 'playerHit')).toHaveLength(1)
  })
})

describe('locking', () => {
  it('adds one lock per lockTicks in the reticle, up to the target hp', () => {
    const sim = emptySim()
    const [, core] = placeGunship(sim, 240, 200)
    aimAt(sim, core)
    const ev = steps(sim, LOCK * 5)
    const gained = ofType(ev, 'lockGained')
    expect(gained.map(e => e.targetLocks)).toEqual([1, 2, 3])
    expect(gained[1].tick - gained[0].tick).toBe(LOCK)
    expect(core.locks).toBe(3)
    expect(sim.snapshot.player.lockTotal).toBe(3)
  })

  it('resets the dwell timer when the target leaves the reticle', () => {
    const sim = emptySim()
    const [, core] = placeGunship(sim, 240, 200)
    aimAt(sim, core)
    steps(sim, LOCK - 1)
    sim.world.player.x += 200
    steps(sim, 1)
    sim.world.player.x -= 200
    const ev = steps(sim, LOCK - 1)
    expect(ofType(ev, 'lockGained')).toHaveLength(0)
    expect(ofType(steps(sim, 1), 'lockGained')).toHaveLength(1)
  })

  it('manual fire wins over full on the same tick and resolves once', () => {
    const sim = emptySim({ lockCap: 3 })
    const [, core] = placeGunship(sim, 240, 200)
    aimAt(sim, core)
    stepUntil(sim, () => sim.world.player.lockTotal === 3)
    steps(sim, DEFAULT_TUNING.fullAutoTicks - 1)
    expect(sim.world.player.fullTimer).toBe(DEFAULT_TUNING.fullAutoTicks - 1)
    const ev = steps(sim, 1, fire('mouse'))
    const volleys = ofType(ev, 'volley')
    expect(volleys).toHaveLength(1)
    expect(volleys[0].cause).toBe('mouse')
    expect(sim.world.volleys.full).toBe(0)
  })

  it('full auto-fires exactly fullAutoTicks after reaching the cap', () => {
    const sim = emptySim({ lockCap: 3 })
    const [, core] = placeGunship(sim, 240, 200)
    aimAt(sim, core)
    const ev = stepUntil(sim, () => sim.world.volleys.full === 1)
    const lastLock = ofType(ev, 'lockGained').at(-1)!
    const volley = ofType(ev, 'volley')[0]
    expect(volley.cause).toBe('full')
    expect(volley.tick - lastLock.tick).toBe(DEFAULT_TUNING.fullAutoTicks)
  })

  it('timeout fires holdTimeoutTicks after the last new lock; no fire before that', () => {
    const sim = emptySim()
    const [, core] = placeGunship(sim, 240, 200)
    aimAt(sim, core)
    const ev = stepUntil(sim, () => sim.world.volleys.timeout === 1)
    const lastLock = ofType(ev, 'lockGained').at(-1)!
    const volleys = ofType(ev, 'volley')
    expect(volleys).toHaveLength(1)
    expect(volleys[0].tick - lastLock.tick).toBe(DEFAULT_TUNING.holdTimeoutTicks)
  })

  it('a system cancel (fire null, pointer up) never fires', () => {
    const sim = emptySim()
    const [, core] = placeGunship(sim, 240, 200)
    aimAt(sim, core)
    const ev = steps(sim, LOCK * 3 + 60, { ...IDLE_INPUT, pointerDown: false })
    expect(ofType(ev, 'volley')).toHaveLength(0)
    expect(core.locks).toBe(3)
  })

  it('a hit keeps existing locks', () => {
    const sim = emptySim()
    const [ship, core] = placeGunship(sim, 240, 200)
    aimAt(sim, core)
    stepUntil(sim, () => core.locks === 2)
    placeBullet(sim, ship, sim.world.player.x, sim.world.player.y)
    const ev = steps(sim, 1)
    expect(ofType(ev, 'playerHit')).toHaveLength(1)
    expect(ofType(ev, 'lockLost')).toHaveLength(0)
    expect(core.locks).toBe(2)
  })
})

describe('core break and cancel', () => {
  it('destroys the ship, cancels only its own bullets and scores shards without multiplier', () => {
    const sim = emptySim()
    const [shipA, coreA] = placeGunship(sim, 160, 200)
    const [shipB] = placeGunship(sim, 360, 200)
    const mine = [placeBullet(sim, shipA, 40, 500), placeBullet(sim, shipA, 60, 500), placeBullet(sim, shipA, 80, 500)]
    const theirs = [placeBullet(sim, shipB, 440, 500), placeBullet(sim, shipB, 420, 500)]
    aimAt(sim, coreA)
    stepUntil(sim, () => coreA.locks === 3)
    const before = sim.snapshot.score
    const ev = steps(sim, 1, fire('lift'))
    const cancel = ofType(ev, 'cancel')
    expect(cancel).toHaveLength(1)
    expect(cancel[0].owner).toBe(shipA.id)
    expect(cancel[0].shards).toBe(3)
    expect(cancel[0].score).toBe(30)
    expect(mine.every(b => b.dead)).toBe(true)
    expect(theirs.some(b => b.dead)).toBe(false)
    expect(shipB.dead).toBe(false)
    expect(shipA.dead && coreA.dead).toBe(true)
    // 炮舰 300 × 3 锁 + 拆核 200 + 碎晶 30
    expect(sim.snapshot.score - before).toBe(300 * 3 + 200 + 30)
    expect(sim.snapshot.shards).toBe(3)
    expect(sim.snapshot.coresBroken).toBe(1)
    expect(ofType(ev, 'kill').filter(k => k.kind === 'gunship')[0]).toMatchObject({ by: 'lock', mult: 3 })
  })

  it('same tick: core break beats a lethal main-shot hit and the cancelled bullet on the core', () => {
    const sim = emptySim()
    const [ship, core] = placeGunship(sim, 240, 200)
    aimAt(sim, core)
    stepUntil(sim, () => core.locks === 3)
    const p = sim.world.player
    ship.hp = 1
    const shot = sim.world.spawn('shot', 'plane', ship.x, ship.y + 20)
    shot.vy = -15
    shot.behavior = { type: 'linear' }
    const bullet = placeBullet(sim, ship, p.x, p.y)
    const ev = steps(sim, 1, fire('key'))
    const kills = ofType(ev, 'kill').filter(k => k.id === ship.id)
    expect(kills).toHaveLength(1)
    expect(kills[0].by).toBe('lock')
    expect(ofType(ev, 'playerHit')).toHaveLength(0)
    expect(p.hull).toBe(DEFAULT_TUNING.hullMax)
    expect(bullet.dead).toBe(true)
    expect(ofType(ev, 'despawn').find(d => d.id === bullet.id)?.reason).toBe('cancelled')
    expect(ofType(ev, 'damage').filter(d => d.id === ship.id && d.by === 'shot')).toHaveLength(0)
  })

  it('a main-shot kill does not cancel bullets and releases the core locks', () => {
    const sim = emptySim()
    const [ship, core] = placeGunship(sim, 240, 200)
    aimAt(sim, core)
    stepUntil(sim, () => core.locks === 2)
    const b = placeBullet(sim, ship, 30, 600)
    ship.hp = 1
    const ev = stepUntil(sim, () => ship.dead)
    expect(ofType(ev, 'kill').find(k => k.id === ship.id)?.by).toBe('shot')
    expect(ofType(ev, 'cancel')).toHaveLength(0)
    expect(b.dead).toBe(false)
    expect(ofType(ev, 'lockLost')[0]).toMatchObject({ target: core.id, count: 2 })
    expect(sim.world.player.lockTotal).toBe(0)
    expect(ofType(steps(sim, 200), 'volley')).toHaveLength(0)
  })
})

describe('level flow', () => {
  it('level end removes remaining bullets without shards', () => {
    const sim = emptySim(undefined, 1)
    const [ship] = placeGunship(sim, 100, 150)
    placeBullet(sim, ship, 30, 300)
    const ev = stepUntil(sim, () => sim.snapshot.status !== 'playing')
    expect(sim.snapshot.status).toBe('won')
    expect(ofType(ev, 'despawn').filter(d => d.kind === 'bullet').map(d => d.reason)).toEqual(['levelEnd'])
    expect(sim.snapshot.shards).toBe(0)
    expect(sim.snapshot.result).toMatchObject({ result: 'won', shards: 0 })
    const tick = sim.snapshot.tick
    sim.step(IDLE_INPUT)
    expect(sim.snapshot.tick).toBe(tick)
  })

  it('losing the last hull ends the run', () => {
    const sim = emptySim({ hullMax: 1 })
    const [ship] = placeGunship(sim, 100, 150)
    placeBullet(sim, ship, sim.world.player.x, sim.world.player.y)
    const ev = steps(sim, 1)
    expect(sim.snapshot.status).toBe('lost')
    expect(ofType(ev, 'end')[0].stats).toMatchObject({ result: 'lost', hullLeft: 0, hitsTaken: 1 })
  })
})
