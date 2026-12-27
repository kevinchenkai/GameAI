import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CONTRACT_VERSION, IDLE_INPUT, type Replay, type SimEvent } from '../../src/contract'
import { createRecorder, createSim, runReplay } from '../../src/sim'
import type { SimImpl } from '../../src/sim/sim'
import { BOTS } from '../../tools/sim/bots'
import { runBot } from '../../tools/sim/common'

const load = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Replay

/** 渲染端识别「截断蓄能」时用的窗口，与 Codex 的蓄能动画一致（开火前 30 tick）。 */
const CHARGE = 30

interface ShipFrame { id: number; fireIn: number; trans: number; harmful: boolean; x: number; px: number; y: number; py: number; fireTimer: number }
interface Trace {
  /** tick → 该 tick 快照里的炮舰视图。 */
  ships: Map<number, ShipFrame[]>
  /** tick → 该 tick 产生的事件。 */
  events: Map<number, SimEvent[]>
  /** 非炮舰实体出现过的 fireIn 取值。 */
  otherFireIn: Set<number>
  check: ReturnType<typeof runReplay>
}

function trace(replay: Replay): Trace {
  const ships = new Map<number, ShipFrame[]>()
  const events = new Map<number, SimEvent[]>()
  const otherFireIn = new Set<number>()
  const buf: SimEvent[] = []
  const check = runReplay(replay, {
    onStep(sim) {
      buf.length = 0
      sim.drainEvents(buf)
      const s = sim.snapshot
      events.set(s.tick, [...buf])
      const internal = (sim as SimImpl).world.entities
      const list: ShipFrame[] = []
      for (const e of s.entities) {
        if (e.kind !== 'gunship') { otherFireIn.add(e.fireIn); continue }
        const fireTimer = internal.find(x => x.id === e.id)!.fireTimer
        list.push({ id: e.id, fireIn: e.fireIn, trans: e.trans, harmful: e.harmful, x: e.x, px: e.px, y: e.y, py: e.py, fireTimer })
      }
      ships.set(s.tick, list)
    },
  })
  return { ships, events, otherFireIn, check }
}

const shipAt = (t: Trace, tick: number, id: number) => t.ships.get(tick)?.find(g => g.id === id)
const fires = (t: Trace, id: number) =>
  [...t.events.values()].flat().filter((e): e is Extract<SimEvent, { t: 'enemyFire' }> => e.t === 'enemyFire' && e.id === id)

/**
 * 参考实现：渲染端识别截断蓄能。
 * tick T 的事件里炮舰死亡（拆核或被击毁）、同 tick 没有它的 enemyFire，且上一 tick 快照的 fireIn 在 [1, CHARGE]。
 */
function truncated(t: Trace, tick: number, ship: number): boolean | null {
  const ev = t.events.get(tick) ?? []
  const died = ev.some(e => (e.t === 'coreBreak' && e.ship === ship) || (e.t === 'kill' && e.kind === 'gunship' && e.id === ship))
  if (!died) return null
  if (ev.some(e => e.t === 'enemyFire' && e.id === ship)) return false
  const n = shipAt(t, tick - 1, ship)?.fireIn ?? -1
  return n >= 1 && n <= CHARGE
}

/** 对任意回放成立的不变式：预告的每一发要么准时发生、要么炮舰先死；每一发都被预告过；停火后不再开火。 */
function expectFireInInvariants(t: Trace) {
  expect([...t.otherFireIn]).toEqual(t.otherFireIn.size ? [-1] : [])
  const ids = new Set([...t.ships.values()].flat().map(g => g.id))
  const deathTick = new Map<number, number>()
  for (const [tick, ev] of t.events) for (const e of ev) if (e.t === 'despawn' && e.kind === 'gunship') deathTick.set(e.id, tick)
  for (const id of ids) {
    const fireTicks = new Set(fires(t, id).map(e => e.tick))
    let ceased = false
    for (const [tick, list] of t.ships) {
      const g = list.find(x => x.id === id)
      if (!g) continue
      expect(g.fireIn).not.toBe(0)
      if (g.trans < 1) expect(g.fireIn).toBe(-1)
      if (g.fireIn >= 1) {
        const due = tick + g.fireIn
        const dead = deathTick.get(id)
        // 准时开火，或者在预定 tick 之前（含当 tick 第 3 步拆核）已经死亡。
        expect(fireTicks.has(due) || (dead !== undefined && dead <= due && !fireTicks.has(due))).toBe(true)
        // 预告逐 tick 递减，直到开火那一 tick 跳到下一发。
        const next = shipAt(t, tick + 1, id)
        if (next && !fireTicks.has(tick + 1)) expect(next.fireIn).toBe(g.fireIn - 1)
        // 只要下一发真实存在，fireIn 与参与哈希的 fireTimer 完全一致。
        expect(g.fireIn).toBe(g.fireTimer)
      }
      // 一旦某个已武装的快照报 -1，之后的 tick 不再开火（最后一发那一 tick 的快照本身就报 -1）。
      if (ceased) expect(fireTicks.has(tick)).toBe(false)
      if (g.trans >= 1 && g.fireIn === -1) ceased = true
    }
    for (const f of fireTicks) expect(shipAt(t, f - 1, id)?.fireIn).toBe(1)
  }
}

