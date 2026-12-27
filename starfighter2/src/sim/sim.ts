import {
  type Catalog, type InputIntent, type ManualFire, type Sim, type SimDebug, type SimEvent, type SimInit,
  type SimMode, type SimSnapshot, type Tuning,
} from '../contract'
import { CATALOG } from './data/catalog'
import { LEVELS, type LevelDef } from './data/levels'
import { resolveTuning } from './data/tuning'
import { normalizeInput } from './input'
import { cleanupOffscreen, spawnFromSpec, updateEntities } from './systems/ai'
import { hazardsHitPlayer, shotsHitEnemies } from './systems/combat'
import { acquireLocks, resolveVolley } from './systems/lock'
import { updateWeapons } from './systems/upgrade'
import { updatePlayer } from './systems/player'
import { updatePrompts } from './systems/prompts'
import { isH1 } from './data/h1'
import { advanceEncounter, stopEncounter } from './h1'
import { isStage, STAGES_21, STAGES_22 } from './data/stages'
import { World } from './world'

export const SIM_VERSION = '0.5.0'
export function simulationVersion(level: SimInit['levelId'], revision?: SimInit['h1Revision'] | SimInit['h2Revision']) {
  if (isH1(level)) return revision === 'h1.1' ? revision : 'h1.2'
  switch (level) {
    case 'ice': case 'corona': return revision === 'h2.1' || revision === 'h2.2' ? revision : 'h2.3'
    case 'm1b': return SIM_VERSION
    case 'm1': return '0.4.1'
    case 'm0': case 'gunship-01': case 'stub-gunship-01': return '0.2.0'
    default: throw new Error('Unknown level: ' + (level satisfies never))
  }
}

const DEFAULT_MODE: SimMode = { volley: 'lift' }

/** 场景桩等特殊关卡用的钩子：在齐射判定前注入锁定或发射。 */
export interface SimScript {
  beforeVolley?(w: World): ManualFire | null
}

export class SimImpl implements Sim {
  readonly catalog: Catalog = CATALOG
  readonly tuning: Readonly<Tuning>
  readonly init: Readonly<SimInit>
  readonly world: World

  constructor(init: SimInit, level: LevelDef, private readonly script: SimScript = {}, world?: World) {
    this.init = Object.freeze({ ...init, mode: { ...DEFAULT_MODE, ...init.mode } })
    this.tuning = Object.freeze(resolveTuning(init.tuning))
    this.world = world ?? new World({ ...this.tuning }, level, this.init.mode!, init.seed)
    this.world.snapshot.levelId = init.levelId
    this.world.syncSnapshot()
  }

  /** 分支拷贝（搜索工具用，不属于公开接口）。拷贝后的事件队列为空。 */
  clone(): SimImpl {
    return new SimImpl(this.init, this.world.level, this.script, this.world.clone())
  }

  get snapshot(): SimSnapshot {
    return this.world.snapshot
  }

  /**
   * 逐帧顺序（docs/CONTRACTS.md §4）：
   *  1 输入 → 玩家移动、主炮   2 锁定获取   3 齐射结算（拆核 → 停火、清弹）
   *  4 关卡刷出   5 敌人开火与运动、跨层过渡   6 主炮 → 敌人   7 危险物 → 机心
   *  8 教学提示   9 离屏清理、关卡结束、写快照
   */
  step(raw: InputIntent) {
    const w = this.world
    if (w.status !== 'playing') return
    const input = normalizeInput(raw)
    w.tick++
    for (const e of w.entities) { e.px = e.x; e.py = e.y }
    const p = w.player
    p.px = p.x
    p.py = p.y
    w.scroll.far += w.tuning.scrollFar
    w.scroll.plane += w.tuning.scrollPlane
    w.scroll.below += w.tuning.scrollBelow

    updatePlayer(w, input)
    const encounter = w.level.h1
    if (encounter && w.tick + encounter.offset === 10560) stopEncounter(w)
    acquireLocks(w)
    const scripted = this.script.beforeVolley?.(w) ?? null
    resolveVolley(w, input.fire ?? scripted)
    while (w.cursor < w.level.spawns.length && w.level.spawns[w.cursor].tick <= w.tick) {
      spawnFromSpec(w, w.level.spawns[w.cursor++].spec)
    }
    if (encounter) advanceEncounter(w, encounter)
    updateEntities(w)
    shotsHitEnemies(w)
    hazardsHitPlayer(w)
    if (w.player.weaponLevel) updateWeapons(w)
    if (w.status === 'playing') {
      updatePrompts(w)
      cleanupOffscreen(w)
      if (w.tick >= w.level.length) {
        // 结束清场：剩余敌弹移除，不计碎晶。
        for (const e of w.entities) if (!e.dead && (e.kind === 'bullet' || e.kind === 'flak')) w.despawn(e, 'levelEnd')
        w.end('won')
      }
    }
    w.compact()
    w.syncSnapshot()
  }

  drainEvents(out: SimEvent[]) {
    const ev = this.world.events
    const n = ev.length
    for (let i = 0; i < n; i++) out.push(ev[i])
    ev.length = 0
    return n
  }

  hash() {
    return this.world.hash()
  }

  get debug(): SimDebug {
    const w = this.world
    const emitters: Array<{ owner: number; pattern: string; nextIn: number }> = []
    for (const e of w.entities) {
      if (e.dead || e.fireTimer < 0) continue
      const pattern = e.kind === 'gunship' ? 'fan'
        : e.kind === 'bastion' ? 'twin'
        : e.kind === 'manta' ? 'trident'
        : 'aimed'
      emitters.push({ owner: e.id, pattern, nextIn: e.fireTimer })
    }
    return {
      levelId: this.init.levelId,
      timelineCursor: w.cursor,
      timelineLength: w.level.h1?.entries.length ?? w.level.spawns.length,
      emitters,
    }
  }
}

export function createLevelSim(init: SimInit, level: LevelDef, script?: SimScript) {
  if (init.h2Revision !== undefined) {
    if (!isStage(init.levelId) || (init.h2Revision !== 'h2.1' && init.h2Revision !== 'h2.2')) throw Error('Invalid H2 revision')
    level = (init.h2Revision === 'h2.1' ? STAGES_21 : STAGES_22)[init.levelId]
  }
  if (init.h1Revision && !isH1(init.levelId)) throw Error('H1 revision outside H1')
  if (level.h1 && init.h1Revision === 'h1.1') {
    level = { ...level, h1: { ...level.h1, legacy: true } }
  }
  return new SimImpl(init, level, script)
}

export function getLevel(id: string): LevelDef {
  const level = LEVELS[id]
  if (!Object.hasOwn(LEVELS, id)) throw new Error(`Unknown level: ${id}`)
  return level
}
