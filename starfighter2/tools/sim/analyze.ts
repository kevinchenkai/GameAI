// 主动拆核统计：从回放重建每个供能器的「可锁 → 进圈 → 获锁 → 发射 → 结果」过程。
// 判定口径见 docs/design/m0.md §4（依据 Claude 第二轮评审 §3.4 与 Codex 回复 §1）。
import type { EntityId, Replay, SimEvent, VolleyCause } from '../../src/contract'
import { runReplay } from '../../src/sim'

export type Entry = 'overlap-at-start' | 'player-moved' | 'target-moved' | 'never'
export type Outcome = 'broken' | 'shot' | 'escaped' | 'unresolved'
export type Verdict = 'active' | 'passive' | 'uncertain' | 'not-broken'

export interface PathSample { tick: number; rx: number; ry: number; cx: number; cy: number; locks: number }

export interface CoreEngagement {
  /** 按出场顺序：1 = 第一艘炮舰。 */
  index: number
  core: EntityId
  ship: EntityId
  /** 供能器相对舰体的横向偏移（0 表示在中轴上）。 */
  offsetX: number
  targetableTick: number
  entry: Entry
  enterTick: number
  firstLockTick: number
  maxLocks: number
  outcome: Outcome
  outcomeTick: number
  breakCause: VolleyCause | null
  breakVolleyLocks: number
  /** 可锁期间玩家朝供能器一侧偏离舰体中轴的最大距离（供能器在中轴上时为 null）。 */
  maxLateralTowardCore: number | null
  verdict: Verdict
  /** 从可锁到首次获锁，每 6 tick 采样一次准星与供能器位置。 */
  path: PathSample[]
}

const MANUAL: VolleyCause[] = ['lift', 'mouse', 'key']
const WINDOW = 30

export function classify(entry: Entry, outcome: Outcome, cause: VolleyCause | null): Verdict {
  if (outcome !== 'broken') return 'not-broken'
  if (entry === 'player-moved' && cause && (MANUAL.includes(cause) || cause === 'full')) return 'active'
  if ((entry === 'target-moved' || entry === 'overlap-at-start') && cause && !MANUAL.includes(cause)) return 'passive'
  return 'uncertain'
}

interface Track {
  index: number
  core: EntityId
  ship: EntityId
  offsetX: number
  history: Array<{ tick: number; rx: number; ry: number; cx: number; cy: number; sx: number; px: number; locks: number; targetable: boolean }>
  targetableTick: number
  enterTick: number
  firstLockTick: number
  maxLocks: number
  outcome: Outcome
  outcomeTick: number
  breakCause: VolleyCause | null
  breakVolleyLocks: number
}

