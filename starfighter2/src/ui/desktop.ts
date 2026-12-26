import { TICK_HZ, type EntityView, type InputIntent, type SimEvent, type SimSnapshot } from '../contract'
import { canDestroy } from '../engine/feedback'
import { t } from './i18n'

// Only the outcome of this tick can tell an empty press from a lock acquired and spent together.
export class DesktopFeedback {
  private until = 0
  private last = ''

  reset() {
    this.until = 0
    this.last = ''
  }

  advance(s: SimSnapshot, events: readonly SimEvent[], input: InputIntent) {
    if (s.player.lockTotal) {
      this.reset()
      return
    }
    const volley = events.find((event) => event.t === 'volley')
    if (volley) {
      let remaining = 0
      for (const event of events) {
        if (event.t === 'damage' && event.by === 'lock') remaining += event.hp
      }
      const brokeCore = events.some((event) => event.t === 'coreBreak')
      this.last = brokeCore ? t('coreBroken') : remaining ? t('hitRemaining', remaining) : t('salvoHit')
      this.until = s.tick + TICK_HZ
    } else if (input.fire === 'key') {
      this.last = t('noLock')
      this.until = s.tick + TICK_HZ
    }
  }

  describe(s: {
    tick: number
    player: Pick<SimSnapshot['player'], 'lockTotal' | 'lockCap'>
    entities: readonly Pick<EntityView, 'kind' | 'hp' | 'targetable' | 'locks'>[]
  }) {
    const { lockTotal, lockCap } = s.player
    if (!lockTotal) {
      const prompt = s.tick < this.until ? this.last : ''
      return { state: 'idle', status: prompt || t('aimIdle'), prompt }
    }
    let count = 0,
      ready = 0,
      core = false,
      missing = 0,
      name = ''
    for (const e of s.entities) {
      if (!e.targetable || !e.locks || e.hp <= 0) continue
      count++
      name = t(e.kind === 'core' ? 'target.core' : e.kind === 'turret' ? 'target.turret' : 'target.mine')
      if (canDestroy(e)) {
        ready++
        if (e.kind === 'core') core = true
      }
      missing += e.hp - e.locks
    }
    if (lockTotal >= lockCap) {
      return { state: 'full', status: t('fullAuto'), prompt: t('fullAuto') }
    }
    if (ready) {
      const status = core
        ? t('breakReady')
        : count === 1
          ? t('killReady', name)
          : t('killsReady', ready, count)
      return { state: 'ready', status, prompt: t('pressSpace', status) }
    }
    if (missing > lockCap - lockTotal) {
      const status = t('toFull', lockCap - lockTotal)
      return { state: 'building', status, prompt: t('keepAiming', status) }
    }
    const status = count === 1 ? t('targetNeeds', name, missing) : t('allNeed', missing)
    return { state: 'building', status, prompt: t('keepAiming', status) }
  }
}