describe('EntityView.fireIn（接口 0.3.0）', () => {
  it('新录制使用当前接口；fireIn 不进入世界哈希', () => {
    const sim = createSim({ seed: 1, levelId: 'm0' }) as SimImpl
    const rec = createRecorder({ seed: 1, levelId: 'm0' })
    for (let i = 0; i < 700; i++) rec.step(sim, IDLE_INPUT)
    expect(rec.finish(sim).contract).toBe(CONTRACT_VERSION)
    expect(CONTRACT_VERSION).toBe('0.6.0')
    const ship = sim.world.entities.find(e => e.kind === 'gunship')!
    expect(ship.fireIn).toBe(49) // 659 可伤害，749 首发，快照 700
    const before = sim.hash()
    for (const e of sim.world.entities) e.fireIn = 12345
    expect(sim.hash()).toBe(before)
  })

  it('pressure：最后一发之后到撤离前的空档报 -1，2921 不出现假蓄能', () => {
    const t = trace(load('public/replays/pressure.json'))
    expect(t.check.ok).toBe(true)
    expect(t.check.warnings).toEqual([])
    expectFireInInvariants(t)
    const [a, b] = [...new Set([...t.ships.values()].flat().map(g => g.id))]
    expect(fires(t, a).map(e => e.tick)).toEqual([749, 893, 1037, 1181, 1325])
    expect(fires(t, b).map(e => e.tick)).toEqual([2231, 2375, 2519, 2663, 2807])
    expect(shipAt(t, 659, a)!.fireIn).toBe(90)
    expect(shipAt(t, 658, a)!.fireIn).toBe(-1) // 入场最后一帧
    expect(shipAt(t, 1324, a)!.fireIn).toBe(1)
    for (let tick = 1325; tick <= 1400; tick++) expect(shipAt(t, tick, a)!.fireIn).toBe(-1)
    // 周期计时仍在走（参与哈希），按它推算会在 2921 误报「30 tick 后开火」。
    expect(shipAt(t, 2921, b)!.fireTimer).toBe(30)
    for (let tick = 2807; tick <= 2950; tick++) expect(shipAt(t, tick, b)!.fireIn).toBe(-1)
    // -1 不等于开始横移：第二舰 2807 起停火，2939 才开始向左平移。
    const moving = (g: ShipFrame) => g.x !== g.px && g.y === g.py
    expect(moving(shipAt(t, 2938, b)!)).toBe(false)
    expect(moving(shipAt(t, 2939, b)!)).toBe(true)
    expect(moving(shipAt(t, 1379, a)!)).toBe(true)
    expect(shipAt(t, 2938, b)!.harmful).toBe(true)
  })
})

describe('fireIn 不变式：机器人与全部真人回放', () => {
  it('纯主炮与等第 4 锁的机器人（含主炮击毁、满锁拆核）', { timeout: 20000 }, () => {
    for (const bot of [BOTS.shooter(), BOTS['locker-greedy']()]) {
      const t = trace(runBot(bot, { seed: 1, levelId: 'm0' }).replay)
      expect(t.check.ok).toBe(true)
      expectFireInInvariants(t)
    }
  })

  const HUMAN = ['', '-2', '-3', '-4', '-5', '-6', '-7'].map(s => `tests/fixtures/replays/sf2-m0-3600${s}.json`)
    .concat('tests/fixtures/replays/round-06/simulated-hold.json').filter(f => existsSync(f))
  it.skipIf(HUMAN.length === 0)('本机现有的真人回放逐位重放、无版本警告', () => {
    for (const f of HUMAN) {
      const t = trace(load(f))
      expect(t.check.ok, f).toBe(true)
      expect(t.check.warnings, f).toEqual([])
      expectFireInInvariants(t)
    }
  })
})

const R7 = 'tests/fixtures/replays/sf2-m0-3600-7.json'
const SIMS = ['simulated-lift-749', 'simulated-lift-750', 'simulated-hold'].map(n => `tests/fixtures/replays/round-07/${n}.json`)
const haveR7 = [R7, ...SIMS].every(f => existsSync(f))

