import { describe, expect, it } from 'vitest'
import { DRAG_UNIT, IDLE_INPUT, type H1Id, type InputIntent, type SimEvent } from '../../src/contract'
import { sampleH1 as fly } from '../../src/h1/sample'
import { createRecorder, H1, jumpTo, runReplay, validateReplay } from '../../src/sim'
import { createLevelSim, getLevel } from '../../src/sim/sim'
import { verifyReplay } from '../../src/engine/session'

function trial(levelId: H1Id, shotDamage = 0, invincible = true) {
  const init = { levelId, seed: 1, tuning: { shotDamage }, mode: { invincible, volley: 'lift' as const } }
  const sim = createLevelSim(init, getLevel(levelId))
  const rec = createRecorder(init)
  const events: SimEvent[] = []
  const time = () => sim.snapshot.tick + H1[levelId].offset
  function to(t: number, moves: Record<number, Partial<InputIntent>> = {}) {
    while (time() < t && sim.snapshot.status === 'playing') {
      rec.step(sim, { ...IDLE_INPUT, ...moves[time() + 1] })
      sim.drainEvents(events)
    }
  }
  const at = (t: number) => events.filter((e) => e.tick + H1[levelId].offset === t)
  return { sim, events, rec, to, at, w: sim.world, time }
}
const move = (x: number, y = 0) => ({
  dragDx: Math.round((x * DRAG_UNIT) / 1.25),
  dragDy: Math.round((y * DRAG_UNIT) / 1.25),
})
const release = { fire: 'lift' as const }

