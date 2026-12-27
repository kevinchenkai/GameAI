import { describe, expect, it } from 'vitest'
import { IDLE_INPUT } from '../../src/contract'
import { STAGES } from '../../src/sim'
import { flagship, HANDS, NOLOCK, of, run, STOP } from '../../tools/sim/h2-review'
import { drought, duel, escape, fly22, HIGH, initOf, isLesson, LESSON, park, ranks, rate, toss, voids } from '../../tools/sim/h22-review'

// H2.2 独立复核（docs/design/review-h2-2-opus.md）。H2.3 起冰关两项反例转入常规回归。
const slow = 120_000
const guns = STAGES.corona.h1.entries.filter(e => e.role === 'scribe' || e.role === 'chord') as Array<{ role: 'scribe' | 'chord'; at: number }>

describe('H2.3 复核 · 冰关站位', () => {
  it('两个顶角和常用高度松手不能通关', () => {
    for (const [x, y] of [[22, 140], [458, 140], [22, 160], [458, 160], [110, 600], [366, 600], [240, 300], [22, 456]]) expect({ x, y, s: park(x, y).sim.world.status }).toEqual({ x, y, s: 'lost' })
  }, slow)
  it('顶边下方 y=169–180 松手也不能通关：(438,172)、(96,172)、(65,175)', () => {
    for (const [x, y] of [[438, 172], [96, 172], [65, 175]]) expect(run('ice', t => (t === 1 ? toss(x, y) : IDLE_INPUT), { replayInit: initOf('ice') }).sim.world.status).toBe('lost')
  }, slow)
  it('四次高位折刃：两个顶角在预告后 8–40 拍下移到 y=185–320，都不撞后续入场', () => {
    for (const born of HIGH) for (const x of [22, 458]) for (const delay of [8, 24, 40]) for (const depth of [185, 210, 320]) expect({ born, x, delay, depth, hit: escape(born, x, delay, depth, 5, 0) }).toEqual({ born, x, delay, depth, hit: null })
  }, slow)
  it('x=420 一列按提示下移到 y=210，也不应撞上紧随其后的折刃 t3810、t8730', () => {
    for (const born of [3680, 8610]) expect(escape(born, 420, 15, 210, 5, 0)).toBeNull()
  }, slow)
  it('早拆后最长空档不超过 180 拍，累计不到一半；到 t10560 都没有新弹', () => {
    for (const id of ['ice', 'corona'] as const) {
      const r = fly22(id, 'snap', 1, HANDS[0][1]), v = voids(r, flagship(r)!.kill! + 1)
      expect(v.max).toBeLessThanOrEqual(180)
      if (id === 'ice') expect(v.total / v.span).toBeLessThan(0.5)
      expect(Math.max(...of(r.events, 'enemyFire').map(e => e.tick))).toBeLessThan(STOP)
    }
  }, slow)
})

describe('H2.2 复核 · 日冕首发保护', () => {
  it('六架教学机：首发前打不动，开火当拍起可受伤，录针补弹可被打断', () => {
    for (const { role, at } of guns.filter(e => isLesson(e.role, e.at))) for (const rank of ranks(at)) {
      const d = duel(role, at, 600, rank), open = role === 'scribe' ? 114 : 120
      expect(d.shots[0]).toBe(open)
      expect(d.hurt).toBeGreaterThanOrEqual(open)
      expect(d.hurt).toBeLessThanOrEqual(open + 3)
    }
    expect(duel('scribe', 7220, 600, 3).shots).toEqual([114])
  }, slow)
  it('其余 37 架提前站到正下方，都能在首发前击毁', () => {
    const l = guns.filter(e => !isLesson(e.role, e.at))
    expect(l).toHaveLength(37)
    for (const { role, at } of l) { const d = duel(role, at, 600, ranks(at)[0]); expect({ at, killed: d.kill > 0, shots: d.shots }).toEqual({ at, killed: true, shots: [] }) }
  }, slow)
  it('教学机对熟练代理全部开火，相邻两次录点攻击不超过 60 秒', () => {
    const rs = [1, 2, 3, 4].map(seed => fly22('corona', 'snap', seed, HANDS[0][1]))
    for (const role of ['scribe', 'chord'] as const) expect(rate(rs, role, true)).toMatchObject({ fired: 4 * LESSON[role].length, n: 4 * LESSON[role].length })
    for (const r of rs) expect(drought(r)).toBeLessThanOrEqual(3600)
  }, slow)
  it('旧版 h2.1 没有首发保护，新版本不影响它', () => {
    const at = (rev: 'h2.1' | 'h2.2') => { let sealed = 0; run('corona', () => IDLE_INPUT, { replayInit: { ...initOf('corona', rev, NOLOCK, true) }, until: 420, watch: s => { sealed ||= s.world.entities.find(e => e.h1?.born === 330)?.h1?.sealedUntil ?? 0 } }); return sealed }
    expect([at('h2.1'), at('h2.2')]).toEqual([0, 444])
  }, slow)
})
