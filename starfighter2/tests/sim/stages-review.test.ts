// 第二、三关 H1 独立复核的固定用例，数据口径见 docs/design/review-h1-opus.md。
// h1.2 将 Opus 复核发现的 4 个反例转为常规回归。
import { describe, expect, it } from 'vitest'
import { H1 } from '../../src/sim'
import {
  blind, boardedWarnings, both, breaks, CLIPS, comeback, crossing, cut, drive, early, fires, go, GUN, HANDS,
  lure, nextRound, PLOW, reader, replayOn, run, shipKill, spans, split, still, sweep, twin, verify,
} from '../../tools/sim/stages-review'

const NOLOCK = { lockTicks: 1e9 }

describe('两排换线', () => {
  it('几何与实跑一致：共同站位 182 个，最宽 19，出生点中弹，一级主炮删不掉教学排', { timeout: 20000 }, () => {
    const joint = both()
    expect(joint).toHaveLength(182)
    expect(Math.max(...spans(joint).map(([a, b]) => b - a + 1))).toBe(19)
    for (const y of [300, 600]) {
      const r = sweep(y, 1)
      expect(r.safe).toEqual(joint)
      expect(r.safe).not.toContain(240)
      expect(r.early).toEqual([])
    }
  })
  it('156→240 的无伤出发窗在 y=600 是 t1342–1437，两端各差一拍就中弹', () => {
    expect([1341, 1342, 1437, 1438].map(t => crossing(600, t))).toEqual([1, 0, 0, 1])
  })
  it('延迟 24 拍、手抖 ±16 的代理看预告能穿过两排', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) for (const y of [300, 600]) {
      expect(run('h1-gates', reader({ ...HANDS['延迟24 手抖±16'], seed, y }), { tuning: NOLOCK, until: 1500 }).hits).toBe(0)
    }
  })
})

describe('冰锚', () => {
  it('补射前一拍、同拍、后一拍拆 A：只清 A 组弹，A 组不再开火，B 组照常', () => {
    for (const at of [2867, 2868, 2869]) {
      const r = cut('h1-anchors', 1, at)
      expect(r.broke).toBe(true)
      expect(r.cancels).toBe(r.flying.own)
      expect(r.after.filter(([, x]) => x === 240)).toEqual([])
      expect(r.after.filter(([t, x]) => t === 2964 && [156, 324].includes(x))).toHaveLength(2)
    }
  })
  it('得分锚同一时刻拆除，不清弹也不停火', () => {
    const r = cut('h1-score', 1, 2860)
    expect(r).toMatchObject({ broke: true, cancels: 0 })
    expect(r.after.filter(([t]) => t === 2868)).toHaveLength(3)
  })
  it('早拆的余量：正下方 15 拍反应刚好来得及，24 拍来不及，站到弹缝里都来得及', () => {
    expect(early('h1-anchors', 455, 15)).toMatchObject({ hits: 0, volley: 2853, cancels: 9 })
    expect(early('h1-anchors', 455, 24).hits).toBe(1)
    expect(early('h1-anchors', 455, 24, 252).hits).toBe(0)
  })
  it('同一段输入，联动版不受伤，得分版多挨一发', () => {
    const a = run('h1-anchors', drive({ style: 'snap' })), b = replayOn(a, 'h1-score')
    expect([a.hits, b.hits]).toEqual([0, 1])
    expect(b.replay.inputs).toBe(a.replay.inputs)
  })
})

describe('破冰犁', () => {
  it('十二排按表开火，三条路线都能走完', () => {
    const ref = run('h1-breaker', still, { invincible: true, tuning: { shotDamage: 0, ...NOLOCK } })
    expect([...new Set(fires(ref).filter(e => e.at >= 9312).map(e => e.at))]).toEqual(PLOW)
    expect(shipKill(ref)).toBeUndefined()
    expect(ref.sim.snapshot.status).toBe('won')
    const lock = shipKill(run('h1-breaker', drive({ style: 'snap' }))), gun = shipKill(run('h1-breaker', drive({ style: 'gun' }), { tuning: NOLOCK }))
    expect(lock).toMatchObject({ by: 'lock' })
    expect(gun).toMatchObject({ by: 'shot' })
    expect(lock!.at).toBeGreaterThan(PLOW[1])
  })
  it('每段预告都对应一次开火（t10554–10559 预告的 t10608 不会来）', () => {
    for (const [, last] of boardedWarnings('h1-breaker', 'breaker')) expect(PLOW).toContain(last + 1)
  })
})

