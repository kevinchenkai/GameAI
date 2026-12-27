import { describe, expect, it } from 'vitest'
import type { Replay } from '../../src/contract'
import { runReplay, validateReplay } from '../../src/sim'
import { duals, HANDS, cleanRun } from '../../tools/sim/h2-review'
import { ambush, bare, CURRENT, DELAYS, firstDiff, flyAs, FOLLOW, GOLDEN, HIGH, idle, margin, pass, record, reproduce, script, voids } from '../../tools/sim/h23-review'
import { makePilot } from '../../tools/sim/m1-review'

// H2.3 独立复核（docs/design/review-h2-3-opus.md）。it.fails 记录尚未解决的问题，修好后请改回 it。
const slow = 120_000

describe('H2.3 复核 · 版本与回放', () => {
  it('新开局是 h2.3，不带旧版字段', () => {
    const { file } = record('ice', 'now', 1)
    expect([CURRENT, file.sim, 'h2Revision' in file.init]).toEqual(['h2.3', 'h2.3', false])
  }, slow)
  it('h2.1、h2.2 的固定输入与切换前的源码逐项相同', () => {
    for (const [name, key] of Object.entries(GOLDEN)) { const [id, rev, seed] = name.split(' '); expect(record(id as 'ice', rev as 'h2.1', Number(seed)).key).toBe(key) }
  }, slow)
  it('只在文件头写版本的旧文件：按本版重放、跳转续录，不混版本', () => {
    for (const rev of ['h2.1', 'h2.2'] as const) for (const id of ['ice', 'corona'] as const) {
      const file = record(id, rev, 1).file, init = { ...file.init }
      delete init.h2Revision
      const old = { ...file, init } as Replay, r = reproduce(old)
      expect([r.bad, r.version]).toEqual([[], rev])
      expect(validateReplay({ ...file, sim: 'h2.3' })).not.toEqual([])
      expect(validateReplay({ ...file, sim: rev === 'h2.1' ? 'h2.2' : 'h2.1' })).not.toEqual([])
      if (id === 'ice') expect(runReplay({ ...old, sim: 'h2.3' }).ok).toBe(false)
    }
  }, slow)
  it('日冕与 h2.2 逐拍相同；冰关到 t3809 相同', () => {
    const snap = () => { const p = makePilot({ style: 'snap', seed: 1, y: 540, speed: 5 }); return (_t: number, s: Parameters<typeof p.act>[0]) => p.act(s) }
    expect([firstDiff('corona', script(1)), firstDiff('corona', snap()), firstDiff('ice', script(1))]).toEqual([0, 0, 3810])
  }, slow)
})

describe('H2.3 复核 · 冰关', () => {
  it('h2.2 漏掉的窄带、顶角和右边缘，拖动与键盘到位后松手都不能通关', () => {
    for (const how of ['drag', 'keys'] as const) for (const [x, y] of [[438, 172], [96, 172], [65, 175], [438, 169], [435, 180], [385, 180], [22, 140], [458, 140], [458, 186], [22, 186]]) expect({ x, y, how, won: idle(x, y, how).won }).toEqual({ x, y, how, won: false })
    expect(idle(438, 172, 'drag', 'h2.2').won).toBe(true)
  }, slow)
  it('四次高位折刃：预告前碰不到，按提示下移后不撞任何目标', () => {
    for (const born of HIGH) {
      const base = bare(born, 'now')
      for (const x of [22, 58, 238, 262, 302, 402, 420, 438, 458]) for (const depth of [185, 210, 320]) for (const delay of DELAYS) {
        const l = pass(base, born, x, delay, depth, false)
        expect({ born, x, depth, delay, l: l.filter(c => c.at >= born + 60 || c.high) }).toEqual({ born, x, depth, delay, l: [] })
      }
    }
  }, slow)
  it('下移过头但停在 y≤340，也碰不到后续折刃和雪燕', () => {
    for (const born of [3680, 8610]) {
      const base = bare(born, 'now')
      for (const x of [22, 126, 182, 238, 286, 406, 422, 438, 458]) for (const depth of [260, 340]) for (const delay of [8, 40]) expect({ born, x, depth, delay, l: pass(base, born, x, delay, depth, false).filter(c => c.at >= born + 60) }).toEqual({ born, x, depth, delay, l: [] })
    }
  }, slow)
  it('随后的普通折刃 t3810、t8730：预告前的接触只在右侧 x≥402、y≥345，撤离走廊里没有', () => {
    for (const born of FOLLOW) expect(ambush(born, 'now', 16).hits.filter(h => h.x < 402 || h.y < 345)).toEqual([])
  }, slow)
  it('最先被扫到的顶角，速度 3.5 也有 46 拍以上动身时间', () => {
    for (const born of HIGH) expect(margin(bare(born, 'now'), born, born === 5540 || born === 7360 ? 458 : 22, 190, 3.5)).toBeGreaterThanOrEqual(46)
  }, slow)
  it('零延迟锁定和慢速纯主炮代理在 t8500–9200 的无目标空档不超过 300 拍', () => {
    for (const seed of [1, 2, 3, 4]) expect(voids(flyAs('ice', 'snap', seed, HANDS[0][1], 'now'), 8500, 9200).max).toBeLessThanOrEqual(300)
    for (const seed of [1, 2]) expect(voids(flyAs('ice', 'gun', seed, HANDS[8][1], 'now'), 8500, 9200).max).toBeLessThanOrEqual(300)
  }, slow)
  it('锁定路线无伤，六次双锚四锁', () => {
    const r = cleanRun('ice')
    expect([r.sim.world.status, r.hits.length, duals(r.events).length]).toEqual(['won', 0, 6])
  }, slow)
})