describe('H1 standalone encounters', () => {
  for (const id of Object.keys(H1) as H1Id[]) {
    it(id + ' has a separate reproducible timeline', () => {
      const { to, rec, sim } = trial(id)
      to(H1[id].end)
      const replay = rec.finish(sim)
      expect(replay.ticks).toBe(H1[id].end - H1[id].offset)
      expect(replay.hashes.length).toBe(Math.floor(replay.ticks / 60))
      expect(replay.final.status).toBe('won')
      expect(runReplay(replay)).toMatchObject({ ok: true, warnings: [] })
      expect(validateReplay({ ...replay, sim: '0.2.0' })).not.toHaveLength(0)
      expect(() => verifyReplay(replay)).toThrow(/H1/)
    })
  }
  for (const y of [300, 600])
    it('uses the full first row despite gunfire at y=' + y, () => {
      const still = trial('h1-gates', 1, false)
      still.to(1500, { 1080: move(0, y - 600) })
      expect(still.at(1200).filter((e) => e.t === 'enemyFire')).toHaveLength(3)
      expect(still.at(1296).filter((e) => e.t === 'enemyFire')).toHaveLength(2)
      expect(still.w.hitsTaken).toBeGreaterThan(0)
      const pilot = trial('h1-gates', 1, false)
      pilot.to(1500, { 1080: move(-84, y - 600), [1200 + (y - 150) / 3 + 16]: move(84) })
      expect(pilot.w.hitsTaken).toBe(0)
    })
  it('binds the first anchor only to its own in-flight rounds and future shots', () => {
    for (const id of ['h1-anchors', 'h1-score'] as const) {
      const { to, w, at } = trial(id)
      to(2868, { 2820: move(0, -155), 2868: release })
      expect(w.kills).toBe(1)
      expect(w.cancels).toBe(id === 'h1-anchors' ? 9 : 0)
      expect(at(2868).filter((e) => e.t === 'enemyFire')).toHaveLength(id === 'h1-anchors' ? 0 : 3)
      expect(w.entities.filter((e) => e.gateGroup === 2)).toHaveLength(6)
    }
  })
  it('a four-lock disables both groups and preserves shot ownership', () => {
    const { to, w } = trial('h1-anchors')
    to(2910, { 2821: move(0, -155), 2880: move(-84, 75), 2910: release })
    expect(w.kills).toBe(2)
    expect(w.score).toBe(1600 + w.cancels * 10)
    expect(w.cancels).toBe(24)
  })
  it('fires twice before the first lock on Icebreaker', () => {
    const { to, at, w } = trial('h1-breaker')
    to(9420)
    expect(at(9312).filter((e) => e.t === 'enemyFire')).toHaveLength(3)
    expect(at(9420).filter((e) => e.t === 'enemyFire')).toHaveLength(2)
    expect(w.entities.find((e) => e.kind === 'core')?.targetable).toBe(true)
    to(9474, { 9421: move(0, -278), 9456: release, 9474: release })
    expect(w.coresBroken).toBe(1)
    expect(w.entities.some((e) => e.kind === 'gunship')).toBe(false)
  })
  it('locks its aim before both shots, hashes aim and isolates cloned branches', () => {
    const { to, at, w, sim, rec } = trial('h1-echo')
    to(390)
    const fork = sim.clone()
    const a = fork.world.entities.find((e) => e.h1?.aim)!.h1!
    a.aim = { x: 241, y: 600 }
    expect(fork.hash()).not.toBe(sim.hash())
    expect(w.entities.find((e) => e.h1?.aim)!.h1!.aim?.x).toBe(240)
    to(462, { 391: move(90) })
    expect([444, 462].every((t) => at(t).some((e) => e.t === 'enemyFire'))).toBe(true)
    const shots = w.entities.filter((e) => e.kind === 'bullet')
    expect(shots).toHaveLength(2)
    for (const b of shots) expect(b.vx / b.vy).toBeCloseTo(80 / 440)
    const { sim: seek } = jumpTo(rec.finish(sim), 391)
    while (seek.snapshot.tick < 462) seek.step(IDLE_INPUT)
    expect(seek.hash()).toBe(sim.hash())
  })
  for (const side of [-1, 1])
    it('disables exactly one battery ' + side, () => {
      const { to, w, at } = trial('h1-eclipse')
      to(9450, { 9380: move(side * 92, -288), 9450: release })
      const core = w.entities.find((e) => e.kind === 'core')!
      expect(core.h1!.side).toBe(-side)
      expect(core.hp).toBe(4)
      expect(w.kills).toBe(0)
      expect(w.coresBroken).toBe(1)
      expect(at(9450)).toContainEqual(expect.objectContaining({ t: 'coreBreak', shipDown: false }))
      expect(w.entities.filter((e) => e.kind === 'bullet').map((b) => b.owner)).toEqual([core.id, core.id])
      expect(w.cancels).toBe(side === 1 ? 1 : 2)
    })
  it('cancels a scheduled shot on the very tick of a kill', () => {
    const { to, at, w } = trial('h1-eclipse')
    to(9450, { 9397: move(92, -288), 9432: release })
    for (const t of [9432, 9450]) expect(at(t).some((e) => e.t === 'enemyFire')).toBe(false)
    expect(w.coresBroken).toBe(1)
  })
  it('pre-damages 2+2 and then settles 2+2 together, even with lethal main cannon damage pending', () => {
    const { to, w, at } = trial('h1-eclipse')
    to(9431, { 9361: move(-92, -288), 9379: move(184), 9396: release, 9415: move(-184) })
    expect(w.entities.filter((e) => e.kind === 'core').map((e) => e.hp)).toEqual([2, 2])
    w.entities.find((e) => e.kind === 'gunship')!.hp = 1
    Object.assign(w.tuning, { shotDamage: 1 })
    w.spawn('shot', 'plane', 240, 150)
    to(9432, { 9432: release })
    expect(at(9432).filter((e) => e.t === 'coreBreak')).toHaveLength(2)
    expect(at(9432).filter((e) => e.t === 'kill')).toHaveLength(1)
    expect(w.score).toBe(2800 + w.cancels * 10)
    expect(w.kills).toBe(1)
  })
  it('restores the sealed interval and resumes recording from a partial replay', () => {
    const { to, sim, w, rec } = trial('h1-sealed')
    to(9500, { 9361: move(-92, -288), 9396: release, 9397: move(184) })
    expect(w.player.lockTotal).toBe(0)
    const partial = rec.finish(sim)
    const resumed = jumpTo(partial, 9500 - 8999)
    to(9567)
    while (resumed.sim.snapshot.tick < sim.snapshot.tick) resumed.recorder.step(resumed.sim, IDLE_INPUT)
    expect(resumed.sim.hash()).toBe(sim.hash())
    expect(resumed.recorder.finish(resumed.sim)).toEqual(rec.finish(sim))
    expect(w.player.lockTotal).toBe(1)
  })
  it('withdrawal releases held locks and suppresses sampling', () => {
    const { to, w, at } = trial('h1-eclipse')
    to(10560, { 10538: move(-92, -288), 10560: release })
    expect(w.player.lockTotal).toBe(0)
    expect(at(10560).some((e) => e.t === 'lockLost')).toBe(true)
    expect(w.entities.some((e) => e.h1?.aim)).toBe(false)
    expect(w.coresBroken).toBe(0)
  })
})