describe('旗舰没有贴脸死角', () => {
  for (const id of ['h1-breaker', 'h1-eclipse'] as const) {
    it(`${id}：从 (240,600) 飞到 (240,240) 后不动，不能毫发无伤地用主炮打掉旗舰`, () => {
      const r = run(id, (t, s) => go(s, 240, t < 9230 ? 600 : 240))
      expect(shipKill(r)?.by === 'shot' && !r.hits && !fires(r).some(e => e.y === 180)).toBe(false)
    })
  }
})

describe('录针', () => {
  it('在 y=600 提前回到旧位置，T+184 前吃首发，T+202 前吃补弹，之后安全', () => {
    expect([184, 185, 202, 203].map(back => comeback(600, back)?.which ?? 0)).toEqual([1, 2, 2, 0])
  })
  it('引诱镜鳐的射击位置与旧弹道有重叠', { timeout: 20000 }, () => {
    expect(lure(600).overlap.length).toBeGreaterThan(0)
  })
})

describe('冕蚀', () => {
  const samples = [9403, 9420, 9431, 9432, 9433, 9449, 9450, 9451, 9539, 9540, 9541, 9557, 9558, 9559]
  for (const id of ['h1-eclipse', 'h1-sealed'] as const) for (const side of [-1, 1] as const) {
    it(`${id} 先拆${side < 0 ? '左' : '右'}：只停一侧、只清本侧弹，闭甲到该侧空过一轮`, { timeout: 20000 }, () => {
      for (const at of samples) {
        const x = split(id, side, at)
        expect(x.breaks).toEqual([{ at, side, down: false }])
        expect(x.cancels).toBe(x.flying)
        const later = fires(x.r).filter(e => e.y === 180 && e.at >= at)
        expect(later.some(e => Math.sign(e.x - 240) === side)).toBe(false)
        const first = side < 0 ? GUN.right : GUN.left
        expect(later.map(e => e.at)).toEqual(Array.from({ length: 7 }, (_, n) => [first + 180 * n, first + 180 * n + 18]).flat().filter(t => t >= at))
        expect(x.sealed).toBe(id === 'h1-sealed' ? nextRound(side, at) + 18 - at : 0)
        expect(x.sealed).toBeLessThanOrEqual(198)
      }
    })
  }
  it('预伤后同拍双拆：两份核分、一次舰体、四锁倍率，同拍不再开火', () => {
    for (const id of ['h1-eclipse', 'h1-sealed'] as const) for (const at of [9450, 9540, 9558, 9612]) {
      const x = twin(id, at)
      expect(x).toMatchObject({ kills: 1, late: 0, cancels: x.flying, gain: 2800 + 10 * x.flying })
      expect(x.breaks.map(b => [b.at, b.side, b.down])).toEqual([[at, -1, true], [at, 1, true]])
    }
  })
  it('键盘速度追右核：连续版可在被拆侧空过一轮前拆完，闭甲版必须等过这一轮', () => {
    const free = split('h1-eclipse', -1, 9403, true).breaks, shut = split('h1-sealed', -1, 9403, true).breaks
    expect(free).toHaveLength(2)
    expect(free[1].at).toBeLessThan(nextRound(-1, 9403))
    expect(shut[1].at).toBeGreaterThan(nextRound(-1, 9403) + 18)
  })
  it('同一段输入放到闭甲版，首拆时刻相同', () => {
    const a = run('h1-eclipse', drive({ style: 'snap' })), b = replayOn(a, 'h1-sealed')
    expect(breaks(b)[0]).toEqual(breaks(a)[0])
  })
})

describe('回放与状态', () => {
  it.each(CLIPS)('%s：随机输入的重放、跳转、克隆分支全部一致', { timeout: 30000 }, id => {
    expect(H1[id].id).toBe(id)
    for (const seed of [1, 2]) expect(verify(id, seed)).toEqual([])
  })
  it('H1 状态字段任意一个改动都会改变哈希', () => {
    expect(blind('h1-sealed', 9310, e => e.h1?.role === 'socket')).toEqual([])
    expect(blind('h1-anchors', 2800, e => e.h1?.role === 'shutter')).toEqual([])
    expect(blind('h1-echo', 395, e => e.h1?.role === 'scribe')).toEqual([])
  })
})
