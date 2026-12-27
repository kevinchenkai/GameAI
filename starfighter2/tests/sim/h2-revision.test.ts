import { test, expect } from 'vitest'
import { IDLE_INPUT, type SimEvent } from '../../src/contract'
import { sampleStage } from '../../src/h1/stage-sample'
import { createSim, createRecorder, jumpTo, runReplay, validateReplay } from '../../src/sim'

for (const [levelId, hash] of [['ice', 503495028], ['corona', 1494614162]] as const) {
  test(levelId + ' H2.1 header, takeover and revision isolation', () => {
    const { inputs } = runReplay(sampleStage(levelId).replay)
    const old = createSim({ levelId, seed: 1, h2Revision: 'h2.1' })
    const rec = createRecorder(old.init)
    for (const input of inputs) rec.step(old, input)
    const archived = rec.finish(old)
    delete archived.init.h2Revision
    expect(archived.final.hash).toBe(hash)
    expect(archived.sim).toBe('h2.1')
    expect(runReplay(archived)).toMatchObject({ ok: true, warnings: [] })
    const { sim, recorder } = jumpTo(archived, 3650)
    for (const input of inputs.slice(3650)) recorder.step(sim, input)
    const branch = recorder.finish(sim)
    expect(branch.hashes).toEqual(archived.hashes)
    expect(branch.sim).toBe('h2.1')
    expect(runReplay(branch).ok).toBe(true)
    expect(validateReplay({ ...branch, sim: 'h2.2' })).not.toEqual([])
    expect(validateReplay({ ...branch, sim: 'h2.3' })).not.toEqual([])
  })
}
test('only the six lesson ships have armour and all six open at first fire', () => {
  const sim = createSim({ levelId: 'corona', seed: 1, mode: { volley: 'lift', invincible: true } })
  const events: SimEvent[] = []
  const armour = new Set<number>(), unarmoured = new Set<number>()
  const opened: number[] = []
  while (sim.snapshot.status === 'playing') {
    sim.step(IDLE_INPUT)
    events.length = 0
    sim.drainEvents(events)
    for (const e of sim.snapshot.entities) {
      const u = e.h1
      if (u?.role !== 'scribe' && u?.role !== 'chord') continue
      if (!u.sealedUntil) {
        unarmoured.add(u.born)
        if (e.trans === 1) expect(e.shootable).toBe(true)
        continue
      }
      armour.add(u.born)
      const tick = sim.snapshot.tick
      if (tick < u.sealedUntil && (e.shootable || e.hp < e.hpMax)) throw Error('Early damage ' + u.born)
      if (tick === u.sealedUntil) {
        expect(e.shootable).toBe(true)
        expect(tick - u.born).toBe(u.role === 'scribe' ? 114 : 120)
        expect(events.some(v => v.t === 'enemyFire' && v.id === e.id)).toBe(true)
        opened.push(u.born)
      }
    }
  }
  expect([...armour]).toEqual([330, 2160, 3600, 3890, 7220, 7642])
  expect(opened).toEqual([...armour])
  expect(unarmoured.size).toBe(37)
})

test('high passes announce for 54 ticks and moving out of the corner works', () => {
  for (const x of [22, 458]) {
    const sim = createSim({ levelId: 'ice', seed: 1, tuning: { spawnX: x, spawnY: 140 } })
    while (sim.snapshot.tick < 3740) sim.step(IDLE_INPUT)
    const u = sim.snapshot.entities.find(e => e.h1?.born === 3680)!.h1!
    expect(u.fireAt - u.warnAt).toBe(54)
    expect(sim.snapshot.player.hull).toBe(3)
    while (sim.snapshot.tick < 4000) sim.step({ ...IDLE_INPUT, axisY: sim.snapshot.player.y < 220 ? 1 : 0 })
    expect(sim.snapshot.player.hull).toBe(3)
    const still = createSim({ levelId: 'ice', seed: 1, tuning: { spawnX: x, spawnY: 140 } })
    while (still.snapshot.status === 'playing') still.step(IDLE_INPUT)
    expect(still.snapshot.status).toBe('lost')
  }
})
