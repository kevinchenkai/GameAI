import { TICK_HZ, type EntityView, type SimSnapshot } from '../contract'
import { canDestroy } from '../engine/feedback'
import { DEFAULT_TUNING } from '../sim'
import { BEAM_TICKS } from '../engine/vfx'

// Read only the current snapshot, including on the first frame after a replay seek.
export function flagshipPrompt(s: SimSnapshot, core: EntityView, touch: boolean, tuning = DEFAULT_TUNING) {
  const { lockTotal, lockCap, reticle } = s.player
  if (!core.targetable) return lockTotal ? '' : '旗舰接近 · 锁定左舷核心'
  if (canDestroy(core)) return (touch ? '抬指' : '空格') + '齐射 · 拆核清弹'
  // The sight can still graze an off-screen socket. Already lethal locks remain spendable.
  const dx = Math.max(tuning.boundsLeft - core.x, core.x - tuning.boundsRight, 0)
  const y = core.y + tuning.reticleOffset
  const dy = Math.max(tuning.boundsTop - y, y - tuning.boundsBottom, 0)
  if (Math.hypot(dx, dy) > reticle.r) return ''
  if (lockTotal === lockCap) return core.locks ? '满锁 · 本轮伤核，不清弹' : ''
  const hit = core.coreHit
  if (hit && s.tick - hit.tick < BEAM_TICKS + TICK_HZ * 0.7) {
    if (s.tick - hit.tick < BEAM_TICKS) return '齐射中'
    return (
      '命中 −' + hit.amount + ' · 剩 ' + core.hp + (core.hp === lockCap ? ' 血，再来一轮' : ' 血，继续锁定')
    )
  }
  if (lockTotal && !core.locks) return ''
  const away = Math.hypot(core.x - reticle.x, core.y - reticle.y) > reticle.r
  const need = Math.min(lockCap - lockTotal, core.hp - core.locks)
  if (core.locks && away) return '已保留 ' + core.locks + ' 锁 · 回扫补 ' + need + ' 锁'
  if (core.hp <= lockCap)
    return '再锁 ' + need + ' 格' + (need === core.hp - core.locks ? '即可拆核' : '满锁')
  return core.locks ? '还差 ' + need + ' 锁满格 · 攻击核心' : '左舷核心 · 先攒满一轮'
}