describe('H1 normal play with bounded keyboard inputs', () => {
  for (const id of Object.keys(H1) as H1Id[])
    it(id + ' can finish at full hull', () => {
      const { replay } = fly(id)
      expect(replay.final.stats).toMatchObject({ result: 'won', hullLeft: 3 })
      expect(runReplay(replay)).toMatchObject({ ok: true, warnings: [] })
    })
  it('binds only the extra fragments to the linked variant', () => {
    const a = fly('h1-anchors').replay,
      b = fly('h1-score').replay
    expect(a.inputs).toBe(b.inputs)
    expect(a.final.stats!.cancels).toBe(12)
    expect(b.final.stats!.cancels).toBe(0)
    expect(a.final.stats!.score - b.final.stats!.score).toBe(120)
  })
  it('shows the cost of sealing with the same movement and attempts to fire', () => {
    const a = fly('h1-eclipse'),
      b = fly('h1-sealed')
    expect(a.replay.inputs).toBe(b.replay.inputs)
    const breaks = (events: SimEvent[]) => events.filter((e) => e.t === 'coreBreak').map((e) => e.tick + 8999)
    expect(breaks(a.events)).toEqual([9396, 9475])
    expect(breaks(b.events)).toEqual([9396, 9642])
  })
})

describe('H1 attribution on boundary ticks', () => {
  it('keeps the first shot and suppresses the second when Scribe dies between them', () => {
    const { to, w, at } = trial('h1-echo', 1)
    to(444)
    const emitter = w.entities.find((e) => e.h1?.role === 'scribe')!
    emitter.hp = 1
    w.spawn('shot', 'plane', emitter.x, emitter.y)
    to(462)
    expect(at(445).some((e) => e.t === 'kill' && e.id === emitter.id)).toBe(true)
    expect(at(462).some((e) => e.t === 'enemyFire')).toBe(false)
    expect(w.entities.filter((e) => e.owner === emitter.id)).toHaveLength(1)
  })
  it('a destroyed shutter leaves rounds in its group, not attached to its hull', () => {
    const { to, w } = trial('h1-anchors', 1)
    to(2838, { 2820: move(0, -155) })
    const bullets = w.entities.filter((e) => e.gateGroup === 1)
    expect(bullets.some((e) => !w.find(e.owner))).toBe(true)
    to(2839, { 2839: release })
    expect(w.cancels).toBe(bullets.length)
    expect(w.entities.some((e) => e.gateGroup === 1)).toBe(false)
  })
  it('the hull dies by cannon without a free second core or cancelling its rounds', () => {
    const { to, w, at } = trial('h1-eclipse', 1)
    to(9434, { 9361: move(-90, -288), 9396: release, 9397: move(180) })
    const ship = w.entities.find((e) => e.kind === 'gunship')!
    const gun = w.entities.find((e) => e.kind === 'core')!
    const before = w.score
    ship.hp = 1
    w.spawn('shot', 'plane', ship.x, ship.y)
    to(9435)
    expect(at(9435).some((e) => e.t === 'kill' && e.by === 'shot' && e.id === ship.id)).toBe(true)
    expect(w.score - before).toBe(600)
    expect(w.coresBroken).toBe(1)
    expect(w.find(gun.id)).toBeUndefined()
    expect(w.entities.some((e) => e.owner === gun.id)).toBe(true)
    expect(w.player.lockTotal).toBe(0)
  })
  it('applies damage before cleanup and grants no shards at the time limit', () => {
    const { to, w, at } = trial('h1-eclipse', 0, false)
    to(10799, { 9000: move(-210, -460) })
    expect(w.status).toBe('playing')
    const { x, y } = w.player
    for (const bx of [x, x + 50]) w.spawn('bullet', 'plane', bx, y).harmful = true
    to(10800)
    expect(at(10800).some((e) => e.t === 'playerHit')).toBe(true)
    expect(at(10800).some((e) => e.t === 'despawn' && e.reason === 'levelEnd')).toBe(true)
    expect(w.status).toBe('won')
    expect(w.shards).toBe(0)
  })
})

