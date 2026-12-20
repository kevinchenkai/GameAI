// 锁定玩法统计（只读，供 readability.ts 调用）：四锁与倍率、持锁期间炮舰开火、候选目标出现到松手、
// 已锁目标出圈后的保留与利用、超时齐射、蓄能期间拆核。口径见 docs/design/review-round-07.md §C。
import type { EntityKind, SimEvent, SimSnapshot } from '../../src/contract'

/** 与渲染端蓄能动画一致的窗口（tick），见 docs/CONTRACTS.md §7.1。 */
export const CHARGE_TICKS = 30

export interface LockVolley {
  tick: number
  cause: string
  locks: number
  targets: number
  /** 持锁窗口：第一把锁到发射。 */
  holdStart: number
  /** 最后一把锁到发射的 tick 数。 */
  sinceLastLock: number
  /** 发射时圈外的已锁目标数（准星取发射 tick，目标坐标取 volley.hits）。 */
  outsideAtRelease: number
  /** 持锁期间任一已锁目标连续在圈外的最长 tick 数。 */
  maxOutsideRun: number
  /** 有已锁目标出圈之后，又锁到了别的目标：真正利用了「锁定保留」。 */
  lockedAfterExit: boolean
  /** 持锁未满期间首次出现候选目标（可锁、尚未上锁的其他目标）的 tick 与当时最近距离。 */
  firstCandidate: { tick: number; dist: number } | null
  /** 最后一把锁那一 tick 的最近候选距离（准星中心到目标中心）。 */
  candidateAtLastLock: number | null
  /** 发射时已满锁（lockTotal 达到 lockCap）。 */
  full: boolean
  /** 发射那一 tick 的最近候选距离；满锁或没有候选时为 null。 */
  candidateAtRelease: number | null
  /** 持锁窗口内炮舰 enemyFire 的次数。 */
  shipFires: number
}

export interface CoreBreakRecord {
  tick: number
  ship: number
  /** 拆核前一 tick 快照里该舰的 fireIn（0.2.0 之前的数据也能重算，因为字段由当前模拟给出）。 */
  prevFireIn: number
  /** 前一 tick 处在蓄能窗口 [1, CHARGE_TICKS]：截断蓄能。 */
  inCharge: boolean
  cause: string | null
  locks: number
}

export interface LockPlayReport {
  volleys: LockVolley[]
  coreBreaks: CoreBreakRecord[]
  summary: {
    volleys: number
    fourLock: number
    /** 平均倍率 = 平均每次齐射锁数（击杀分按本次总锁数乘算）。 */
    meanMult: number
    multiTarget: number
    allInsideAtRelease: number
    usedRetention: number
    timeouts: number[]
    shipFiresWhileHolding: number
    /** 有候选目标时，从首次出现候选到发射的 tick 数（中位）。 */
    candidateToReleaseMedian: number | null
    chargeBreaks: number
  }
}

interface Target { id: number; kind: EntityKind; x: number; y: number; locks: number; hp: number }
interface Window {
  start: number
  lastLock: number
  outsideRun: Map<number, number>
  maxOutsideRun: number
  exited: boolean
  lockedAfterExit: boolean
  firstCandidate: { tick: number; dist: number } | null
  candidateAtLastLock: number | null
  shipFires: number
}

const median = (a: number[]) => {
  if (!a.length) return null
  const s = [...a].sort((x, y) => x - y)
  return s[Math.floor(s.length / 2)]
}

