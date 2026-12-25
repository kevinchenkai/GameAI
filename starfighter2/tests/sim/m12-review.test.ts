// M1.2 独立复核的回归（Claude Opus 5.6）。输入由代理现场生成，不依赖未入库的手机原始回放。
// 真机回放的数字见 docs/design/review-m1-2.md，由 tools/sim/m12-review.ts 重算。
import { describe, expect, it } from 'vitest'
import type { InputIntent, SimSnapshot } from '../../src/contract'
import { previewSettings, Quality } from '../../src/engine/vfx'
import { lockHints } from '../../src/render/lockHints'
import { createSim, runReplay, UPGRADES } from '../../src/sim'
import { Entity } from '../../src/sim/world'
import { DELAYED, fingerprint, makePilot } from '../../tools/sim/m1-review'
import { record } from '../../tools/sim/m11-review'
import { carried, fly, forecast, traceNear } from '../../tools/sim/m12-review'

const pilot = () => makePilot({ style: 'snap', ...DELAYED, seed: 3 }).act
const taped = record('m1b', pilot())
const gates = UPGRADES.map((u) => [u.earliest, u.guaranteed, u.kills])
const inputs: InputIntent[] = runReplay(taped.replay).inputs

describe('保留射击节奏的对照', () => {
  it('推算值与没有升级时主炮自己走一步相同', () => {
    expect(carried(3, 1, 1)).toEqual({ timer: 2, barrel: 1 })
    expect(carried(1, 0, 1)).toEqual({ timer: 5, barrel: 1 })
    expect(carried(1, 1, 2)).toEqual({ timer: 4, barrel: 0 })
    const sim = createSim({ seed: 1, levelId: 'm1b' }) as ReturnType<typeof createSim> & { world: { player: { shotTimer: number; barrel: number; weaponLevel?: number } } }
    const p = sim.world.player
    for (const input of inputs.slice(0, 5000)) {
      const rank = p.weaponLevel ?? 1, next = carried(p.shotTimer, p.barrel, rank)
      sim.step(input)
      if ((p.weaponLevel ?? 1) === rank) expect({ timer: p.shotTimer, barrel: p.barrel }).toEqual(next)
      else expect({ timer: p.shotTimer, barrel: p.barrel }).toEqual({ timer: 1, barrel: 0 })
    }
  })

  it('正式版升级后下一 tick 必定首发，工具不改变正式结果', () => {
    const f = fly('m1b', inputs)
    expect(f.hash).toBe(taped.replay.final.hash)
    expect(f.upgrades.map((u) => u.tick)).toEqual([1800, 4500, 7200])
    for (const u of f.upgrades) expect(u.firstShot).toBe(u.tick + 1)
  })

  it('soft 沿用重置，keep 首发落在原节奏上，首次升级时刻相同', () => {
    const soft = fly('m1b', inputs, { pace: 'soft' }), keep = fly('m1b', inputs, { pace: 'keep' })
    expect(soft.upgrades[0].tick).toBe(keep.upgrades[0].tick)
    for (const u of soft.upgrades) expect(u.firstShot).toBe(u.tick + 1)
    const t = keep.upgrades[0].tick, last = keep.shots.filter((x) => x <= t).at(-1)!
    expect(keep.upgrades[0].firstShot - last).toBe(5)
    for (const u of keep.upgrades) expect(u.firstShot - u.tick).toBeLessThanOrEqual(5)
  })

  it('对照结束后升级表与关卡指纹还原', () => {
    expect(UPGRADES.map((u) => [u.earliest, u.guaranteed, u.kills])).toEqual(gates)
    expect([fingerprint('m1'), fingerprint('m1b')]).toEqual(['f226cf5d', '774acad3'])
  })
})