describe('h1.2 encounter timing', () => {
  it('nearby shutters and scribes keep firing at y=240', () => {
    const gates = trial('h1-gates')
    gates.to(1296, { 1080: move(0, -360) })
    expect(gates.events.filter((e) => e.t === 'enemyFire')).toHaveLength(5)
    const echo = trial('h1-echo')
    echo.to(462, { 1: move(0, -360) })
    expect(echo.events.filter((e) => e.t === 'enemyFire')).toHaveLength(2)
  })
  it('the decoy turns at the off-centre sample without following the player', () => {
    const { to, sim, w, rec } = trial('h1-echo')
    to(450, { 390: move(70, -150), 391: move(-110) })
    const fork = sim.clone()
    const copy = fork.world.entities.find((e) => e.h1?.lure)!.h1!
    expect(copy.lure!.x).toBeCloseTo(310)
    copy.lure = { ...copy.lure!, x: 200 }
    expect(fork.hash()).not.toBe(sim.hash())
    const glider = w.entities.find((e) => e.h1?.lure)!
    to(glider.h1!.warnAt)
    expect(glider.x).toBeCloseTo(310)
    expect(w.player.x).toBeCloseTo(200)
    const { sim: jump } = jumpTo(rec.finish(sim), 450)
    expect(jump.snapshot.entities.find((e) => e.h1?.lure)?.h1?.lure?.x).toBeCloseTo(310)
  })
  it('an intercepted Scribe leaves an ordinary glider', () => {
    const { to, w } = trial('h1-echo', 1)
    to(390)
    const scribe = w.entities.find((e) => e.h1?.role === 'scribe')!
    scribe.hp = 1
    w.spawn('shot', 'plane', scribe.x, scribe.y)
    to(440)
    expect(w.entities.find((e) => e.h1?.born === 440)?.h1?.lure).toBeUndefined()
  })
  it('replays a first revision header, seeks, and resumes without adopting new shot rules', () => {
    const init = { levelId: 'h1-echo', seed: 1, h1Revision: 'h1.1' } as const
    const sim = createLevelSim(init, getLevel(init.levelId))
    const rec = createRecorder(init)
    const inputs = runReplay(fly('h1-echo').replay).inputs
    for (const input of inputs) rec.step(sim, input)
    const old = rec.finish(sim)
    delete old.init.h1Revision
    expect(old.sim).toBe('h1.1')
    expect(old.final.hash).toBe(965699613)
    expect(runReplay(old)).toMatchObject({ ok: true, warnings: [] })
    const resumed = jumpTo(old, 450)
    for (const input of inputs.slice(450)) resumed.recorder.step(resumed.sim, input)
    expect(resumed.recorder.finish(resumed.sim).final).toEqual(old.final)
    expect(runReplay({ ...old, sim: 'h1.2' }).ok).toBe(false)
  })
})
