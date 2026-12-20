import { DRAG_UNIT, IDLE_INPUT, type Replay, type SimEvent } from '../../src/contract'
import { jumpTo } from '../../src/sim'

// Retain round eight through the fifth turret's first shot. Approach from below so
// the second lock falls exactly N ticks after the flak goes solid. Only inputs vary.
export const phases = [0, 8, 17, 25] as const
export const solidTick = 2843
export function phaseReplay(round8: Replay, phase: (typeof phases)[number]) {
  const { sim, recorder } = jumpTo(round8, solidTick - 36)
  const turret = sim.snapshot.entities.find((e) => e.kind === 'turret' && e.x === 380)
  if (!turret) throw Error('Missing fifth turret')
  const id = turret.id
  const lethal = solidTick + phase
  const { reticleOffset, reticleRadius, dragSensitivity, lockTicks } = sim.tuning
  const events: SimEvent[] = []
  const start = lethal - 2 * lockTicks + 1
  let solid = -1,
    ready = -1
  for (let tick = sim.snapshot.tick + 1; tick <= lethal + 6; tick++) {
    const s = sim.snapshot
    const target = s.entities.find((e) => e.id === id)!
    const y = target.y + reticleOffset + (tick < start ? reticleRadius + 12 : reticleRadius - 12)
    const unit = DRAG_UNIT / dragSensitivity
    recorder.step(sim, {
      ...IDLE_INPUT,
      pointerDown: true,
      dragDx: Math.round((target.x - s.player.x) * unit),
      dragDy: Math.round((y - s.player.y) * unit),
    })
    events.length = 0
    sim.drainEvents(events)
    for (const e of events) {
      if (e.t === 'flakSolid' && sim.snapshot.entities.some((o) => o.id === e.id && o.owner === id))
        solid = e.tick
      if (e.t === 'lockGained' && e.target === id && e.targetLocks === 2) ready = e.tick
    }
  }
  if (solid !== solidTick || ready !== lethal)
    throw Error('Phase mismatch ' + phase + ' at ' + solid + '/' + ready)
  return recorder.finish(sim)
}