describe('近身威胁下的合击提示', () => {
  const base = createSim({ seed: 1, levelId: 'm1b' }).snapshot
  /** 核心已锁一格、旁边有一颗浮雷，正常应提示 +450；round 是一发朝机心飞的舰弹。 */
  function scene(change: (round: Entity, core: Entity) => void = () => {}, locks = 1, kind: 'bullet' | 'flak' = 'bullet') {
    const p = { ...base.player, lockTotal: locks }
    const core = new Entity(1, 'core', 'below', 220, 320), mine = new Entity(2, 'mine', 'below', 55, 180)
    const round = new Entity(3, kind, 'plane', p.x, p.y - 80)
    core.targetable = mine.targetable = round.harmful = true
    core.locks = locks
    core.parent = round.owner = 9
    round.py = round.y - 2.6
    change(round, core)
    const s = { ...base, tick: 6262, player: p, entities: [core, mine, round] } as SimSnapshot
    const hints = lockHints(previewSettings(''))
    hints.advance(s)
    return { gain: hints.box?.gain ?? 0, guide: hints.guide, danger: hints.danger, clear: hints.clearNow, near: forecast(s) }
  }

  it('来弹会擦过机心时收起收益和引导', () => {
    expect(scene()).toMatchObject({ gain: 0, guide: -1, danger: true, clear: false })
    expect(scene().near).toBeLessThan(0)
  })

  it.each<[string, (round: Entity) => void, ('bullet' | 'flak')?]>([
    ['已经飞过', (r) => { r.y = r.py = base.player.y + 30; r.py -= 2.6 }],
    ['横向错开', (r) => { r.x = r.px = base.player.x + 45 }],
    ['空心弹', (r) => { r.harmful = false }, 'flak'],
    ['还很远', (r) => { r.y -= 120; r.py -= 120 }],
  ])('%s：合击提示照常', (_, change, kind) => {
    expect(scene(change, 1, kind)).toMatchObject({ gain: 450, danger: false })
  })

  it('核心可拆且能清弹时，清弹优先于躲弹', () => {
    expect(scene(() => {}, 3)).toMatchObject({ clear: true, danger: false, gain: 0 })
  })

  it('现状：零锁时不提示躲弹，放锁后近弹仍在也会消失', () => {
    expect(scene((_, core) => { core.locks = 0 }, 0)).toMatchObject({ danger: false })
  })

  it('整局代理：每次收起都有近弹，且不改变锁数', () => {
    const list = traceNear('m1b', inputs)
    const hidden = list.filter((x) => x.base > 0 && !x.gain && !x.clearNow)
    expect(hidden.length).toBeGreaterThan(0)
    for (const x of hidden) expect(x.forecast).toBeLessThan(24)
  })
})

describe('自动画质', () => {
  const feed = (q: Quality, n: number, ms: (i: number) => number, from = 60) => { for (let i = 0; i < n; i++) q.sample(ms(i), from + i) }

  it('稳定 60 Hz（含 Safari 的 16/17/18 毫秒取整）三分钟不换档', () => {
    const q = new Quality()
    feed(q, 10800, (i) => [16, 17, 17, 18][i % 4])
    expect(q.changes).toEqual([])
  })

  it('中档撑不住时重试间隔逐次拉长，三分钟内换档次数有上限', () => {
    const q = new Quality()
    let clock = 0
    for (let tick = 60; clock < 180_000; tick++) {
      const ms = q.tier === 0 ? 17 : 24
      q.sample(ms, tick)
      clock += ms
    }
    const downs = q.changes.filter((c) => c.to === 0).map((c) => c.tick)
    expect(downs).toHaveLength(4)
    expect(downs[2] - downs[1]).toBeGreaterThan(downs[1] - downs[0])
    expect(downs[3] - downs[2]).toBeGreaterThan(downs[2] - downs[1])
  })

  it('持续 30 Hz 停在低档；首秒与手动锁档不参与', () => {
    const q = new Quality()
    feed(q, 60, () => 90, 0)
    expect(q.changes).toEqual([])
    feed(q, 5400, () => 33.3)
    expect(q.changes).toHaveLength(1)
    for (const tier of [0, 1, 2] as const) {
      const fixed = new Quality(tier)
      feed(fixed, 2000, (i) => (i < 600 ? 40 : 8))
      expect([fixed.tier, fixed.changes.length]).toEqual([tier, 0])
    }
  })
})
