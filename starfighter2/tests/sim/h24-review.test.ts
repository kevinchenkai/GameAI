import { describe, expect, it } from 'vitest'
import { IDLE_INPUT } from '../../src/contract'
import { sampleStage } from '../../src/h1/stage-sample'
import { runReplay } from '../../src/sim'
import { lift } from '../../tools/sim/h2-review'
import { initOf } from '../../tools/sim/h23-review'
import { edgeTicks, ESCAPES, gaps, lastStart, tapes } from '../../tools/sim/h24-review'

// H2.4 独立复核（docs/design/review-h2-4-opus.md）。提示都经真实的 signals().paint 画到录制画布上再判断。
const slow = 60_000
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i)
const still = range(1, 10800).map(() => IDLE_INPUT), safe = { shotDamage: 0, lockTicks: 1e9 }

describe('H2.4 复核 · 右缘折刃', () => {
  it('只在 h2.3 的 t3810、t8730 亮，第 16 拍起、第 60 拍与横切预告同拍交接', () => {
    const now = edgeTicks(initOf('ice', 'now', safe, true), still)
    expect([now.early, now.bad]).toEqual([[...range(3826, 3869), ...range(8746, 8789)], []])
    expect(now.hand.map(h => h.replace(/ 机体.*/, ''))).toEqual(['t3869 右缘亮 横切预告灭', 't3870 右缘灭 横切预告亮', 't8789 右缘亮 横切预告灭', 't8790 右缘灭 横切预告亮'])
    for (const rev of ['h2.1', 'h2.2'] as const) expect(edgeTicks(initOf('ice', rev, safe, true), still).early).toEqual([])
    expect(edgeTicks(initOf('corona', 'now', safe, true), still).early).toEqual([])
  }, slow)
  it('最早被碰到的站位，向上或向下撤都有 15 拍以上反应时间', () => {
    for (const [x, y] of [[454, 380], [438, 420], [422, 452], [406, 460]]) expect(Math.max(...ESCAPES.map(([, w]) => lastStart(3810, x, y, w, 3.5)))).toBeGreaterThanOrEqual(15)
  }, slow)
})

describe('H2.4 复核 · 缺锁箭头', () => {
  const s = runReplay(sampleStage('ice').replay)
  it('扫锁样例六次都指向差一锁的锚，补满当拍收起，不压闸翼预告和倍率数字', () => {
    const g = gaps(s.sim.init, s.inputs)
    expect([g.shows.length, g.wrong, g.over.gate, g.over.label, g.over.off]).toEqual([6, [], 0, 0, 0])
    expect(new Set(g.shows.map(v => v.end))).toEqual(new Set(['补上第四锁']))
  }, slow)
  it('三锁抬指当拍收起；按住不补，超时齐射或丢锁后也不残留', () => {
    const cut = s.inputs.slice(0, 2905)
    const now = gaps(s.sim.init, [...cut, lift(IDLE_INPUT), ...still.slice(0, 200)])
    expect(now.shows.map(v => [v.from, v.to, v.end])).toEqual([[2901, 2905, 'lift 3锁']])
    // 往右上离开左锚，一直按住。
    const hold = gaps(s.sim.init, [...cut, ...range(1, 300).map(() => ({ ...IDLE_INPUT, axisX: 1 as const, axisY: -1 as const, pointerDown: true }))])
    expect(hold.wrong).toEqual([])
    expect(hold.shows.map(v => [v.from, v.to, v.end])).toEqual([[2901, 3026, '无补锁窗口']])
  }, slow)
})

describe('H2.4 复核 · 尾声的触发来源', () => {
  it('锁定和主炮击毁各发一次旗舰 kill；只拆一侧、停火、先损毁都没有', () => {
    const got = (['ice', 'corona'] as const).flatMap(id => tapes(id).map(([name, t]) => `${id} ${name} ${t.by ?? '无'} ${t.cores.length}`))
    expect(got).toEqual(['ice 锁定击毁 lock 1', 'ice 主炮击毁 shot 0', 'ice 内置主炮样例，未拆停火 无 0', 'ice 战机先损毁 无 0',
      'corona 锁定击毁 lock 2', 'corona 主炮击毁 shot 0', 'corona 内置主炮样例，未拆停火 无 0', 'corona 战机先损毁 无 0', 'corona 只拆左侧 无 1', 'corona 只拆右侧 无 1'])
  }, slow)
})
