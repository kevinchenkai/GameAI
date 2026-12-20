import type { SimInit } from '../contract'
import { GUNSHIP_01, defineLevel, sec } from './data/levels'
import { createLevelSim, type SimScript } from './sim'
import type { World } from './world'

/**
 * 场景桩 `stub-gunship-01`：供渲染、HUD、音效在真实玩法未完成前联调。
 * 用的是正式接口和正式实体行为，只有锁定与发射是脚本写死的：
 *   1 s 炮舰从远层入场 → 2.5 s 开火（前两轮带缺口）→ 5.0/5.15/5.3 s 供能器获得 3 锁
 *   → 5.45 s 浮雷经过时补第 4 锁 → 6.0 s 抬指齐射：拆核、清弹、碎晶计分 → 9 s 结束。
 * 玩家移动、主炮、射弹命中都是真实的；机体不会受伤。
 */
export const STUB_LEVEL = defineLevel('stub-gunship-01', 9, [
  { tick: sec(0.0), spec: { ...GUNSHIP_01, name: 'gunship-stub', x: 240, hp: 9999, firstFire: sec(1.5), tutorial: true } },
  { tick: sec(0.5), spec: { type: 'mine', x: 330, y: -10 } },
])

const LOCK_TICKS = [sec(5.0), sec(5.15), sec(5.3)]
const MINE_LOCK = sec(5.45)
const FIRE_TICK = sec(6.0) // 早于满锁自动发射（5.45 s + 0.8 s）

const script: SimScript = {
  beforeVolley(w: World) {
    const p = w.player
    const grant = (kind: 'core' | 'mine') => {
      const e = w.entities.find(x => !x.dead && x.kind === kind && x.targetable && x.locks < x.hp)
      if (!e || p.lockTotal >= p.lockCap) return
      if (e.locks === 0) p.lockList.push(e)
      e.locks++
      p.lockTotal++
      p.sinceNewLock = 0
      w.emit({ t: 'lockGained', tick: w.tick, x: e.x, y: e.y, target: e.id, targetLocks: e.locks, total: p.lockTotal })
    }
    if (LOCK_TICKS.includes(w.tick)) grant('core')
    if (w.tick === MINE_LOCK) grant('mine')
    return w.tick === FIRE_TICK ? 'lift' : null
  },
}

export function createStubSim(init: SimInit) {
  return createLevelSim({ ...init, mode: { volley: 'lift', ...init.mode, invincible: true } }, STUB_LEVEL, script)
}
