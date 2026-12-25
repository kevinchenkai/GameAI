// M1 独立复核的回归（Claude Opus 5.6）。只断言规则不变量，不写死波次、血量、升级门槛等仍在调的数值，
// 具体数字见 docs/design/review-m1-180.md，由 tools/sim/m1-review.ts 重算。
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { IDLE_INPUT, PIKE_WARNING_TICKS, type Replay, type SimEvent, type SimInit } from '../../src/contract'
import { CATALOG, createSim, jumpTo, runReplay, UPGRADES } from '../../src/sim'
import { LEVEL_M0, LEVEL_M1, LEVELS } from '../../src/sim/data/levels'
import {
  checkPikes, clearance, drill, fingerprint, fly, holdAt, laneKeeper, makePilot, measure, variantLevel, WINGS, wingLogs, withVariant,
} from '../../tools/sim/m1-review'

const load = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as Replay
const fixtures = fileURLToPath(new URL('../fixtures/replays', import.meta.url))
const shipped = fileURLToPath(new URL('../../public/replays', import.meta.url))
const saved = [fixtures, shipped].flatMap((dir) =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.json')).map((f) => dir + '/' + f))

const styles = ['gun', 'snap', 'hold'] as const
const flights = Object.fromEntries(styles.map((style) => [style, fly(makePilot({ style }), 'm1')])) as Record<typeof styles[number], Replay>

describe('旧回放与关卡隔离', () => {
  it.each(saved)('%s 逐秒哈希一致且没有版本警告', (file) => {
    const check = runReplay(load(file))
    expect(check.warnings).toEqual([])
    expect(check.mismatches).toEqual([])
    expect(check.ok).toBe(true)
    if (check.sim.init.levelId !== 'm1') expect(check.sim.snapshot.player).not.toHaveProperty('weaponLevel')
  })

  it('把 M0 回放改标为 M1 不能通过校验，两关成绩不会混用', () => {
    const m0 = fly(makePilot({ style: 'snap' }), 'm0')
    expect(m0.sim).not.toBe(flights.snap.sim)
    const forged = runReplay({ ...m0, init: { ...m0.init, levelId: 'm1' } })
    expect(forged.ok).toBe(false)
    expect(forged.warnings.join()).toContain('sim')
  })

  it('M1 前 60 秒的刷出表与 M0 相同', () => {
    expect(LEVEL_M1.spawns.slice(0, LEVEL_M0.spawns.length)).toEqual(LEVEL_M0.spawns)
    expect(LEVEL_M1.spawns[LEVEL_M0.spawns.length].tick).toBeGreaterThanOrEqual(LEVEL_M0.length)
  })
})

describe('M1 180 秒', () => {
  it.each(styles)('%s：10800 tick、180 个逐秒哈希，JSON 往返后重放一致', (style) => {
    const replay = flights[style]
    expect(replay.final).toMatchObject({ status: 'won', tick: 10800 })
    expect(replay.hashes).toHaveLength(180)
    const check = runReplay(JSON.parse(JSON.stringify(replay)) as Replay)
    expect(check).toMatchObject({ ok: true, warnings: [], mismatches: [], errors: [] })
  })

  it.each(styles)('%s：跳到每次升级的前一刻、当刻、后一刻，等级正确且续飞结果不变', (style) => {
    const replay = flights[style]
    const { inputs } = runReplay(replay)
    const { upgrades } = measure(replay)
    expect(upgrades.map((u) => u.level)).toEqual(UPGRADES.map((u) => u.level))
    for (const [i, u] of upgrades.entries()) {
      const rule = UPGRADES[i]
      expect(u.tick).toBeGreaterThanOrEqual(rule.earliest * 60)
      expect(u.tick).toBeLessThanOrEqual(rule.guaranteed * 60)
      // 早于保底时刻升级，必须是击毁数达标。
      if (u.tick < rule.guaranteed * 60) expect(u.kills).toBeGreaterThanOrEqual(rule.kills)
      for (const tick of [u.tick - 1, u.tick, u.tick + 1]) {
        const { sim, recorder } = jumpTo(replay, tick)
        expect(sim.snapshot.player.weaponLevel).toBe(tick < u.tick ? u.level - 1 : u.level)
        for (const input of inputs.slice(tick)) recorder.step(sim, input)
        expect(recorder.finish(sim).final).toEqual(replay.final)
      }
    }
  })

  it('统计与结算一致：击毁、受击、逐分钟入场总数', () => {
    for (const style of styles) {
      const r = measure(flights[style]), stats = flights[style].final.stats!
      const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0)
      expect(r.minutes).toHaveLength(3)
      expect(r.minutes.reduce((n, m) => n + sum(m.killed), 0)).toBe(stats.kills)
      expect(r.minutes.reduce((n, m) => n + m.hits, 0)).toBe(stats.hitsTaken)
      expect(r.minutes.reduce((n, m) => n + sum(m.entered), 0)).toBe(LEVEL_M1.spawns.length)
      expect(r.tens.reduce((n, m) => n + m.barrel + m.wing + m.lock, 0)).toBe(r.minutes.reduce((n, m) => n + m.barrel + m.wing + m.lock, 0))
    }
  })

  it('原地自动射击不能通关', () => {
    for (const y of [440, 560, 680]) for (const x of [24, 96, 168, 240, 312, 384, 456]) {
      expect(holdAt(x, y, 'm1').final.status, `(${x},${y})`).toBe('lost')
    }
  })

  it('完全不击杀时，同屏单位不超过每类 16 个的实例池初始容量', () => {
    const init: SimInit = { seed: 1, levelId: 'm1', mode: { volley: 'lift', invincible: true }, tuning: { shotDamage: 0, lockTicks: 1e9 } }
    const sim = createSim(init), peak: Record<string, number> = {}
    while (sim.snapshot.status === 'playing') {
      sim.step(IDLE_INPUT)
      const now: Record<string, number> = {}
      for (const e of sim.snapshot.entities) now[e.kind] = (now[e.kind] ?? 0) + 1
      for (const k in now) peak[k] = Math.max(peak[k] ?? 0, now[k])
    }
    for (const kind of Object.keys(CATALOG.kinds)) {
      if (['shot', 'bullet', 'flak', 'gunship'].includes(kind)) continue
      expect(peak[kind] ?? 0, kind).toBeLessThanOrEqual(16)
    }
  })

  it('净距小于 0 与受击判定同义', () => {
    const sim = createSim({ seed: 1, levelId: 'm1' })
    const events: SimEvent[] = []
    let hits = 0
    while (sim.snapshot.status === 'playing') {
      const guarded = sim.snapshot.player.invuln > 1
      sim.step(IDLE_INPUT)
      events.length = 0
      sim.drainEvents(events)
      const hit = events.find((e) => e.t === 'playerHit')
      if (hit) hits++
      // 命中的弹在同一 tick 移除，所以未受击、无保护时画面上不应还有重叠的危险物。
      else if (!guarded) expect(clearance(sim.snapshot)).toBeGreaterThanOrEqual(0)
    }
    expect(hits).toBe(3)
  })
})