export function createLockPlayCollector() {
  const volleys: LockVolley[] = []
  const coreBreaks: CoreBreakRecord[] = []
  let shipFiresWhileHolding = 0
  let win: Window | null = null
  const prevFireIn = new Map<number, number>()
  const gunships = new Set<number>()

  function nearestCandidate(s: SimSnapshot): number | null {
    const p = s.player
    if (p.lockTotal >= p.lockCap) return null
    let best: number | null = null
    for (const e of s.entities) {
      if (!e.targetable || e.locks > 0 || e.hp <= 0) continue
      const d = Math.hypot(e.x - p.reticle.x, e.y - p.reticle.y)
      if (best === null || d < best) best = d
    }
    return best
  }

  /** 每 tick 调用一次：本 tick 的事件 + 本 tick 结束时的快照。 */
  function onTick(s: SimSnapshot, events: readonly SimEvent[]) {
    const p = s.player
    for (const e of events) {
      if (e.t === 'spawn' && e.kind === 'gunship') gunships.add(e.id)
      if (e.t === 'lockGained') {
        if (!win) {
          win = {
            start: e.tick, lastLock: e.tick, outsideRun: new Map(), maxOutsideRun: 0, exited: false,
            lockedAfterExit: false, firstCandidate: null, candidateAtLastLock: null, shipFires: 0,
          }
        }
        if (win.exited && e.targetLocks === 1) win.lockedAfterExit = true
        win.lastLock = e.tick
      } else if (e.t === 'enemyFire' && gunships.has(e.id) && win) {
        win.shipFires++
        shipFiresWhileHolding++
      } else if (e.t === 'volley') {
        const w: Window = win ?? {
          start: e.tick, lastLock: e.tick, outsideRun: new Map(), maxOutsideRun: 0, exited: false,
          lockedAfterExit: false, firstCandidate: null, candidateAtLastLock: null, shipFires: 0,
        }
        const outside = e.hits.filter(h => Math.hypot(h.x - p.reticle.x, h.y - p.reticle.y) > p.reticle.r).length
        volleys.push({
          tick: e.tick, cause: e.cause, locks: e.locks, targets: e.hits.length, holdStart: w.start,
          sinceLastLock: e.tick - w.lastLock, outsideAtRelease: outside, maxOutsideRun: w.maxOutsideRun,
          lockedAfterExit: w.lockedAfterExit, firstCandidate: w.firstCandidate,
          candidateAtLastLock: w.candidateAtLastLock,
          full: e.locks >= p.lockCap,
          candidateAtRelease: e.locks >= p.lockCap ? null : nearestCandidate(s), shipFires: w.shipFires,
        })
        win = null
      } else if (e.t === 'coreBreak') {
        const n = prevFireIn.get(e.ship) ?? -1
        const v = events.find((x): x is Extract<SimEvent, { t: 'volley' }> => x.t === 'volley')
        coreBreaks.push({
          tick: e.tick, ship: e.ship, prevFireIn: n, inCharge: n >= 1 && n <= CHARGE_TICKS,
          cause: v?.cause ?? null, locks: v?.locks ?? 0,
        })
      }
    }
    // 锁全部丢失（目标离场或死亡）而没有齐射：窗口作废。
    if (win && p.lockTotal === 0) win = null
    if (win) {
      const w = win
      if (p.lockTotal > 0 && events.some(e => e.t === 'lockGained' && e.tick === s.tick && e.total === p.lockTotal)) {
        w.candidateAtLastLock = nearestCandidate(s)
      }
      const cand = nearestCandidate(s)
      if (cand !== null && !w.firstCandidate) w.firstCandidate = { tick: s.tick, dist: cand }
      for (const e of s.entities as readonly Target[]) {
        if (e.locks <= 0) continue
        const out = Math.hypot(e.x - p.reticle.x, e.y - p.reticle.y) > p.reticle.r
        const run = out ? (w.outsideRun.get(e.id) ?? 0) + 1 : 0
        w.outsideRun.set(e.id, run)
        if (run > w.maxOutsideRun) w.maxOutsideRun = run
        if (out) w.exited = true
      }
    }
    prevFireIn.clear()
    for (const e of s.entities) if (e.kind === 'gunship') prevFireIn.set(e.id, e.fireIn)
  }

  function finish(): LockPlayReport {
    const waits = volleys.filter(v => v.firstCandidate).map(v => v.tick - v.firstCandidate!.tick)
    return {
      volleys,
      coreBreaks,
      summary: {
        volleys: volleys.length,
        fourLock: volleys.filter(v => v.locks >= 4).length,
        meanMult: volleys.length ? volleys.reduce((a, v) => a + v.locks, 0) / volleys.length : 0,
        multiTarget: volleys.filter(v => v.targets > 1).length,
        allInsideAtRelease: volleys.filter(v => v.outsideAtRelease === 0).length,
        usedRetention: volleys.filter(v => v.lockedAfterExit).length,
        timeouts: volleys.filter(v => v.cause === 'timeout').map(v => v.tick),
        shipFiresWhileHolding,
        candidateToReleaseMedian: median(waits),
        chargeBreaks: coreBreaks.filter(c => c.inCharge).length,
      },
    }
  }

  return { onTick, finish }
}
