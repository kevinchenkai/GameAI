import type { ManualFire } from './input'
import type { EntityId, EntityKind } from './snapshot'

/** 齐射触发来源：玩家主动三种 + 模拟产生三种。同 tick 多条件时按 手动 > full > timeout > auto 只结算一次。 */
export type VolleyCause = ManualFire | 'full' | 'timeout' | 'auto'

/** fizzle：浮升弹转实时离机心太近，无害消散（v0.2.0 新增）。 */
export type DespawnReason = 'offscreen' | 'killed' | 'hit' | 'cancelled' | 'levelEnd' | 'fizzle'

export interface VolleyHit { id: EntityId; kind: EntityKind; locks: number; x: number; y: number }

export interface RunStats {
  result: 'won' | 'lost'
  ticks: number
  score: number
  shards: number
  cancels: number
  coresBroken: number
  kills: number
  hullLeft: number
  hitsTaken: number
  volleys: Record<VolleyCause, number>
}

/** 每个事件都带发生 tick 与位置，实体移除后仍可播放反馈。 */
interface At { tick: number; x: number; y: number }

/**
 * 模拟 → 画面、音效与记录。
 *
 * 有效期：drainEvents() 交出的事件对象与其中的数组归调用方所有，模拟不会再修改，可以长期保留。
 * 同一 tick 内事件按发生顺序排列（与逐帧顺序一致，见 docs/CONTRACTS.md §4）。
 */
export type SimEvent =
  | At & { t: 'spawn'; id: EntityId; kind: EntityKind }
  | At & { t: 'despawn'; id: EntityId; kind: EntityKind; reason: DespawnReason }
  | At & { t: 'enemyFire'; id: EntityId; pattern: string; count: number }
  | At & { t: 'flakSolid'; id: EntityId }
  | At & { t: 'lockGained'; target: EntityId; targetLocks: number; total: number }
  | At & { t: 'lockLost'; target: EntityId; count: number }
  | At & { t: 'volley'; cause: VolleyCause; locks: number; hits: VolleyHit[] }
  | At & { t: 'damage'; id: EntityId; amount: number; by: 'shot' | 'lock'; hp: number }
  | At & { t: 'kill'; id: EntityId; kind: EntityKind; by: 'shot' | 'lock'; score: number; mult: number }
  | At & { t: 'coreBreak'; core: EntityId; ship: EntityId; bonus: number; shipDown?: boolean }
  | At & { t: 'cancel'; owner: EntityId; points: Array<{ x: number; y: number }>; shards: number; score: number }
  | At & { t: 'playerHit'; hull: number; by: EntityId; ticksSinceRelease: number }
  | At & { t: 'prompt'; id: string | null }
  | At & { t: 'end'; result: 'won' | 'lost'; stats: RunStats }

export type SimEventType = SimEvent['t']
