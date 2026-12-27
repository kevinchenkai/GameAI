// M1 最终工程复核的固定用例，不依赖本地真机回放。
import { describe, expect, it } from 'vitest'
import { IDLE_INPUT } from '../../src/contract'
import { createSim, jumpTo, runReplay } from '../../src/sim'
import { FrameMeter } from '../../src/engine/frames'
import { Quality } from '../../src/engine/quality'
import { cadence, golden, GOLDEN, LOADS, simulate } from '../../tools/sim/m1-final-review'
import { play } from '../../tools/sim/m106-review'

const HZ60 = 1000 / 60

describe('回放兼容', () => {
  // M1 真机回放不入库，这组基准让仓库自身能发现 M0、M1 A、M1 B 的规则漂移。
  it.each(GOLDEN)('$level $bot 整局哈希与基准一致', { timeout: 20000 }, g => {
    const replay = golden(g)
    expect(replay.final).toMatchObject({ status: 'won', hash: g.hash, stats: { score: g.score } })
    expect(replay.sim).toBe({ m0: '0.2.0', m1: '0.4.1', m1b: '0.5.0' }[g.level as 'm0' | 'm1' | 'm1b'])
    const check = runReplay(replay)
    expect(check).toMatchObject({ ok: true, finalOk: true, warnings: [], mismatches: [] })
  })

  it('A 与 B 只在旗舰供能器上分岔，同一输入在旗舰之前逐秒相同', { timeout: 20000 }, () => {
    const b = golden({ level: 'm1b', bot: 'locker' })
    const a = runReplay({ ...b, init: { ...b.init, levelId: 'm1' }, sim: '0.4.1' })
    expect(a.ok).toBe(false)
    expect(a.mismatches[0].tick).toBeGreaterThanOrEqual(9540)
  })
})

describe('重开与诊断隔离', () => {
  it('中途跳转后接着飞，以及同进程重开，结果都与原局相同', { timeout: 20000 }, () => {
    const replay = golden({ level: 'm1b', bot: 'locker' }), inputs = runReplay(replay).inputs
    const { sim, recorder } = jumpTo(replay, 7199)
    for (let i = 7199; i < inputs.length; i++) recorder.step(sim, inputs[i])
    expect(recorder.finish(sim).final).toEqual(replay.final)
    const again = createSim(replay.init)
    for (const input of inputs) again.step(input)
    expect(again.hash()).toBe(replay.final.hash)
  })

  it('诊断内容不影响校验，也不进入哈希', () => {
    const replay = golden({ level: 'm0', bot: 'locker' })
    const noisy = { ...replay, diagnostics: { version: 1, build: 'x.js', pacing30: { detectedAt: 299 }, frames: { details: [{ tick: 1 }] } } }
    expect(runReplay(noisy)).toMatchObject({ ok: true, finalOk: true, warnings: [], mismatches: [] })
    const sim = createSim(replay.init), before = sim.hash()
    const meter = new FrameMeter()
    meter.pausedAt(sim.snapshot.tick)
    meter.transition('quality', 0, 1.5)
    meter.record(0, sim.snapshot.tick, 1)
    expect(sim.hash()).toBe(before)
    sim.step(IDLE_INPUT)
    expect(sim.hash()).not.toBe(before)
  })
})

describe('帧节奏', () => {
  it('稳定 30 FPS 按自己的周期衡量，常规 33–34 ms 不算晚到', () => {
    const c = cadence(Array.from({ length: 300 }, (_, i) => (i % 3 === 2 ? 34 : 33)))
    expect(c.period).toBeCloseTo(100 / 3, 1)
    expect(c).toMatchObject({ steady: 1, late: 0 })
    expect(Math.abs(c.missed)).toBeLessThan(0.1)
  })

  it('第七、八轮的波动形状：晚约 15 ms，后几拍补回，没有净缺帧', () => {
    const at60 = cadence([...Array(40).fill(HZ60), 31, 9, 10, HZ60, ...Array(40).fill(HZ60)])
    const at30 = cadence([...Array(40).fill(100 / 3), 49, 17, 36, 31, ...Array(40).fill(100 / 3)])
    for (const c of [at60, at30]) {
      expect(c.late).toBe(1)
      expect(Math.abs(c.missed)).toBeLessThan(0.1)
    }
  })

  it('真正丢一拍会留下净缺帧', () => {
    expect(cadence([...Array(40).fill(HZ60), 2 * HZ60, ...Array(40).fill(HZ60)]).missed).toBeCloseTo(1, 5)
  })
})

