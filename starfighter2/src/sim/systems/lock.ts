import type { ManualFire, VolleyCause, VolleyHit } from '../../contract'
import { CATALOG } from '../data/catalog'
import { dist2 } from '../core/math'
import type { Entity, World } from '../world'

/** 第 2 步：准星与可锁目标的重叠计时。 */
export function acquireLocks(w: World) {
  const t = w.tuning, p = w.player
  const rx = p.x, ry = p.y - t.reticleOffset, r2 = t.reticleRadius * t.reticleRadius
  for (const e of w.entities) {
    if (e.dead || !e.targetable || e.band !== 'below') continue
    if (dist2(e.x, e.y, rx, ry) > r2 || e.locks >= e.hp || p.lockTotal >= p.lockCap) {
      e.lockTimer = 0
      continue
    }
    if (++e.lockTimer < t.lockTicks) continue
    e.lockTimer = 0
    if (e.locks === 0) p.lockList.push(e)
    e.locks++
    p.lockTotal++
    p.sinceNewLock = -1 // 下面统一 +1 后为 0
    w.emit({ t: 'lockGained', tick: w.tick, x: e.x, y: e.y, target: e.id, targetLocks: e.locks, total: p.lockTotal })
  }
  // 计时器在开始的那个 tick 为 0；-1 表示未在计时。
  if (p.lockTotal > 0) {
    p.sinceNewLock++
    p.sinceFirstLock++
    p.fullTimer = p.lockTotal >= p.lockCap ? p.fullTimer + 1 : -1
  } else {
    p.sinceNewLock = p.sinceFirstLock = p.fullTimer = -1
  }
}

/** 第 3 步：齐射判定与结算。手动 > full > timeout > auto，同 tick 只结算一次。 */
export function resolveVolley(w: World, manual: ManualFire | null) {
  const t = w.tuning, p = w.player
  if (p.lockTotal === 0) return
  let cause: VolleyCause | null = manual
  if (!cause && p.fullTimer >= t.fullAutoTicks) cause = 'full'
  if (!cause && p.sinceNewLock >= t.holdTimeoutTicks) cause = 'timeout'
  if (!cause && w.mode.volley === 'auto' && p.sinceFirstLock >= t.autoVolleyTicks) cause = 'auto'
  if (!cause) return

  const targets = p.lockList.slice()
  const hits: VolleyHit[] = []
  let n = 0
  for (const e of targets) {
    hits.push({ id: e.id, kind: e.kind, locks: e.locks, x: e.x, y: e.y })
    n += e.locks
  }
  w.volleys[cause]++
  w.emit({ t: 'volley', tick: w.tick, x: p.x, y: p.y, cause, locks: n, hits })
  p.lockList.length = 0
  p.lockTotal = 0
  p.sinceNewLock = p.sinceFirstLock = p.fullTimer = -1
  for (const e of targets) {
    const dmg = e.locks
    e.locks = 0
    e.lockTimer = 0
    if (e.dead) continue
    e.hp -= dmg
    e.hitFlash = 6
    if (e.flagship && e.hp > 0) e.coreHit = { tick: w.tick, amount: dmg }
    w.emit({ t: 'damage', tick: w.tick, x: e.x, y: e.y, id: e.id, amount: dmg, by: 'lock', hp: Math.max(0, e.hp) })
    if (e.hp <= 0) killByLock(w, e, n)
  }
}

function killByLock(w: World, e: Entity, mult: number) {
  if (e.kind === 'core') {
    breakCore(w, e, mult)
    return
  }
  const score = CATALOG.kinds[e.kind].score * mult
  w.score += score
  w.kills++
  w.emit({ t: 'kill', tick: w.tick, x: e.x, y: e.y, id: e.id, kind: e.kind, by: 'lock', score, mult })
  w.despawn(e, 'killed')
}

/** 拆核：摧毁母舰（立即停火），清除且只清除母舰发出的普通弹，计分。 */
export function breakCore(w: World, core: Entity, mult: number) {
  const ship = w.find(core.parent)
  const bonus = w.tuning.coreBonus
  w.score += bonus
  w.coresBroken++
  w.emit({ t: 'coreBreak', tick: w.tick, x: core.x, y: core.y, core: core.id, ship: ship?.id ?? 0, bonus })
  if (!ship) {
    w.despawn(core, 'killed')
    return
  }
  const score = CATALOG.kinds[ship.kind].score * mult
  w.score += score
  w.kills++
  w.emit({ t: 'kill', tick: w.tick, x: ship.x, y: ship.y, id: ship.id, kind: ship.kind, by: 'lock', score, mult })
  cancelBulletsOf(w, ship.id)
  w.despawn(ship, 'killed') // 级联移除供能器
}

export function cancelBulletsOf(w: World, owner: number) {
  const points: Array<{ x: number; y: number }> = []
  for (const b of w.entities) {
    if (b.dead || b.owner !== owner || (b.kind !== 'bullet' && b.kind !== 'flak')) continue
    points.push({ x: b.x, y: b.y })
    w.despawn(b, 'cancelled')
  }
  const shards = points.length
  if (shards === 0) return
  const score = shards * w.tuning.shardScore
  w.shards += shards
  w.cancels += shards
  w.score += score
  const at = points[0] ?? { x: w.player.x, y: w.player.y }
  w.emit({ t: 'cancel', tick: w.tick, x: at.x, y: at.y, owner, points, shards, score })
}
