// 第二、三关 H2 独立复核用例（Claude Opus 5.6）。报告见 docs/design/review-h2-opus.md。
// it.fails 是当前确认的缺陷：修好后会变红，把 it.fails 改回 it 即可。
import { describe, expect, it } from 'vitest'
import { STAGES } from '../../src/sim'
import { makePilot } from '../../tools/sim/m1-review'
import {
  anchors, chordShot, counted, cues, duals, fates, flagship, fly, HANDS, IDS, len, longest, mounts, ownership, PLAN, reach, removed,
  run, rush, split, stage, still, STOP, twin, verify, NOLOCK, SEEDS,
} from '../../tools/sim/h2-review'
import type { H1Role } from '../../src/contract'

const slow = 60_000

describe('H2 复核 · 排波', () => {
  it('总数与 v0.2 一致，任何时刻不超过两种预告', () => {
    const sum = (l: number[]) => l.reduce((a, b) => a + b, 0)
    for (const id of IDS) {
      for (const [role, want] of Object.entries(PLAN[id]) as Array<[H1Role, number[]]>) expect(sum(counted(id, role))).toBe(sum(want))
      expect(cues(id)).toEqual([])
    }
  }, slow)
  it('一架不打也在 45、90、135 秒保底升级', () => {
    for (const id of IDS) expect(run(id, still, { invincible: true, tuning: { shotDamage: 0, ...NOLOCK } }).ups).toEqual([2700, 5400, 8100])
  }, slow)
})

describe('H2 复核 · 路线', () => {
  for (const id of IDS) it(`${id} 默认参数有无伤锁定路线，成对装置六组都能四锁`, () => {
    const pilot = makePilot({ style: 'hold', y: 600, speed: 5 }), r = run(id, (_t, s) => pilot.act(s))
    expect([r.sim.world.status, r.hits.length, r.ups[0]]).toEqual(['won', 0, 1800])
    expect(duals(r.events)).toHaveLength(6)
    expect(verify(r)).toEqual([])
  }, slow)
  for (const id of IDS) it(`${id} 不锁定、只用主炮也能无伤到终点`, () => {
    const pilot = makePilot({ style: 'gun', y: 600, speed: 5 }), r = run(id, (_t, s) => pilot.act(s), { tuning: NOLOCK })
    expect([r.sim.world.status, r.hits.length, r.sim.world.coresBroken]).toEqual(['won', 0, 0])
    expect(verify(r)).toEqual([])
  }, slow)
  it('原地不动会失败，回放到失败那一拍仍一致', () => {
    for (const id of IDS) { const r = run(id, still); expect(r.sim.world.status).toBe('lost'); expect(verify(r)).toEqual([]) }
  }, slow)
  it('三种空场口径逐级收窄', () => {
    const r = fly('ice', 'snap', 1, HANDS[0][1]), g = reach(r)
    const total = (l: Array<[number, number]>) => l.reduce((n, x) => n + len(x), 0)
    expect(total(g.理论)).toBeLessThanOrEqual(total(g.屏幕内))
    expect(total(g.屏幕内)).toBeLessThanOrEqual(total(g.可达))
  }, slow)
})

describe('H2 复核 · 归属', () => {
  it('13 组联动锚各抽 6 拍：只清本组，本组停火，别组节拍不变', () => {
    expect(anchors()).toHaveLength(13)
    for (const a of anchors()) expect({ group: a.group, bad: ownership(a, 90, 18).bad }).toEqual({ group: a.group, bad: [] })
  }, slow)
  it('冕蚀先拆任一侧：只清该侧弹，该侧停火，另一侧节拍不变也不封核', () => {
    const base = stage('corona', 9350)
    for (const side of [-1, 1] as const) for (const at of [9403, 9432, 9450, 9540, 9558, 9583]) {
      const r = split(base, side, at)
      expect({ at, side, n: r.breaks.length, own: r.cancels === r.flying, silent: r.silent, kept: r.kept, sealed: r.sealed, kills: r.kills }).toEqual({ at, side, n: 1, own: true, silent: true, kept: true, sealed: 0, kills: 0 })
    }
  }, slow)
  it('同拍双拆只算一艘舰，2800 分，两侧清弹', () => {
    const base = stage('corona', 9350)
    for (const at of [9445, 9450, 9540, 9612]) { const r = twin(base, at); expect([r.breaks, r.ships, r.gain, r.late, r.cancels - r.flying]).toEqual([2, 1, 2800, 0, 0]) }
  }, slow)
  it('合弦两炮同拍射向取样点，原地中弹，移开 12 px 避开', () => {
    for (const c of STAGES.corona.h1.entries.filter(e => e.role === 'chord')) {
      const stay = chordShot(c.at, 240, 600, 240)
      expect(stay.shots.map(s => [s.at - c.at, s.x - c.x])).toEqual([[120, -36], [120, 36]])
      expect(stay.hits).toBeGreaterThan(0)
      expect(chordShot(c.at, 240, 600, 252).hits).toBe(0)
    }
  }, slow)
  it('建模冻结：炮口相对机体中心的偏移', () => {
    const m = mounts(), at = (k: string) => [...m.get(k)!.muzzles].sort()
    expect(at('ice shutter')).toEqual(['-24,16', '0,16', '24,16'].sort())
    expect(at('ice breaker')).toEqual([-192, -168, -144, -108, -84, -60, -24, 0, 24, 60, 84, 108, 144, 168, 192].map(x => `${x},30`).sort())
    expect(at('corona scribe')).toEqual(['0,16'])
    expect(at('corona chord')).toEqual(['-36,16', '36,16'].sort())
    expect(at('corona socket 左')).toEqual(['0,-12'])
  }, slow)
})

describe('H2.2 复核 · 站位与空档', () => {
  it('冰关不能站着不动通关：(110,600)、(366,600)', () => {
    for (const x of [110, 366]) expect(run('ice', still, { tuning: { spawnX: x, spawnY: 600 } }).sim.world.status).toBe('lost')
  }, slow)
  it.fails('准头好的玩家也应至少看到一半录针和合弦开火', () => {
    const rs = SEEDS.slice(0, 6).map(seed => fly('corona', 'snap', seed, HANDS[0][1]))
    for (const role of ['scribe', 'chord'] as const) { const l = rs.flatMap(r => fates(r, role)); expect(l.filter(f => f === '打满' || f === '只打首发').length / l.length).toBeGreaterThanOrEqual(0.5) }
  }, slow)
  it('破冰犁早拆后，到停火前一半以上时间应有目标', () => {
    const r = rush(), k = flagship(r)!.kill!, lost = r.gaps.reduce((n, [a, b]) => n + Math.max(0, Math.min(b, STOP - 1) - Math.max(a, k + 1) + 1), 0)
    expect(k).toBeLessThan(9480)
    expect(lost / (STOP - 1 - k)).toBeLessThan(0.5)
  }, slow)
  it('冕蚀 t9644 击毁后，空场不超过 5 秒', () => {
    expect(len(removed('corona', 9644).gap)).toBeLessThanOrEqual(300)
  }, slow)
  it('冰关首轮折刃打掉后，空场不超过 5 秒（t2376–2759）', () => {
    const pilot = makePilot({ style: 'snap', y: 600, speed: 5 })
    expect(len(longest(run('ice', (_t, s) => pilot.act(s)).gaps, 1800, 3600))).toBeLessThanOrEqual(300)
  }, slow)
})
