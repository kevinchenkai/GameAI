import {
  CONTRACT_VERSION, H1_CONTRACT, H2_CONTRACT, HASH_INTERVAL, MAX_REPLAY_TICKS, type InputIntent, type Replay, type ReplayCheck,
  type ReplayMeta, type ReplayMismatch, type RunStats, type Sim, type SimInit,
} from '../../contract'
import { isStage } from '../data/stages'
import { isH1 } from '../data/h1'
import { normalizeInput } from '../input'
import { LEVELS } from '../data/levels'
import { DEFAULT_TUNING } from '../data/tuning'
import { simulationVersion } from '../sim'
import { createSim } from '../create'
import { countInputTicks, decodeInputs, encodeInputs } from './codec'

/**
 * 与当前实现逐位兼容的旧版本：这些版本录制的回放在当前版本下哈希完全一致，不再提示版本不同。
 * 只有回归测试证明兼容后才能加入（tests/sim/replay.test.ts 用 public/replays/i1.json 验证 0.1.0）。
 */
const COMPATIBLE_CONTRACTS = ['0.1.0', '0.2.0', '0.3.0', '0.4.0', '0.5.0', CONTRACT_VERSION]

export class ReplayFormatError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ReplayFormatError'
  }
}

/**
 * 录制：用 recorder.step(sim, input) 代替 sim.step(input)。
 * 结束后（或任何时候）调用 finish(sim) 得到可导出的 Replay。
 */
export class ReplayRecorder {
  private readonly inputs: InputIntent[] = []
  private readonly hashes: number[] = []

  constructor(readonly init: SimInit, readonly meta: ReplayMeta = {}) {}

  /** 已录入的 tick 数。 */
  get ticks() {
    return this.inputs.length
  }

  step(sim: Sim, input: InputIntent) {
    if (sim.snapshot.status !== 'playing') return
    const normalized = normalizeInput(input)
    this.inputs.push(normalized)
    sim.step(normalized)
    if (sim.snapshot.tick % HASH_INTERVAL === 0) this.hashes[sim.snapshot.tick / HASH_INTERVAL - 1] = sim.hash()
  }

  finish(sim: Sim): Replay {
    const s = sim.snapshot
    return {
      format: 'sf2-replay',
      version: 1,
      contract: isStage(this.init.levelId) ? H2_CONTRACT : isH1(this.init.levelId) ? H1_CONTRACT : CONTRACT_VERSION,
      sim: simulationVersion(this.init.levelId, this.init.h2Revision ?? this.init.h1Revision),
      init: JSON.parse(JSON.stringify(this.init)) as SimInit,
      ticks: this.inputs.length,
      inputs: encodeInputs(this.inputs),
      hashes: this.hashes.slice(),
      final: { tick: s.tick, hash: sim.hash(), status: s.status, stats: s.result ? { ...s.result, volleys: { ...s.result.volleys } } : null },
      meta: { ...this.meta },
    }
  }
}

export function createRecorder(init: SimInit, meta?: ReplayMeta) {
  return new ReplayRecorder(init, meta)
}

const hasKey=(obj:object,k:string)=>Object.prototype.hasOwnProperty.call(obj,k)
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isU32 = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 0xffffffff

/**
 * 结构校验（不重放、不展开输入）。返回问题列表，空数组表示通过。
 * 用户导入的文件先过这一步，再交给 runReplay。
 */