const wingSpawns = (kind: string) => LEVEL_M1.spawns.filter((x) => x.spec.type === 'drone' && x.spec.kind === kind)
const spawnX = (x: (typeof LEVEL_M1.spawns)[number]) => (x.spec as { x: number }).x

describe('三种新敌机', () => {
  it('逐架统计与关卡表、结算一致', () => {
    for (const style of styles) {
      const logs = wingLogs(flights[style])
      for (const kind of WINGS) expect(logs.filter((x) => x.kind === kind)).toHaveLength(wingSpawns(kind).length)
      expect(logs.filter((x) => x.first >= 0).every((x) => x.attacks > 0 && x.first > x.spawn)).toBe(true)
      expect(logs.reduce((n, x) => n + x.bodyHits + x.shotHits, 0)).toBeLessThanOrEqual(flights[style].final.stats!.hitsTaken)
    }
  })

  it('枪骑在预警开始时瞄准玩家，之后玩家怎么动都不改向，冲刺位移等于预警向量', () => {
    const still = checkPikes()
    const swept = checkPikes((s) => ({ ...IDLE_INPUT, axisX: s.tick % 160 < 80 ? 1 : -1 }))
    for (const list of [still, swept]) {
      expect(list).toHaveLength(wingSpawns('pike').length)
      for (const c of list) {
        expect(c.warnTicks).toBe(PIKE_WARNING_TICKS)
        expect(c.aimError).toBeLessThan(1e-6)
        expect(c.drift).toBeLessThan(1e-9)
        expect(c.stayHit).toBe(true) // 停在预警时的位置必被撞，预警不是虚张声势
      }
    }
    expect(swept.map((c) => c.heading)).not.toEqual(still.map((c) => c.heading))
  })

  it('在预警开始、中途、起飞当刻跳转，续飞结果不变', () => {
    const replay = flights.snap
    const { inputs } = runReplay(replay)
    const dives = wingLogs(replay).filter((x) => x.kind === 'pike' && x.first >= 0)
    expect(dives.length).toBeGreaterThan(0)
    for (const { first, id } of [dives[0], dives[dives.length - 1]]) {
      for (const back of [PIKE_WARNING_TICKS, 20, 1, 0]) {
        const { sim, recorder } = jumpTo(replay, first - back)
        expect(sim.snapshot.entities.find((e) => e.id === id)?.dash?.inTicks).toBe(back)
        for (const input of inputs.slice(first - back)) recorder.step(sim, input)
        expect(recorder.finish(sim).final).toEqual(replay.final)
      }
    }
  })

  it('双砧：手稳可以留在两列之间，手抖超过通道就会中弹；向外绕行对慢手也安全', () => {
    const sum = (act: () => Parameters<typeof drill>[2]) =>
      wingSpawns('bastion').reduce((n, x) => n + drill(x, spawnX(x), act()).shot, 0)
    expect(sum(() => laneKeeper(3))).toBe(0)
    expect(sum(() => laneKeeper(8))).toBeGreaterThan(0)
    expect(sum(() => makePilot({ style: 'gun', delay: 24, speed: 3 }).act)).toBe(0)
  })
})