describe('自动画质', () => {
  const run = (name: string, seconds = 180, submit = true) => simulate(LOADS[name], seconds, submit)

  it('系统限 30 时保持中档，恢复 60 后也不降档', () => {
    const cap = run('系统限 30，负载很轻')
    expect(cap).toMatchObject({ tier: 1, changes: [] })
    expect(cap.pacing.endedAt).toBeUndefined()
    const back = run('前 30 秒限 30，之后恢复 60')
    expect(back).toMatchObject({ tier: 1, changes: [] })
    expect(back.pacing.endedAt! - 1800).toBeLessThan(30)
  })

  it('CPU 过载、限帧后的真实过载仍会降档', () => {
    expect(run('CPU 过载，低档可到 60', 20).changes[0]).toMatchObject({ from: 1, to: 0 })
    const later = run('限 30，第 30 秒起过载到 20 FPS', 60)
    expect(later.changes[0]).toMatchObject({ from: 1, to: 0 })
    expect(later.changes[0].tick - 1800).toBeLessThan(30)
  })

  it('理想化的 GPU 过载与系统限帧输入相同，单看间隔和提交耗时无法区分', () => {
    for (const tick of [60, 120, 299]) expect(LOADS['GPU 过载，低档可到 60'](1, tick)).toEqual(LOADS['系统限 30，负载很轻'](1, tick))
  })

  it('实测的 GPU 过载会混入 17 和 50 ms，新规则不认作限帧', () => {
    const q = new Quality()
    for (let i = 0; i < 120; i++) q.sample(i % 15 === 7 ? 50 : i % 15 === 8 ? 17 : 100 / 3, 60 + i * 2, 0.1)
    expect(q.pacing.detectedAt).toBeUndefined()
    expect(q.tier).toBe(0)
  })

  it('只在开局识别：中途开启限 30 仍会落到低档', () => {
    const r = run('第 30 秒才开启限 30', 60)
    expect(r.pacing.detectedAt).toBeUndefined()
    expect(r.tier).toBe(0)
  })

  it('过载反复时恢复间隔逐次变长，不会高频跳档', () => {
    const list = run('CPU 过载，低档可到 60', 120).changes
    const ups = list.filter(c => c.to === 1), downs = list.filter(c => c.to === 0)
    expect(ups[1].tick - downs[1].tick).toBeGreaterThan(2 * (ups[0].tick - downs[0].tick))
  })

  it('重开清空限帧判定与换档记录，手动档位始终不变', () => {
    const q = new Quality(), feed = (x: Quality, n: number, ms: number) => { for (let i = 0; i < n; i++) x.sample(ms, 60 + i, 2) }
    feed(q, 120, 100 / 3)
    expect(q.pacing.detectedAt).toBeDefined()
    q.reset()
    expect(q).toMatchObject({ tier: 1, changes: [], pacing: {} })
    expect(q.pacing.detectedAt).toBeUndefined()
    feed(q, 120, HZ60)
    feed(q, 7, 100 / 3)
    expect(q.tier).toBe(0)
    for (const tier of [0, 1, 2] as const) {
      const fixed = new Quality(tier)
      feed(fixed, 400, 50)
      expect(fixed).toMatchObject({ tier, changes: [] })
    }
  })

  it('缺少提交耗时时保守降档', () => {
    expect(run('系统限 30，负载很轻', 10, false).tier).toBe(0)
  })

  it('60 FPS 上限不会降档', () => {
    expect(run('高刷屏被限到 60', 30).changes).toEqual([])
  })
})

describe('诊断字段边界', () => {

  it('30 FPS 下从 T 或 T+1 开始，最晚到 T+30，共 15 或 16 条', () => {
    for (const at of [300, 301]) {
      const list = play(400, () => 100 / 3, [at]).meter.report().details
      expect([at, at + 1]).toContain(list[0].tick)
      expect(list.at(-1)!.tick).toBeLessThanOrEqual(at + 30)
      expect([15, 16]).toContain(list.length)
      expect(list.every(d => d.intervalMs !== null)).toBe(true)
    }
  })

  it('旧 gunshipBursts 窗口止于 T+23，T+25 的波动只在 details 里', () => {
    const r = play(400, tick => (tick === 225 ? 31 : tick === 226 ? 2 * HZ60 - 31 + 1e-6 : HZ60), [200]).meter.report()
    expect(r.gunshipBursts[0].maxMs).toBeLessThan(17)
    expect(r.details.find(d => d.tick === 225)!.intervalMs).toBe(31)
  })

  it('两次击毁相隔不足 30 tick 时明细连续，之后按最后一次收尾', () => {
    const list = play(400, () => HZ60, [200, 215]).meter.report().details
    expect(list[0].tick).toBe(200)
    expect(list.at(-1)!.tick).toBe(245)
    expect(new Set(list.map(d => d.tick)).size).toBe(46)
  })

  it('旧 slowFrames 以 33.3 ms 为界，会把稳定 30 FPS 的 34 ms 全算进去', () => {
    const m = new FrameMeter()
    for (let i = 0, now = 0; i < 100; i++) m.record((now += i % 3 ? 33 : 34), i * 2, 1)
    expect(m.report().all!.slowFrames).toBe(33)
    expect(m.report().cadence).toMatchObject({ from25to40: 99, from40to50: 0, atLeast50: 0 })
  })
})