describe.skipIf(!haveR7)('fireIn 夹具：第七轮首舰拆核与开火的同 tick 边界', () => {
  const [real, lift749, lift750, hold] = [R7, ...SIMS].map(f => trace(load(f)))
  const SHIP1 = 135

  it('四份回放都按 0.2.0 录制，逐位重放、无版本警告，不变式成立', () => {
    for (const t of [real, lift749, lift750, hold]) {
      expect(t.check.ok).toBe(true)
      expect(t.check.warnings).toEqual([])
      expectFireInInvariants(t)
    }
    expect(real.check.sim.hash()).toBe(1652840533)
    expect(lift749.check.sim.hash()).toBe(1652840533)
    expect(lift750.check.sim.hash()).toBe(3433623273)
    expect(hold.check.sim.hash()).toBe(1731853655)
  })

  it('A 实战：716/725/734 三锁，748 拆核，比首发早 1 tick，截断蓄能', () => {
    const locks = [...real.events.values()].flat().filter(e => e.t === 'lockGained' && e.tick < 800).map(e => e.tick)
    expect(locks.slice(-3)).toEqual([716, 725, 734])
    expect(shipAt(real, 747, SHIP1)!.fireIn).toBe(2)
    expect(real.events.get(748)!.some(e => e.t === 'coreBreak' && e.ship === SHIP1)).toBe(true)
    expect(fires(real, SHIP1)).toEqual([])
    expect(real.events.get(748)!.some(e => e.t === 'cancel')).toBe(false)
    expect(truncated(real, 748, SHIP1)).toBe(true)
  })

  it('B 延后 1 tick：749 拆核与预定开火同 tick，拆核（第 3 步）优先，最终哈希与 A 相同但时序不同', () => {
    expect(shipAt(lift749, 748, SHIP1)!.fireIn).toBe(1)
    const ev = lift749.events.get(749)!
    const order = ev.filter(e => ['volley', 'coreBreak', 'kill', 'enemyFire', 'cancel'].includes(e.t)).map(e => e.t)
    expect(order).toEqual(['volley', 'coreBreak', 'kill'])
    expect(fires(lift749, SHIP1)).toEqual([])
    expect(real.events.get(749)!.some(e => e.t === 'coreBreak')).toBe(false)
    expect(truncated(lift749, 749, SHIP1)).toBe(true)
  })

  it('C 延后 2 tick：749 发 4 弹，750 拆核清 4 弹，不算截断', () => {
    expect(shipAt(lift750, 748, SHIP1)!.fireIn).toBe(1)
    expect(fires(lift750, SHIP1).map(e => [e.tick, e.count])).toEqual([[749, 4]])
    expect(shipAt(lift750, 749, SHIP1)!.fireIn).toBe(144)
    const cancel = lift750.events.get(750)!.find((e): e is Extract<SimEvent, { t: 'cancel' }> => e.t === 'cancel')!
    expect([cancel.owner, cancel.shards]).toEqual([SHIP1, 4])
    expect(truncated(lift750, 750, SHIP1)).toBe(false)
  })

  it('D 四锁模拟：2229 三锁、2231 开火 5 发、2324 第四锁、2344 四锁拆核清 3 弹、2503 超时齐射', () => {
    const all = [...hold.events.values()].flat()
    const id = all.find((e): e is Extract<SimEvent, { t: 'spawn' }> => e.t === 'spawn' && e.kind === 'gunship' && e.tick === 2100)!.id
    expect(fires(hold, id).map(e => [e.tick, e.count])).toEqual([[2231, 5]])
    const lock = (tick: number) => all.find((e): e is Extract<SimEvent, { t: 'lockGained' }> => e.t === 'lockGained' && e.tick === tick)!
    expect(lock(2229).total).toBe(3)
    expect(lock(2324).total).toBe(4)
    const volleys = all.filter((e): e is Extract<SimEvent, { t: 'volley' }> => e.t === 'volley' && e.tick >= 2300)
    expect(volleys.slice(0, 2).map(v => [v.tick, v.cause, v.locks])).toEqual([[2344, 'lift', 4], [2503, 'timeout', 1]])
    const cancel = hold.events.get(2344)!.find((e): e is Extract<SimEvent, { t: 'cancel' }> => e.t === 'cancel')!
    expect(cancel.shards).toBe(3)
    expect(hold.check.sim.snapshot.result).toMatchObject({ score: 8230, hitsTaken: 0 })
    // 四锁拆核时下一发还差 32 tick，刚好在 30 tick 蓄能窗口之外。
    expect(shipAt(hold, 2343, id)!.fireIn).toBe(32)
    expect(truncated(hold, 2344, id)).toBe(false)
    // 实战第二舰 2251 拆核：下一发 2375，也不在窗口内。
    expect(shipAt(real, 2250, id)!.fireIn).toBe(125)
    expect(truncated(real, 2251, id)).toBe(false)
  })
})
