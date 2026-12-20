import { IDLE_INPUT, type InputIntent, type SimEvent, type Tuning } from '../../src/contract'
import { GUNSHIP_01, defineLevel, type GunshipSpec } from '../../src/sim/data/levels'
import { createLevelSim, type SimImpl } from '../../src/sim/sim'
import { spawnFromSpec } from '../../src/sim/systems/ai'
import type { Entity } from '../../src/sim/world'

/** 空关卡（600 tick），便于手工摆放实体做规则测试。 */
export function emptySim(tuning?: Partial<Tuning>, lengthSec = 60): SimImpl {
  return createLevelSim({ seed: 7, levelId: 'gunship-01', tuning }, defineLevel('test', lengthSec, []))
}

/** 在 (x, y) 放一艘立即就位、不移动、不开火的炮舰，返回 [舰体, 供能器]。 */
export function placeGunship(sim: SimImpl, x: number, y: number, over: Partial<GunshipSpec> = {}): [Entity, Entity] {
  const spec: GunshipSpec = {
    ...GUNSHIP_01, name: 'test', x, y, hp: 9999, enterTicks: 0, advance: 0, swayAmp: 0,
    firstFire: 1e9, retreatAfter: 1e9, tutorial: false, ...over,
  }
  const ship = spawnFromSpec(sim.world, spec)
  const core = sim.world.entities.find(e => e.parent === ship.id)!
  return [ship, core]
}

/** 让准星中心正好盖住目标。 */
export function aimAt(sim: SimImpl, target: Entity) {
  const p = sim.world.player
  p.x = target.x
  p.y = target.y + sim.tuning.reticleOffset
}

/** 放一颗属于 owner 的静止敌弹。 */
export function placeBullet(sim: SimImpl, owner: Entity, x: number, y: number) {
  const b = sim.world.spawn('bullet', 'plane', x, y)
  b.owner = owner.id
  b.harmful = true
  b.behavior = { type: 'linear' }
  return b
}

export function steps(sim: SimImpl, n: number, input: InputIntent = IDLE_INPUT) {
  const events: SimEvent[] = []
  for (let i = 0; i < n; i++) { sim.step(input); sim.drainEvents(events) }
  return events
}

export function stepUntil(sim: SimImpl, pred: () => boolean, limit = 1000) {
  const events: SimEvent[] = []
  for (let i = 0; i < limit && !pred(); i++) { sim.step(IDLE_INPUT); sim.drainEvents(events) }
  if (!pred()) throw new Error('condition not reached')
  return events
}

export const ofType = <T extends SimEvent['t']>(events: SimEvent[], t: T) =>
  events.filter((e): e is Extract<SimEvent, { t: T }> => e.t === t)

export const fire = (src: 'lift' | 'mouse' | 'key' = 'lift'): InputIntent => ({ ...IDLE_INPUT, fire: src })
