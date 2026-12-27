import { roleScore } from '../h1'
import { CATALOG } from '../data/catalog'
import type { Entity, World } from '../world'

/** 第 7 步：主炮射弹 → 主平面敌人。已在第 3 步被拆核摧毁的炮舰已标记死亡，不会再计分。 */
export function shotsHitEnemies(w: World) {
  const list = w.entities
  for (const shot of list) {
    if (shot.dead || shot.kind !== 'shot') continue
    for (const e of list) {
      const shield = !e.shootable && (e.h1?.role === 'shutter' || ((e.h1?.role === 'scribe' || e.h1?.role === 'chord') && e.h1.sealedUntil > w.tick))
      if (e.dead || (!e.shootable && !shield) || e.band !== 'plane' || e.trans < 1) continue
      const rr = e.radius + shot.radius
      const dx = e.x - shot.x, dy = e.y - shot.y
      if (dx * dx + dy * dy >= rr * rr) continue
      w.despawn(shot, 'hit')
      if (shield) {
        e.hitFlash = 3
        break
      }
      const dmg = w.tuning.shotDamage
      e.hp -= dmg
      e.hitFlash = 3
      w.emit({ t: 'damage', tick: w.tick, x: shot.x, y: shot.y, id: e.id, amount: dmg, by: 'shot', hp: Math.max(0, e.hp) })
      if (e.hp <= 0) killByShot(w, e)
      break
    }
  }
}

function killByShot(w: World, e: Entity) {
  const score = e.h1 ? roleScore(e.h1.role) : CATALOG.kinds[e.kind].score
  w.score += score
  w.kills++
  w.emit({ t: 'kill', tick: w.tick, x: e.x, y: e.y, id: e.id, kind: e.kind, by: 'shot', score, mult: 1 })
  // 主炮击毁不清弹：已发出的子弹继续飞行。供能器随母舰级联移除并释放锁。
  w.despawn(e, 'killed')
}

/** 第 8 步：危险物 → 玩家机心。每 tick 至多受击一次。 */
export function hazardsHitPlayer(w: World) {
  const p = w.player
  if (p.invuln > 0 || w.mode.invincible) return
  for (const e of w.entities) {
    if (e.dead || !e.harmful || e.band !== 'plane' || e.trans < 1) continue
    const rr = e.radius + p.coreR
    const dx = e.x - p.x, dy = e.y - p.y
    if (dx * dx + dy * dy >= rr * rr) continue
    p.hull--
    p.invuln = w.tuning.invulnTicks
    w.hitsTaken++
    w.emit({ t: 'playerHit', tick: w.tick, x: p.x, y: p.y, hull: p.hull, by: e.id, ticksSinceRelease: p.sinceRelease })
    if (e.kind === 'bullet' || e.kind === 'flak') w.despawn(e, 'hit')
    if (p.hull <= 0) w.end('lost')
    return
  }
}