export function validateReplay(data: unknown): string[] {
  const errors: string[] = []
  if (!isObj(data)) return ['不是 JSON 对象']
  const r = data as Partial<Replay> & Record<string, unknown>
  if (r.format !== 'sf2-replay' || r.version !== 1) errors.push('format/version 不是 sf2-replay v1')
  const ticks = r.ticks
  if (!Number.isSafeInteger(ticks) || (ticks as number) < 0 || (ticks as number) > MAX_REPLAY_TICKS) {
    errors.push(`ticks 必须是 0–${MAX_REPLAY_TICKS} 的整数`)
  }
  const init = r.init
  if (!isObj(init)) errors.push('缺少 init')
  else {
    if (isStage(init.levelId)) {
      if (r.contract !== H2_CONTRACT || (r.sim !== 'h2.1' && r.sim !== 'h2.2' && r.sim !== simulationVersion(init.levelId)) ||
        init.h1Revision !== undefined ||
        (init.h2Revision !== undefined && ((init.h2Revision !== 'h2.1' && init.h2Revision !== 'h2.2') || init.h2Revision !== r.sim)))
        errors.push('H2 回放版本不匹配')
    } else if (r.contract === H2_CONTRACT || r.sim === 'h2.1' || r.sim === 'h2.2' || r.sim === 'h2.3' || init.h2Revision !== undefined) errors.push('H2 关卡不匹配')
    else if (isH1(init.levelId)) {
      if (r.contract !== H1_CONTRACT || (r.sim !== 'h1.1' && r.sim !== simulationVersion(init.levelId)) ||
        (init.h1Revision !== undefined && (init.h1Revision !== 'h1.1' || init.h1Revision !== r.sim))) {
        errors.push('H1 回放版本不匹配')
      }
    }
    if (!Number.isFinite(init.seed)) errors.push('init.seed 不是有限数')
    if (init.levelId !== 'stub-gunship-01' && !(typeof init.levelId === 'string' && hasKey(LEVELS, init.levelId))) {
      errors.push(`未知关卡 ${String(init.levelId)}`)
    }
    if (init.mode !== undefined) {
      if (!isObj(init.mode) || (init.mode.volley !== 'lift' && init.mode.volley !== 'auto')) errors.push('init.mode 无效')
    }
    if (init.tuning !== undefined) {
      if (!isObj(init.tuning)) errors.push('init.tuning 无效')
      else for (const [k, v] of Object.entries(init.tuning)) {
        if (!hasKey(DEFAULT_TUNING, k) || typeof v !== 'number' || !Number.isFinite(v)) errors.push(`init.tuning.${k} 无效`)
      }
      const cap = isObj(init.tuning) ? init.tuning.lockCap : undefined
      if (cap !== undefined && (!Number.isInteger(cap) || (cap as number) < 1 || (cap as number) > 64)) errors.push('init.tuning.lockCap 须为 1–64 的整数')
    }
  }
  if (typeof r.inputs !== 'string') errors.push('缺少 inputs')
  else if (Number.isSafeInteger(ticks)) {
    try {
      const n = countInputTicks(r.inputs, MAX_REPLAY_TICKS)
      if (n !== ticks) errors.push(`inputs 展开长度 ${n} ≠ ticks ${ticks}`)
    } catch (e) {
      errors.push(`inputs 无法解码：${(e as Error).message}`)
    }
  }
  if (!Array.isArray(r.hashes) || !r.hashes.every(isU32)) errors.push('hashes 必须是 32 位无符号整数数组')
  else if (Number.isSafeInteger(ticks) && r.hashes.length !== Math.floor((ticks as number) / HASH_INTERVAL)) {
    errors.push(`hashes 数量 ${r.hashes.length} ≠ floor(ticks/${HASH_INTERVAL})`)
  }
  const f = r.final
  if (!isObj(f)) errors.push('缺少 final')
  else {
    if (f.tick !== ticks) errors.push('final.tick ≠ ticks')
    if (!isU32(f.hash)) errors.push('final.hash 无效')
    if (f.status !== 'playing' && f.status !== 'won' && f.status !== 'lost') errors.push('final.status 无效')
    if (f.status === 'playing' ? f.stats !== null : !isObj(f.stats)) errors.push('final.stats 与 final.status 不符')
  }
  if (r.meta !== undefined && !isObj(r.meta)) errors.push('meta 无效')
  return errors
}

function sameStats(a: RunStats | null, b: RunStats | null): boolean {
  if (a === null || b === null) return a === b
  const keys = Object.keys(a) as Array<keyof RunStats>
  if (keys.length !== Object.keys(b).length) return false
  return keys.every(k => {
    if (k === 'volleys') {
      const va = a.volleys, vb = b.volleys
      return isObj(vb) && Object.keys(va).length === Object.keys(vb).length
        && (Object.keys(va) as Array<keyof RunStats['volleys']>).every(c => va[c] === vb[c])
    }
    return a[k] === b[k]
  })
}

