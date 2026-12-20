import type { Sim, SimInit } from '../contract'
import { createLevelSim, getLevel } from './sim'
import { createStubSim } from './stub'

/** 唯一的模拟构造入口。levelId 'stub-gunship-01' 为场景桩，其余为真实关卡。 */
export function createSim(init: SimInit): Sim {
  if (init.levelId === 'stub-gunship-01') return createStubSim(init)
  return createLevelSim(init, getLevel(init.levelId))
}
