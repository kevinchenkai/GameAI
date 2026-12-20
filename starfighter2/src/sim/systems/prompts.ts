import type { World } from '../world'

const LIFT_TIMEOUT = 240
const CORE_TIMEOUT = 300

/** 第 10 步：教学提示。「锁住舰腹」优先于「抬指齐射」。 */
export function updatePrompts(w: World) {
  const ps = w.promptState
  let next = w.prompt

  // 锁住舰腹：教学炮舰的供能器首次可锁时出现；获锁、死亡或超时后消失。
  for (const e of w.entities) {
    if (e.dead || e.kind !== 'core' || !e.targetable || ps.coreHinted.has(e.id)) continue
    const ship = w.find(e.parent)
    if (ship?.behavior.type === 'gunship' && ship.behavior.spec.tutorial) {
      ps.coreHinted.add(e.id)
      next = 'lock-core:' + e.id
      ps.shownAt = w.tick
    }
  }
  if (next?.startsWith('lock-core:')) {
    const core = w.find(Number(next.slice(10)))
    if (!core || core.locks > 0 || w.tick - ps.shownAt >= CORE_TIMEOUT) next = null
  }

  // 抬指齐射：首次获锁且尚未齐射过时出现；首次齐射或超时后消失。
  const totalVolleys = Object.values(w.volleys).reduce((a, b) => a + b, 0)
  if (!ps.firstLockSeen && w.player.lockTotal > 0) {
    ps.firstLockSeen = true
    if (totalVolleys === 0 && next === null) { next = 'lift-to-fire'; ps.shownAt = w.tick }
  }
  if (next === 'lift-to-fire' && (totalVolleys > 0 || w.tick - ps.shownAt >= LIFT_TIMEOUT)) next = null

  const publicId = next?.startsWith('lock-core:') ? 'lock-core' : next
  const currentPublic = w.prompt?.startsWith('lock-core:') ? 'lock-core' : w.prompt
  w.prompt = next
  if (publicId !== currentPublic) {
    w.emit({ t: 'prompt', tick: w.tick, x: w.player.x, y: w.player.y, id: publicId })
  }
}