export function analyzeReplay(replay: Replay): CoreEngagement[] {
  const tracks = new Map<EntityId, Track>()
  const events: SimEvent[] = []
  let count = 0
  runReplay(replay, {
    onStep(sim) {
      events.length = 0
      sim.drainEvents(events)
      const s = sim.snapshot
      const r = s.player.reticle
      for (const e of s.entities) {
        if (e.kind !== 'core') continue
        let t = tracks.get(e.id)
        const ship = s.entities.find(x => x.id === e.parent)
        if (!t) {
          t = {
            index: ++count, core: e.id, ship: e.parent, offsetX: ship ? Math.round(e.x - ship.x) : 0, history: [],
            targetableTick: -1, enterTick: -1, firstLockTick: -1, maxLocks: 0,
            outcome: 'unresolved', outcomeTick: -1, breakCause: null, breakVolleyLocks: 0,
          }
          tracks.set(e.id, t)
        }
        t.history.push({ tick: s.tick, rx: r.x, ry: r.y, cx: e.x, cy: e.y, sx: ship?.x ?? e.x, px: s.player.x, locks: e.locks, targetable: e.targetable })
        if (e.targetable && t.targetableTick < 0) t.targetableTick = s.tick
        if (t.targetableTick >= 0 && t.enterTick < 0 && Math.hypot(e.x - r.x, e.y - r.y) <= r.r) t.enterTick = s.tick
        t.maxLocks = Math.max(t.maxLocks, e.locks)
      }
      for (const ev of events) {
        if (ev.t === 'lockGained') {
          const t = tracks.get(ev.target)
          if (t && t.firstLockTick < 0) t.firstLockTick = ev.tick
          if (t) t.maxLocks = Math.max(t.maxLocks, ev.targetLocks)
        } else if (ev.t === 'volley') {
          for (const h of ev.hits) {
            const t = tracks.get(h.id)
            if (t) { t.breakCause = ev.cause; t.breakVolleyLocks = ev.locks }
          }
        } else if (ev.t === 'coreBreak') {
          const t = tracks.get(ev.core)
          if (t) { t.outcome = 'broken'; t.outcomeTick = ev.tick }
        } else if (ev.t === 'kill' && ev.kind === 'gunship' && ev.by === 'shot') {
          for (const t of tracks.values()) if (t.ship === ev.id && t.outcome === 'unresolved') { t.outcome = 'shot'; t.outcomeTick = ev.tick }
        } else if (ev.t === 'despawn' && ev.kind === 'core' && ev.reason === 'offscreen') {
          const t = tracks.get(ev.id)
          if (t && t.outcome === 'unresolved') { t.outcome = 'escaped'; t.outcomeTick = ev.tick }
        }
      }
    },
  })

  return [...tracks.values()].map(t => {
    const at = (tick: number) => t.history.find(h => h.tick >= tick) ?? t.history[t.history.length - 1]
    let entry: Entry = 'never'
    if (t.enterTick >= 0) {
      if (t.enterTick === t.targetableTick) entry = 'overlap-at-start'
      else {
        const a = at(Math.max(t.history[0].tick, t.enterTick - WINDOW)), b = at(t.enterTick)
        const d0 = Math.hypot(a.cx - a.rx, a.cy - a.ry)
        const byPlayer = d0 - Math.hypot(a.cx - b.rx, a.cy - b.ry)
        const byTarget = d0 - Math.hypot(b.cx - a.rx, b.cy - a.ry)
        entry = byPlayer >= byTarget ? 'player-moved' : 'target-moved'
      }
    }
    // 不成功拆核时，统计窗口截止在结果发生或关卡结束。
    const end = t.outcomeTick >= 0 ? t.outcomeTick : Infinity
    let lateral: number | null = null
    if (t.offsetX !== 0) {
      const side = Math.sign(t.offsetX)
      for (const h of t.history) {
        if (!h.targetable || h.tick > end) continue
        lateral = Math.max(lateral ?? -Infinity, (h.px - h.sx) * side)
      }
      if (lateral !== null) lateral = Math.round(lateral)
    }
    const pathEnd = t.firstLockTick >= 0 ? t.firstLockTick : end
    const path = t.history
      .filter(h => h.targetable && h.tick <= pathEnd && (h.tick - t.targetableTick) % 6 === 0)
      .map(h => ({ tick: h.tick, rx: round1(h.rx), ry: round1(h.ry), cx: round1(h.cx), cy: round1(h.cy), locks: h.locks }))
    return {
      index: t.index, core: t.core, ship: t.ship, offsetX: t.offsetX,
      targetableTick: t.targetableTick, entry, enterTick: t.enterTick, firstLockTick: t.firstLockTick,
      maxLocks: t.maxLocks, outcome: t.outcome, outcomeTick: t.outcomeTick,
      breakCause: t.outcome === 'broken' ? t.breakCause : null,
      breakVolleyLocks: t.outcome === 'broken' ? t.breakVolleyLocks : 0,
      maxLateralTowardCore: lateral,
      verdict: classify(entry, t.outcome, t.outcome === 'broken' ? t.breakCause : null),
      path,
    }
  })
}

const round1 = (v: number) => Math.round(v * 10) / 10

export function formatEngagements(list: CoreEngagement[]): string {
  const s = (tick: number) => tick < 0 ? '—' : (tick / 60).toFixed(2) + 's'
  return list.map(c => [
    `  炮舰 #${c.index}（供能器偏移 ${c.offsetX}）：${c.verdict}`,
    `    可锁 ${s(c.targetableTick)} → 进圈 ${s(c.enterTick)}（${c.entry}）→ 首锁 ${s(c.firstLockTick)} → ${c.outcome} ${s(c.outcomeTick)}`,
    `    最多 ${c.maxLocks} 锁；拆核齐射 ${c.breakCause ?? '—'} ×${c.breakVolleyLocks}；朝供能器侧偏离中轴 ${c.maxLateralTowardCore ?? 'n/a'} px；轨迹采样 ${c.path.length} 点`,
  ].join('\n')).join('\n')
}
