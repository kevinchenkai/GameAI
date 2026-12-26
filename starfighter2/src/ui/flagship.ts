import { TICK_HZ, type EntityView, type SimSnapshot } from '../contract'
import { canDestroy } from '../engine/feedback'
import { DEFAULT_TUNING } from '../sim'
import { BEAM_TICKS } from '../engine/vfx'
import { t } from './i18n'

// Read only the current snapshot, including on the first frame after a replay seek.
export function flagshipPrompt(s: SimSnapshot, core: EntityView, touch: boolean, tuning = DEFAULT_TUNING) {
  const { lockTotal, lockCap, reticle } = s.player
  if (!core.targetable) return lockTotal ? '' : t('coreApproach')
  if (canDestroy(core)) return t(touch ? 'breakTouch' : 'breakKey')
  // The sight can still graze an off-screen socket. Already lethal locks remain spendable.
  const dx = Math.max(tuning.boundsLeft - core.x, core.x - tuning.boundsRight, 0)
  const y = core.y + tuning.reticleOffset
  const dy = Math.max(tuning.boundsTop - y, y - tuning.boundsBottom, 0)
  if (Math.hypot(dx, dy) > reticle.r) return ''
  if (lockTotal === lockCap) return core.locks ? t('coreFull') : ''
  const hit = core.coreHit
  if (hit && s.tick - hit.tick < BEAM_TICKS + TICK_HZ * 0.7) {
    if (s.tick - hit.tick < BEAM_TICKS) return t('salvoFlying')
    return t(core.hp === lockCap ? 'coreAgain' : 'coreMore', hit.amount, core.hp)
  }
  if (lockTotal && !core.locks) return ''
  const away = Math.hypot(core.x - reticle.x, core.y - reticle.y) > reticle.r
  const need = Math.min(lockCap - lockTotal, core.hp - core.locks)
  if (core.locks && away) return t('coreReturn', core.locks, need)
  if (core.hp <= lockCap) return t(need === core.hp - core.locks ? 'coreToBreak' : 'coreToFull', need)
  return core.locks ? t('coreFill', need) : t('coreStart')
}