describe('四组对照只在内存里', () => {
  it('B 只改旗舰核心，C 只给装甲僚机加开火，D 是两者之和，刷出时刻不变', () => {
    const [a, b, c, d] = (['A', 'B', 'C', 'D'] as const).map((v) => variantLevel(v, LEVEL_M1).spawns)
    expect(a).toEqual(LEVEL_M1.spawns)
    for (const list of [b, c, d]) expect(list.map((x) => x.tick)).toEqual(a.map((x) => x.tick))
    const changed = (list: typeof a) => list.flatMap((x, i) => (JSON.stringify(x) === JSON.stringify(a[i]) ? [] : [i]))
    expect(changed(b)).toHaveLength(1)
    expect(b[changed(b)[0]].spec).toMatchObject({ type: 'gunship', name: 'flagship', core: { hp: 8 } })
    expect(changed(c).length).toBeGreaterThan(0)
    for (const i of changed(c)) {
      const before = a[i].spec, after = c[i].spec
      expect(before).toMatchObject({ type: 'drone' })
      expect({ ...after, fire: undefined }).toEqual({ ...before, fire: undefined })
    }
    expect(changed(d)).toEqual([...changed(b), ...changed(c)].sort((x, y) => x - y))
  })

  it('对照跑完或中途抛错后，正式关卡表都会还原', () => {
    const before = fingerprint('m1')
    expect(withVariant('D', () => fingerprint('m1'))).not.toBe(before)
    expect(() => withVariant('B', () => { throw Error('stop') })).toThrow('stop')
    expect(LEVELS.m1).toBe(LEVEL_M1)
    expect(fingerprint('m1')).toBe(before)
  })
})