// The first H1 files carried the revision only in the header. Keep their original timings on takeover.
function replayInit(replay: Replay): SimInit {
  if (isStage(replay.init.levelId) && (replay.sim === 'h2.1' || replay.sim === 'h2.2')) return { ...replay.init, h2Revision: replay.sim }
  return isH1(replay.init.levelId) && replay.sim === 'h1.1'
    ? { ...replay.init, h1Revision: 'h1.1' }
    : replay.init
}

export interface RunReplayOptions {
  /** 只重放到该 tick（调试跳转）。默认重放全部输入。 */
  untilTick?: number
  /** 每步之后回调。 */
  onStep?: (sim: Sim) => void
}

export interface RunReplayResult extends ReplayCheck {
  sim: Sim
  inputs: InputIntent[]
}

/**
 * 从 init + inputs 重放，逐 HASH_INTERVAL 比对哈希；完整重放时再比对最终 tick、哈希、状态和结算字段。
 * 结构不合法时抛出 ReplayFormatError（不会展开超长输入）。浏览器与 Node 共用。
 */
export function runReplay(replay: Replay, opts: RunReplayOptions = {}): RunReplayResult {
  const structural = validateReplay(replay)
  if (structural.length) throw new ReplayFormatError(structural.join('；'))
  const warnings: string[] = []
  if (!isStage(replay.init.levelId) && !isH1(replay.init.levelId) && !COMPATIBLE_CONTRACTS.includes(replay.contract)) warnings.push(`contract ${replay.contract} ≠ ${CONTRACT_VERSION}`)
  const init = replayInit(replay)
  const version = simulationVersion(init.levelId, init.h2Revision ?? init.h1Revision)
  if (replay.sim !== version && !(version === '0.2.0' && replay.sim === '0.1.0'))
    warnings.push(`sim ${replay.sim} ≠ ${version}`)
  const inputs = decodeInputs(replay.inputs, MAX_REPLAY_TICKS)
  const sim = createSim(init)
  const until = Math.min(inputs.length, opts.untilTick ?? inputs.length)
  const mismatches: ReplayMismatch[] = []
  for (let i = 0; i < until; i++) {
    sim.step(inputs[i])
    opts.onStep?.(sim)
    const tick = sim.snapshot.tick
    if (tick % HASH_INTERVAL === 0) {
      const expected = replay.hashes[tick / HASH_INTERVAL - 1]
      const actual = sim.hash()
      if (actual !== expected) mismatches.push({ tick, expected, actual })
    }
    if (sim.snapshot.status !== 'playing') break
  }
  const errors: string[] = []
  const complete = until === inputs.length
  if (complete) {
    const s = sim.snapshot
    if (s.tick !== replay.final.tick) errors.push(`结束 tick ${s.tick} ≠ ${replay.final.tick}`)
    if (sim.hash() !== replay.final.hash) errors.push('最终哈希不一致')
    if (s.status !== replay.final.status) errors.push(`状态 ${s.status} ≠ ${replay.final.status}`)
    if (!sameStats(s.result, replay.final.stats)) errors.push('结算字段不一致')
  }
  const finalOk = errors.length === 0
  return { ok: mismatches.length === 0 && finalOk, errors, warnings, mismatches, finalOk, sim, inputs }
}

/** 调试跳转：从种子与输入重放到 tick，返回可继续游玩的模拟，以及已录入这段前缀的接续录制器。 */
export function jumpTo(replay: Replay, tick: number) {
  const structural = validateReplay(replay)
  if (structural.length) throw new ReplayFormatError(structural.join('；'))
  const inputs = decodeInputs(replay.inputs, MAX_REPLAY_TICKS)
  const init = replayInit(replay)
  const sim = createSim(init)
  const recorder = createRecorder(init, replay.meta)
  const n = Math.min(tick, inputs.length)
  for (let i = 0; i < n && sim.snapshot.status === 'playing'; i++) recorder.step(sim, inputs[i])
  return { sim, recorder }
}
