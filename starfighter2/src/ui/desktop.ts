import { TICK_HZ, type EntityView, type InputIntent, type SimEvent, type SimSnapshot } from '../contract'
import { canDestroy } from '../engine/feedback'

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
      this.last = brokeCore ? '拆核成功' : remaining ? '已命中 · 还差 ' + remaining + ' 锁' : '齐射命中'
      this.until = s.tick + TICK_HZ
    } else if (input.fire === 'key') {
      this.last = '尚未锁定 · 主炮自动开火'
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
      return { state: 'idle', status: prompt || '准星扫过目标锁定', prompt }
    }
    let count = 0,
      ready = 0,
      core = false,
      missing = 0,
      name = ''
    for (const e of s.entities) {
      if (!e.targetable || !e.locks || e.hp <= 0) continue
      count++
      name = e.kind === 'core' ? '供能器' : e.kind === 'turret' ? '炮台' : '浮雷'
      if (canDestroy(e)) {
        ready++
        if (e.kind === 'core') core = true
      }
      missing += e.hp - e.locks
    }
    if (lockTotal >= lockCap) {
      return { state: 'full', status: '满锁 · 即将自动齐射', prompt: '满锁 · 即将自动齐射' }
    }
    if (ready) {
      const status = core
        ? '可拆核清弹'
        : count === 1
          ? name + '可击毁'
          : '可击毁 ' + ready + '/' + count + ' 个目标'
      return { state: 'ready', status, prompt: status + ' · 空格齐射' }
    }
    if (missing > lockCap - lockTotal) {
      const status = '距满锁还差 ' + (lockCap - lockTotal) + ' 锁'
      return { state: 'building', status, prompt: status + ' · 持续瞄准' }
    }
    const status = (count === 1 ? name : '全部击毁') + '还差 ' + missing + ' 锁'
    return { state: 'building', status, prompt: status + ' · 持续瞄准' }
  }
}
