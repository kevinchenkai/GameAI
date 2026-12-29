import type { RunStats } from './events'
import type { SimInit } from './sim'

export interface ReplayMeta {
  device?: string
  ua?: string
  startedAt?: string
  /** Original recorder, independent of the replay viewer and simulation version. */
  h5Version?: string
  build?: string
  note?: string
  /** 玩家或机器人标识。 */
  pilot?: string
}

/**
 * 回放文件（JSON）。编码与解码只用 src/sim/replay 的一份实现，浏览器与 Node 共用。
 * 调试跳转也从 init + inputs 重放到目标 tick，不能只改时钟。
 */
export interface Replay {
  format: 'sf2-replay'
  version: 1
  contract: string
  sim: string
  init: SimInit
  /** 录入的 tick 数。 */
  ticks: number
  /** InputIntent 序列的游程编码，见 docs/CONTRACTS.md §6。 */
  inputs: string
  /** 每 HASH_INTERVAL tick 一个状态哈希，第 i 项对应 tick = (i+1)·HASH_INTERVAL。 */
  hashes: number[]
  final: { tick: number; hash: number; status: 'playing' | 'won' | 'lost'; stats: RunStats | null }
  meta: ReplayMeta
}

export interface ReplayMismatch { tick: number; expected: number; actual: number }

export interface ReplayCheck {
  ok: boolean
  /** 结构或结算字段不符的说明（v0.2.0 新增）。结构错误在重放前直接抛出 ReplayFormatError。 */
  errors: string[]
  /** 版本不一致时给出提示，但仍会尝试重放。 */
  warnings: string[]
  mismatches: ReplayMismatch[]
  finalOk: boolean
}
