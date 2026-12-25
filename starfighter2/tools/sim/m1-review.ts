// M1 独立复核（docs/design/review-m1-180.md 的数据来源）。只读：结果全部打印到终端，不写任何文件。
//   npx tsx tools/sim/m1-review.ts stats  [--level m1]              逐分钟入场 / 峰值 / 伤害 / 升级，逐 10 秒节奏，逐舰
//   npx tsx tools/sim/m1-review.ts wings  [--pilot still|clean|delayed|clumsy]  新敌机逐型：先被击毁 / 出手 / 近身 / 受击
//   npx tsx tools/sim/m1-review.ts pike                             枪骑预警方向与实际冲刺逐架核对
//   npx tsx tools/sim/m1-review.ts drill                            单架隔离躲避实验，双砧两列之间的可用宽度
//   npx tsx tools/sim/m1-review.ts ab     [--only A,B]              四组对照。A 现版 B 旗舰 8 血 C 装甲僚机开火 D 两项
//   npx tsx tools/sim/m1-review.ts replay <回放.json> …             同一套统计用于真人回放，每局一行
//   npx tsx tools/sim/m1-review.ts hold   [--level m1]              定点不动、只瞄不躲能否通关
//   npx tsx tools/sim/m1-review.ts human  [--level m1] [--runs 24]  带反应延迟和手抖的代理玩家（未经真人标定）
//   npx tsx tools/sim/m1-review.ts route  [--level m1] [--speed 5] [--beam 8] [--floor 40]  最大净距无伤路线与最危险窗口
//   npx tsx tools/sim/m1-review.ts four   [--style snap|hold] [--speed 3] [--floor 4]  双炮台、偏置核心的可选四锁，旗舰四血单列
// 除 replay 外都可加 --variant B|C|D：只在本进程内存里替换关卡，用完还原，不改任何文件。
// 首行打印数据指纹：关卡、升级表、调参或单位目录变了，指纹就变，不同指纹的数字不能混用。
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  DRAG_UNIT, IDLE_INPUT, TICK_HZ, type EntityId, type EntityKind, type EntityView, type InputIntent,
  type LevelId, type Replay, type SimEvent, type SimSnapshot, type Tuning,
} from '../../src/contract'
import { CATALOG, createRecorder, createSim, DEFAULT_TUNING, runReplay, UPGRADES } from '../../src/sim'
import { Hasher } from '../../src/sim/core/hash'
import { defineLevel, LEVELS, type LevelDef, type SpawnRecord } from '../../src/sim/data/levels'
import { createLevelSim, getLevel, type SimImpl } from '../../src/sim/sim'
import { fmtTime, parseArgs } from './common'

const T = DEFAULT_TUNING
const MINUTE = 60 * TICK_HZ
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const clampX = (x: number) => clamp(x, T.boundsLeft, T.boundsRight)
const clampY = (y: number) => clamp(y, T.boundsTop, T.boundsBottom)

/** 关卡、升级表、调参、单位目录的指纹（不含系统代码，弹道和行为改动仍要看 sim 版本）。 */
export function fingerprint(levelId: LevelId) {
  return new Hasher().str(JSON.stringify([getLevel(levelId), UPGRADES, T, CATALOG])).value().toString(16).padStart(8, '0')
}

// ---------- 对照组（只在内存里） ----------

/** B12 与 tail 是参考组：旗舰 12 血；173 秒恢复成换双砧之前的三架无人机。 */
export type Variant = 'A' | 'B' | 'C' | 'D' | 'B12' | 'tail'
const TAIL = 173 * TICK_HZ

export function variantLevel(v: Variant, base: LevelDef): LevelDef {
  const coreHp = v === 'B' || v === 'D' ? 8 : v === 'B12' ? 12 : 0
  let wing = 0
  let spawns = base.spawns.map(({ tick, spec }): SpawnRecord => {
    if (coreHp && spec.type === 'gunship' && spec.name === 'flagship') return { tick, spec: { ...spec, core: { ...spec.core, hp: coreHp } } }
    // 装甲护卫每队两架僚机：第一架 24 tick、第二架 48 tick 后首发，其余参数同普通护卫。
    if ((v === 'C' || v === 'D') && spec.type === 'drone' && !spec.kind && !spec.fire && (spec.hp ?? 0) > CATALOG.kinds.drone.hp) {
      return { tick, spec: { ...spec, fire: { first: wing++ % 2 ? 48 : 24, interval: 114, speed: 165 / TICK_HZ } } }
    }
    return { tick, spec }
  })
  if (v === 'tail') {
    spawns = spawns.filter(x => x.tick < TAIL)
    for (let i = 0; i < 3; i++) spawns.push({ tick: TAIL + 21 * i, spec: { type: 'drone', x: 238, y: 70, enterTicks: 40, vx: 0, vy: 96 / TICK_HZ, swayAmp: 18, swayPeriod: 120 } })
  }
  return defineLevel(base.id, base.length / TICK_HZ, spawns)
}

/** 在 fn 执行期间把 m1 换成对照组，之后一定还原。 */
export function withVariant<R>(v: Variant, fn: () => R): R {
  if (v === 'A') return fn()
  const table = LEVELS as Record<string, LevelDef>, saved = table.m1
  table.m1 = variantLevel(v, saved)
  try { return fn() } finally { table.m1 = saved }
}

export function move(dx: number, dy: number): InputIntent {
  const k = DRAG_UNIT / T.dragSensitivity
  return { ...IDLE_INPUT, dragDx: Math.round(dx * k), dragDy: Math.round(dy * k), pointerDown: true }
}

/** 机心到最近危险物边缘的净距（逻辑像素），没有危险物时为 Infinity。小于 0 即受击。 */
export function clearance(s: SimSnapshot): number {
  let best = Infinity
  for (const e of s.entities) {
    if (!e.harmful || e.band !== 'plane') continue
    best = Math.min(best, Math.hypot(e.x - s.player.x, e.y - s.player.y) - e.radius - s.player.coreR)
  }
  return best
}

// ---------- 代理玩家 ----------

export interface Pilot {
  name: string
  tuning?: Partial<Tuning>
  act(s: SimSnapshot): InputIntent
}

const RAYS: Array<[number, number]> = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)])

/** 在候选速度里选未来 24 tick 最安全、又最接近目标点的一个。 */
function steer(s: SimSnapshot, hazards: Array<Readonly<EntityView>>, gx: number, gy: number, max: number): [number, number] {
  const p = s.player
  const far = Math.hypot(gx - p.x, gy - p.y)
  const g = far > max ? max / far : 1
  const options: Array<[number, number]> = [[(gx - p.x) * g, (gy - p.y) * g], [0, 0]]
  for (const [x, y] of RAYS) options.push([x * max, y * max], [x * max / 2, y * max / 2])
  let best = options[0], top = -Infinity
  for (const [vx, vy] of options) {
    let danger = 0
    for (let k = 1; k <= 24; k++) {
      const x = clampX(p.x + vx * k), y = clampY(p.y + vy * k)
      for (const h of hazards) {
        const safe = h.radius + p.coreR + 10
        const d2 = (h.x + (h.x - h.px) * k - x) ** 2 + (h.y + (h.y - h.py) * k - y) ** 2
        if (d2 < safe * safe) danger += (25 - k) * (1 - Math.sqrt(d2) / safe)
      }
    }
    const score = -danger * 40 - Math.hypot(gx - clampX(p.x + vx * 4), gy - clampY(p.y + vy * 4))
    if (score > top) { top = score; best = [vx, vy] }
  }
  return best
}

const planeTarget = (s: SimSnapshot) => {
  const list = s.entities.filter(e => e.band === 'plane' && e.trans >= 1 && e.y < s.player.y - 80)
  return list.find(e => e.kind === 'gunship') ??
    list.filter(e => unitOf(e)).sort((a, b) => Math.abs(a.x - s.player.x) - Math.abs(b.x - s.player.x))[0]
}

const PRIORITY: Partial<Record<EntityKind, number>> = { core: 0, turret: 1, mine: 2 }
const lockTarget = (s: SimSnapshot) => s.entities
  .filter(e => e.targetable && e.locks < e.hp && e.y > 20 && e.y < 540)
  .sort((a, b) => PRIORITY[a.kind]! - PRIORITY[b.kind]! || Math.abs(a.x - s.player.x) - Math.abs(b.x - s.player.x))[0]

export interface PilotOptions {
  /** gun：禁用锁定；snap：有目标可被击毁就齐射；hold：从不手动发射，等满四锁或超时。 */
  style: 'gun' | 'snap' | 'hold'
  /** 每 tick 最大位移。 */
  speed?: number
  /** 新出现的危险物要过多少 tick 才会被注意到。 */
  delay?: number
  /** 瞄准点误差（像素）与随机种子。 */
  noise?: number
  seed?: number
  /** 每隔多少 tick 才重新决定一次方向，期间保持原来的动作。 */
  every?: number
  /** 机体格数。给很大的值可以让每局都飞完，便于比较受击次数。 */
  hull?: number
  /** 没有锁定目标时停留的高度。 */
  y?: number
}

export const DELAYED = { delay: 15, speed: 5, noise: 30 }
export const CLUMSY = { delay: 24, speed: 3.5, noise: 45, every: 12 }

export function makePilot(o: PilotOptions): Pilot {
  const { style, speed = 6, delay = 0, noise = 0, every = 1 } = o
  let rnd = (o.seed ?? 1) >>> 0
  const random = () => (rnd = (Math.imul(rnd, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const seen = new Map<EntityId, number>()
  let ox = 0, oy = 0, last = move(0, 0)
  const tuning: Partial<Tuning> = { ...(style === 'gun' ? { lockTicks: 1e9 } : {}), ...(o.hull ? { hullMax: o.hull } : {}) }
  return {
    name: style,
    tuning: Object.keys(tuning).length ? tuning : undefined,
    act(s) {
      const hazards = s.entities.filter(e => e.harmful && e.band === 'plane')
      for (const h of hazards) if (!seen.has(h.id)) seen.set(h.id, s.tick)
      const noticed = hazards.filter(h => s.tick - seen.get(h.id)! >= delay)
      if (noise && s.tick % 12 === 0) { ox = (random() * 2 - 1) * noise; oy = (random() * 2 - 1) * noise }
      if (s.tick % every) return last
      const below = style === 'gun' ? undefined : lockTarget(s)
      const above = planeTarget(s)
      const gx = (below ?? above)?.x ?? 240, gy = below ? clampY(below.y + T.reticleOffset) : o.y ?? 600
      const [vx, vy] = steer(s, noticed, clampX(gx + ox), clampY(gy + oy), speed)
      const input = move(vx, vy)
      last = input
      // 满锁也立刻放：目标血量高于锁数上限时，不必干等自动发射。
      const ready = style === 'snap' && (s.player.lockTotal >= s.player.lockCap || s.entities.some(e => e.locks > 0 && e.locks >= e.hp))
      return ready ? { ...input, pointerDown: false, fire: 'lift' } : input
    },
  }
}

export function fly(pilot: Pilot, levelId: LevelId, seed = 1): Replay {
  const init = { seed, levelId, ...(pilot.tuning ? { tuning: pilot.tuning } : {}) }
  const sim = createSim(init), rec = createRecorder(init, { pilot: `review:${pilot.name}` })
  while (sim.snapshot.status === 'playing') rec.step(sim, pilot.act(sim.snapshot))
  return rec.finish(sim)
}

// ---------- 统计 ----------

/** 机型从目录读取，新增敌机不用改这里。核心随母舰计，装甲无人机单列。 */
type Unit = EntityKind | 'armored'
const UNITS: Unit[] = (Object.keys(CATALOG.kinds) as EntityKind[])
  .filter(k => !['core', 'shot', 'bullet', 'flak'].includes(k)).flatMap((k): Unit[] => (k === 'drone' ? [k, 'armored'] : [k]))
const zero = () => Object.fromEntries(UNITS.map(u => [u, 0])) as Record<Unit, number>
const unitOf = (e: { kind: EntityKind; hpMax: number }): Unit | null =>
  e.kind === 'drone' && e.hpMax > CATALOG.kinds.drone.hp ? 'armored' : UNITS.includes(e.kind) ? e.kind : null

export interface Span {
  from: number
  entered: Record<Unit, number>
  peak: Record<Unit, number>
  /** 同屏全部敌方单位、敌弹（含浮升弹）峰值。 */
  peakUnits: number
  peakShots: number
  killed: Record<Unit, number>
  /** 有效伤害：双管、翼炮、齐射。 */
  barrel: number
  wing: number
  lock: number
  fired: number
  hits: number
  minClear: number
  minClearTick: number
  /** 场上既没有单位也没有敌弹的 tick 数。 */
  quiet: number
}

const span = (from: number): Span => ({
  from, entered: zero(), peak: zero(), peakUnits: 0, peakShots: 0, killed: zero(),
  barrel: 0, wing: 0, lock: 0, fired: 0, hits: 0, minClear: Infinity, minClearTick: -1, quiet: 0,
})

export interface Ship { spawn: number; hp: number; volleys: number; end: number; by: 'shot' | 'lock' | 'escaped' | 'alive' }
export interface Upgrade { level: number; tick: number; kills: number }
export interface Report {
  status: string
  tick: number
  score: number
  hits: number
  minutes: Span[]
  tens: Span[]
  upgrades: Upgrade[]
  volleys: number[]
  /** 打在两个以上目标上的四锁次数（可选四锁）。 */
  shared: number
  ships: Ship[]
}

/** 重放一局并统计。关卡刷出和敌方开火从事件取，翼炮按弹道横向速度识别。 */
export function measure(replay: Replay): Report {
  const minutes: Span[] = [], tens: Span[] = [], upgrades: Upgrade[] = [], volleys: number[] = []
  const ships = new Map<EntityId, Ship>()
  const kinds = new Map<EntityId, Unit>(), wings = new Set<EntityId>()
  const events: SimEvent[] = []
  let level = 1, shared = 0
  const check = runReplay(replay, {
    onStep(sim) {
      const s = sim.snapshot, i = s.tick - 1
      events.length = 0
      sim.drainEvents(events)
      const spans = [minutes, tens].map((list, k) => {
        const size = k ? 10 * TICK_HZ : MINUTE, n = Math.floor(i / size)
        return list[n] ??= span(n * size)
      })
      const each = (f: (x: Span) => void) => spans.forEach(f)
      const alive = zero()
      let shots = 0, units = 0
      for (const e of s.entities) {
        const u = unitOf(e)
        if (u) { alive[u]++; units++; if (!kinds.has(e.id)) { kinds.set(e.id, u); each(x => x.entered[u]++); if (u === 'gunship') ships.set(e.id, { spawn: s.tick, hp: e.hpMax, volleys: 0, end: -1, by: 'alive' }) } }
        else if (e.kind === 'bullet' || e.kind === 'flak') shots++
        else if (e.kind === 'shot' && e.x !== e.px) wings.add(e.id)
      }
      const clear = clearance(s)
      let lastHit: EntityId = 0
      for (const e of events) {
        if (e.t === 'despawn' && e.kind === 'shot' && e.reason === 'hit') lastHit = e.id
        else if (e.t === 'damage') {
          // 过量伤害不计：hp 已截到 0，用剩余血量反推不出来，单发伤害恒为 1，只有齐射可能溢出，而锁数不会超过 hp。
          const by = e.by === 'lock' ? 'lock' : wings.has(lastHit) ? 'wing' : 'barrel'
          each(x => { x[by] += e.amount })
        } else if (e.t === 'kill') { const u = kinds.get(e.id); if (u) each(x => x.killed[u]++); const ship = ships.get(e.id); if (ship) { ship.end = e.tick; ship.by = e.by } }
        else if (e.t === 'enemyFire') { each(x => { x.fired += e.count }); const ship = ships.get(e.id); if (ship) ship.volleys++ }
        else if (e.t === 'playerHit') each(x => x.hits++)
        else if (e.t === 'despawn' && e.reason === 'offscreen') { const ship = ships.get(e.id); if (ship) { ship.end = e.tick; ship.by = 'escaped' } }
        else if (e.t === 'volley') { volleys.push(e.locks); if (e.locks === 4 && e.hits.length > 1) shared++ }
      }
      each(x => {
        for (const u of UNITS) x.peak[u] = Math.max(x.peak[u], alive[u])
        x.peakUnits = Math.max(x.peakUnits, units)
        x.peakShots = Math.max(x.peakShots, shots)
        if (clear < x.minClear) { x.minClear = clear; x.minClearTick = s.tick }
        if (!units && !shots) x.quiet++
      })
      const now = s.player.weaponLevel ?? 1
      if (now !== level) { level = now; upgrades.push({ level, tick: s.tick, kills: s.player.defeated ?? 0 }) }
    },
  })
  if (!check.ok) throw Error('回放重放不一致')
  return {
    status: replay.final.status, tick: replay.final.tick, score: replay.final.stats?.score ?? 0,
    hits: replay.final.stats?.hitsTaken ?? 0, minutes, tens, upgrades, volleys, shared, ships: [...ships.values()],
  }
}

const list = (r: Record<Unit, number>) => UNITS.map(u => String(r[u]).padStart(3)).join(' ')
const heads = UNITS.map(u => u.slice(0, 3)).join(' ')
const px = (v: number) => (Number.isFinite(v) ? v.toFixed(1) : '—')

export function printReport(name: string, r: Report) {
  console.log(`\n[${name}] ${r.status} @ ${fmtTime(r.tick)}  得分 ${r.score}  受击 ${r.hits}  齐射 ${r.volleys.length} 次，其中四锁 ${r.volleys.filter(n => n === 4).length}`)
  console.log('  升级 ' + (r.upgrades.map(u => `L${u.level} t${u.tick}（${fmtTime(u.tick)}，击毁 ${u.kills}）`).join('  ') || '无'))
  console.log(`  分钟  入场 ${heads} | 峰值 ${heads} | 单位 敌弹 | 击毁 | 双管 翼炮 齐射 | 发弹 受击 最近净距`)
  r.minutes.forEach((m, i) => console.log(`  ${i + 1}     ${list(m.entered)} | ${list(m.peak)} | ${m.peakUnits} ${m.peakShots} | ${Object.values(m.killed).reduce((a, b) => a + b)} | ${m.barrel} ${m.wing} ${m.lock} | ${m.fired} ${m.hits} ${px(m.minClear)} @t${m.minClearTick}`))
  console.log('  炮舰 ' + r.ships.map(x => `${x.spawn / TICK_HZ}s/${x.hp}血：${x.by}${x.end < 0 ? '' : ' 入场后 ' + ((x.end - x.spawn) / TICK_HZ).toFixed(1) + 's'}，开火 ${x.volleys} 轮`).join('  '))
  console.log('  每10秒 入场/击毁/发弹/最近净距/空场tick：' + r.tens.map(x => {
    const sum = (v: Record<Unit, number>) => Object.values(v).reduce((a, b) => a + b)
    return `${x.from / TICK_HZ}s ${sum(x.entered)}/${sum(x.killed)}/${x.fired}/${px(x.minClear)}/${x.quiet}`
  }).join('  '))
}

// ---------- 新敌机 ----------

export const WINGS = ['manta', 'pike', 'bastion'] as const
type Wing = typeof WINGS[number]
export interface WingLog {
  id: EntityId
  kind: Wing
  spawn: number
  /** 第一次出手（开火或起飞冲刺）的 tick，-1 表示没有机会。 */
  first: number
  attacks: number
  end: number
  by: 'shot' | 'escaped' | 'alive'
  /** 机体最近净距；它的子弹里最近的一发净距。 */
  body: number
  shot: number
  bodyHits: number
  shotHits: number
}

/** 逐架记录新敌机。受击按 playerHit.by 归因，子弹再按 owner 归到射手。 */
export function wingLogs(replay: Replay): WingLog[] {
  const logs = new Map<EntityId, WingLog>(), owner = new Map<EntityId, EntityId>(), events: SimEvent[] = []
  runReplay(replay, {
    onStep(sim) {
      const s = sim.snapshot, p = s.player
      events.length = 0
      sim.drainEvents(events)
      for (const e of events) {
        if (e.t === 'spawn' && (WINGS as readonly string[]).includes(e.kind)) {
          logs.set(e.id, { id: e.id, kind: e.kind as Wing, spawn: e.tick, first: -1, attacks: 0, end: -1, by: 'alive', body: Infinity, shot: Infinity, bodyHits: 0, shotHits: 0 })
        }
      }
      for (const e of s.entities) {
        const log = logs.get(e.kind === 'bullet' ? e.owner : e.id)
        if (!log) continue
        const gap = Math.hypot(e.x - p.x, e.y - p.y) - e.radius - p.coreR
        if (e.kind === 'bullet') { owner.set(e.id, e.owner); log.shot = Math.min(log.shot, gap) }
        else if (e.harmful) log.body = Math.min(log.body, gap)
        if (e.dash?.inTicks === 0 && log.first < 0) { log.first = s.tick; log.attacks = 1 }
      }
      for (const e of events) {
        if (e.t === 'enemyFire') { const log = logs.get(e.id); if (log) { log.attacks++; if (log.first < 0) log.first = e.tick } }
        else if (e.t === 'playerHit') {
          const direct = logs.get(e.by), shooter = logs.get(owner.get(e.by) ?? 0)
          if (direct) { direct.bodyHits++; direct.body = Math.min(direct.body, 0) }
          else if (shooter) { shooter.shotHits++; shooter.shot = Math.min(shooter.shot, 0) }
        } else if (e.t === 'kill') { const log = logs.get(e.id); if (log) { log.end = e.tick; log.by = 'shot' } }
        else if (e.t === 'despawn' && e.reason === 'offscreen') { const log = logs.get(e.id); if (log) { log.end = e.tick; log.by = 'escaped' } }
      }
    },
  })
  return [...logs.values()]
}

const NEAR = 16
function printWings(name: string, replays: Replay[]) {
  const logs = replays.flatMap(wingLogs)
  const total = replays.reduce((n, r) => n + (r.final.stats?.hitsTaken ?? 0), 0)
  console.log(`\n[${name}] ${replays.length} 局，全部来源受击 ${total}`)
  for (const kind of WINGS) {
    const all = logs.filter(x => x.kind === kind), acted = all.filter(x => x.first >= 0)
    const early = all.filter(x => x.by === 'shot' && x.first < 0)
    const lives = all.filter(x => x.by === 'shot').map(x => x.end - x.spawn).sort((a, b) => a - b)
    const n = (f: (x: WingLog) => number) => all.reduce((sum, x) => sum + f(x), 0)
    console.log(`  ${kind.padEnd(8)} 入场 ${all.length} | 出手前击毁 ${early.length}（${(100 * early.length / all.length).toFixed(0)}%） 出手 ${acted.length} 架 ${n(x => x.attacks)} 次 | 最终击毁 ${lives.length}，存活中位 ${lives.length ? lives[lives.length >> 1] : '—'} tick | 近身 <${NEAR}px：机体 ${all.filter(x => x.body < NEAR).length} 弹 ${all.filter(x => x.shot < NEAR).length} | 受击：机体 ${n(x => x.bodyHits)} 弹 ${n(x => x.shotHits)}`)
  }
}

export interface PikeCheck { spawn: number; warn: number; dash: number; warnTicks: number; heading: number; aimError: number; drift: number; stayHit: boolean }

/** 无敌、零伤害地飞一局，逐架核对：预警向量是否指向当时的玩家、冲刺逐 tick 位移是否等于预警向量。 */
export function checkPikes(act: (s: SimSnapshot) => InputIntent = () => IDLE_INPUT): PikeCheck[] {
  const sim = createSim({ seed: 1, levelId: 'm1', mode: { volley: 'lift', invincible: true }, tuning: { shotDamage: 0, lockTicks: 1e9 } })
  const born = new Map<EntityId, number>(), out = new Map<EntityId, PikeCheck & { vx: number; vy: number; px: number; py: number }>()
  while (sim.snapshot.status === 'playing') {
    sim.step(act(sim.snapshot))
    const s = sim.snapshot, p = s.player
    for (const e of s.entities) {
      if (e.kind !== 'pike') continue
      if (!born.has(e.id)) born.set(e.id, s.tick)
      if (!e.dash) continue
      let c = out.get(e.id)
      if (!c) {
        const { vx, vy } = e.dash
        const cross = Math.abs((p.x - e.x) * vy - (p.y - e.y) * vx) / Math.hypot(vx, vy)
        c = { spawn: born.get(e.id)!, warn: s.tick, dash: -1, warnTicks: -1, heading: Math.atan2(vx, vy) * 180 / Math.PI, aimError: cross, drift: 0, stayHit: false, vx, vy, px: p.x, py: p.y }
        out.set(e.id, c)
      }
      c.drift = Math.max(c.drift, Math.abs(e.dash.vx - c.vx), Math.abs(e.dash.vy - c.vy))
      if (e.dash.inTicks > 0) c.drift = Math.max(c.drift, s.tick > c.warn ? Math.hypot(e.x - e.px, e.y - e.py) : 0)
      else {
        if (c.dash < 0) { c.dash = s.tick; c.warnTicks = s.tick - c.warn }
        c.drift = Math.max(c.drift, Math.abs(e.x - e.px - c.vx), Math.abs(e.y - e.py - c.vy))
        if (Math.hypot(e.x - c.px, e.y - c.py) < e.radius + p.coreR) c.stayHit = true
      }
    }
  }
  return [...out.values()].map(({ spawn, warn, dash, warnTicks, heading, aimError, drift, stayHit }) => ({ spawn, warn, dash, warnTicks, heading, aimError, drift, stayHit }))
}

/** 只留一架敌机的空关卡，不能被击毁，看单架攻击本身好不好躲。 */
function soloLevel(record: SpawnRecord): LevelDef {
  return defineLevel('drill', 12, [{ tick: 60, spec: record.spec }])
}

export interface Drill { body: number; shot: number; attacks: number }
export function drill(record: SpawnRecord, startX: number, act: (s: SimSnapshot) => InputIntent, startY = 600): Drill {
  const sim = createLevelSim({ seed: 1, levelId: 'm1', tuning: { shotDamage: 0, lockTicks: 1e9, hullMax: 999, spawnX: startX, spawnY: startY } }, soloLevel(record))
  const events: SimEvent[] = []
  while (sim.snapshot.status === 'playing') sim.step(act(sim.snapshot))
  sim.drainEvents(events)
  const shots = new Set(events.filter(e => e.t === 'spawn' && e.kind === 'bullet').map(e => (e as { id: EntityId }).id))
  const hits = events.filter(e => e.t === 'playerHit')
  const shot = hits.filter(e => shots.has(e.by)).length
  return { body: hits.length - shot, shot, attacks: events.filter(e => e.t === 'enemyFire').length }
}

/** 留在双砧两列之间：横坐标跟着最近一对弹的中线，再叠加幅度 jitter 的缓慢抖动。 */
export function laneKeeper(jitter: number, speed = 5): (s: SimSnapshot) => InputIntent {
  return s => {
    const p = s.player
    const shot = s.entities.filter(e => e.kind === 'bullet' && e.y < p.y + 12).sort((a, b) => b.y - a.y)[0]
    const pair = shot && s.entities.filter(e => e.kind === 'bullet' && Math.abs(e.y - shot.y) < 1)
    const mid = pair?.length === 2 ? (pair[0].x + pair[1].x) / 2 : s.entities.find(e => e.kind === 'bastion')?.x ?? p.x
    return move(clamp(mid + jitter * Math.sin(s.tick / 7) - p.x, -speed, speed), 0)
  }
}

// ---------- 定点与只瞄不躲 ----------

export function holdAt(x: number, y: number, levelId: LevelId, mode: 'still' | 'aim' | 'sweep' = 'still'): Replay {
  return fly({
    name: mode,
    act(s) {
      const goal = mode === 'aim' ? planeTarget(s)?.x ?? x : mode === 'sweep' ? 240 + 200 * Math.sin(s.tick / 90) : x
      return move(clamp(goal - s.player.x, -6, 6), clamp(y - s.player.y, -6, 6))
    },
  }, levelId)
}

// ---------- 最大净距路线 ----------

interface Node { sim: SimImpl; parent: Node | null; input: InputIntent; score: number }
const compass = (speed: number) => [move(0, 0), ...RAYS.filter((_, i) => i % 2 === 0).map(([x, y]) => move(x * speed, y * speed))]

/** 连走 n tick，任意一 tick 净距低于 floor 或受击就返回 null。 */
function advance(from: SimImpl, input: InputIntent, n: number, floor: number): SimImpl | null {
  const sim = from.clone(), hits = sim.world.hitsTaken
  for (let i = 0; i < n && sim.snapshot.status === 'playing'; i++) {
    sim.step(input)
    if (sim.world.hitsTaken > hits || clearance(sim.snapshot) < floor) return null
  }
  return sim
}

export interface Pinch { tick: number; floor: number }

/**
 * 束搜索一条无伤路线，并要求全程净距 ≥ floor。束被淘汰时退回 1.5 秒前，把这一段的要求降低 4 px 再试，
 * 于是得到「要求在哪里守不住、降到多少才过得去」。结果是可行下界：更宽的束可能找到更宽的路。
 */
export function widestRoute(levelId: LevelId, opts: { speed?: number; beam?: number; floor?: number } = {}) {
  const { speed = 5, beam = 8, floor: want = 40 } = opts
  const acts = compass(speed), step = 6
  const root: Node = { sim: createLevelSim({ seed: 1, levelId }, getLevel(levelId)), parent: null, input: acts[0], score: 0 }
  const layers: Node[][] = [[root]]
  const need: number[] = [] // 每个决策层的净距要求
  const pinches: Pinch[] = []
  let won: Node | null = null, open: Pinch | null = null, until = -1
  for (;;) {
    const depth = layers.length - 1
    const best = new Map<string, Node>()
    const min = need[depth] ?? want
    for (const node of layers[depth]) for (const input of acts) {
      const sim = advance(node.sim, input, step, min)
      if (!sim) continue
      const p = sim.snapshot.player
      const score = Math.min(80, clearance(sim.snapshot)) - 0.03 * Math.abs(p.x - 240) - 0.03 * Math.abs(p.y - 560)
      const key = `${Math.floor(p.x / 16)},${Math.floor(p.y / 16)}`
      if ((best.get(key)?.score ?? -Infinity) < score) best.set(key, { sim, parent: node, input, score })
    }
    const next = [...best.values()].sort((a, b) => b.score - a.score).slice(0, beam)
    if (!next.length) {
      const back = Math.max(0, depth - 15), lower = min - 4
      if (lower < -4) return { ok: false as const, failTick: depth * step, pinches }
      for (let d = back; d <= depth + 5; d++) need[d] = Math.min(need[d] ?? want, lower)
      if (open && depth <= until + 10) { open.floor = Math.min(open.floor, lower) }
      else { open = { tick: depth * step, floor: lower }; pinches.push(open) }
      until = depth
      layers.length = back + 1
      continue
    }
    layers.push(next)
    // 旧层只需要保留回退所用的部分；父指针仍串着整条路线，释放不再需要的模拟状态。
    if (depth > 20) for (const n of layers[depth - 20]) (n as { sim: SimImpl | null }).sim = null
    if (next[0].sim.snapshot.status === 'won') { won = next[0]; break }
  }
  const inputs: InputIntent[] = []
  for (let n: Node | null = won; n?.parent; n = n.parent) inputs.push(n.input)
  inputs.reverse()
  const init = { seed: 1, levelId }
  const sim = createSim(init), rec = createRecorder(init, { pilot: 'review:route' })
  for (const input of inputs) for (let i = 0; i < step && sim.snapshot.status === 'playing'; i++) rec.step(sim, input)
  return { ok: true as const, replay: rec.finish(sim), pinches: pinches.sort((a, b) => a.floor - b.floor) }
}

// ---------- 四锁 ----------

export interface Chance {
  name: string
  /** 目标的刷出 tick 与种类。core 指该 tick 出场炮舰的供能器。 */
  targets: Array<{ tick: number; kind: 'turret' | 'core' | 'mine' }>
}

const at = (s: number) => Math.round(s * TICK_HZ)
export const OPTIONAL: Chance[] = [
  { name: '第二舰 + 浮雷（M0 原有）', targets: [{ tick: at(35), kind: 'core' }, { tick: at(36.5), kind: 'mine' }] },
  { name: '双炮台 65 s', targets: [{ tick: at(65), kind: 'turret' }, { tick: at(65.9), kind: 'turret' }] },
  { name: '右偏核 76 s + 浮雷', targets: [{ tick: at(76), kind: 'core' }, { tick: at(77), kind: 'mine' }] },
  { name: '双炮台 97 s', targets: [{ tick: at(97), kind: 'turret' }, { tick: at(98), kind: 'turret' }] },
  { name: '左偏核 101 s + 浮雷', targets: [{ tick: at(101), kind: 'core' }, { tick: at(102.2), kind: 'mine' }] },
  { name: '双炮台 127 s', targets: [{ tick: at(127), kind: 'turret' }, { tick: at(127.85), kind: 'turret' }] },
  { name: '右偏核 136 s + 浮雷', targets: [{ tick: at(136), kind: 'core' }, { tick: at(137), kind: 'mine' }] },
]
export const FORCED: Chance = { name: '旗舰四血核心', targets: [{ tick: at(159), kind: 'core' }] }

export interface FourLock {
  name: string
  tick: number
  /** 三锁 → 四锁间隔（两座炮台时为二锁 → 四锁），以及期间的准星位移。 */
  wait: number
  travel: number
  minClear: number
  /** 从倒数第二个目标锁满起停手不动，四锁是否仍会自己到来。 */
  automatic: boolean
  score: number
}

interface Probe { sim: SimImpl; min: number; loaded: number; lx: number; ly: number; loadedSim: SimImpl | null }

/**
 * 从代理玩家在 startTick 的真实状态出发，用限速移动找最早、零受击的四锁。四把锁必须全部落在给定目标上。
 * 返回 null 表示这个束宽下没有找到。
 */
export function findFourLock(prefix: InputIntent[], chance: Chance, speed: number, floor = 4): FourLock | null {
  const start = chance.targets[0].tick - 30
  const levelId = 'm1' as const
  const root = createLevelSim({ seed: 1, levelId }, getLevel(levelId))
  for (let i = 0; i < start; i++) root.step(prefix[i])
  const acts = compass(speed), step = 4
  const end = Math.max(...chance.targets.map(t => t.tick)) + 480
  const ids = new Set<EntityId>()
  const events: SimEvent[] = []
  let result: FourLock | null = null
  for (const order of chance.targets.length > 1 ? [0, 1] : [0]) {
    let front: Probe[] = [{ sim: root, min: Infinity, loaded: -1, lx: 0, ly: 0, loadedSim: null }]
    let found: FourLock | null = null
    for (let t = start; t < end && front.length && !found; t += step) {
      const best = new Map<string, { probe: Probe; score: number }>()
      for (const node of front) for (const input of acts) {
        const sim = advance(node.sim, input, step, floor)
        if (!sim) continue
        events.length = 0
        sim.drainEvents(events)
        for (const e of events) if (e.t === 'spawn' && chance.targets.some(x => x.tick === e.tick && x.kind === e.kind)) ids.add(e.id)
        const s = sim.snapshot, p = s.player
        const mine = s.entities.filter(e => ids.has(e.id))
        const locks = mine.reduce((n, e) => n + e.locks, 0)
        if (locks !== p.lockTotal) continue // 混入别的目标
        const min = Math.min(node.min, clearance(s))
        const full = mine.filter(e => e.locks > 0 && e.locks >= e.hp).length
        const probe: Probe = { sim, min, loaded: node.loaded, lx: node.lx, ly: node.ly, loadedSim: node.loadedSim }
        if (full && probe.loaded < 0) Object.assign(probe, { loaded: s.tick, lx: p.x, ly: p.y, loadedSim: sim })
        if (!full) Object.assign(probe, { loaded: -1, loadedSim: null })
        if (locks === 4 && !found) {
          const still = probe.loadedSim?.clone()
          let automatic = false // 单目标刚需没有「停手」这一说
          for (let i = 0; still && chance.targets.length > 1 && i < T.holdTimeoutTicks && !automatic && still.snapshot.status === 'playing'; i++) {
            still.step(IDLE_INPUT)
            automatic = still.snapshot.player.lockTotal === 4 && still.world.hitsTaken === sim.world.hitsTaken
          }
          const before = s.score
          const after = sim.clone()
          after.step({ ...IDLE_INPUT, fire: 'lift' })
          found = {
            name: chance.name, tick: s.tick, wait: probe.loaded < 0 ? 0 : s.tick - probe.loaded,
            travel: probe.loaded < 0 ? 0 : Math.hypot(p.x - probe.lx, p.y - probe.ly), minClear: min, automatic,
            score: after.snapshot.score - before,
          }
          break
        }
        const wanted = mine.filter(e => e.locks < e.hp).sort((a, b) => (order ? b.id - a.id : a.id - b.id))[0]
        const reach = wanted ? Math.hypot(wanted.x - p.x, Math.max(wanted.y, 20) + T.reticleOffset - p.y) : 200
        const score = locks * 400 + Math.max(0, ...sim.world.entities.filter(e => ids.has(e.id)).map(e => e.lockTimer)) * 10 - reach + Math.min(30, clearance(s))
        const key = `${Math.floor(p.x / 16)},${Math.floor(p.y / 16)},${locks}`
        if ((best.get(key)?.score ?? -Infinity) < score) best.set(key, { probe, score })
      }
      front = [...best.values()].sort((a, b) => b.score - a.score).slice(0, 24).map(x => x.probe)
    }
    const hit = found as FourLock | null
    if (hit && (!result || hit.tick < result.tick)) result = hit
  }
  return result
}

// ---------- 命令行 ----------

const STYLES = ['gun', 'snap', 'hold'] as const
const middle = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1]

/** 一个对照组：正常代理逐局列出，两种受限代理给汇总。机体设为 999 格，保证每局飞完，再按“前三次受击内是否到终点”算通关。 */
function printVariant(v: Variant, runs: number) {
  console.log(`\n== ${v} ==  指纹 ${fingerprint('m1')}`)
  for (const style of STYLES) {
    const r = measure(fly(makePilot({ style }), 'm1')), ship = r.ships[r.ships.length - 1], last = r.tens[17]
    console.log(`  正常 ${style.padEnd(4)} 受击 ${r.hits} 得分 ${r.score} | 旗舰 ${ship.by} ${((ship.end - ship.spawn) / TICK_HZ).toFixed(1)}s 开火 ${ship.volleys} | 升级 ${r.upgrades.map(u => u.tick).join('/')} | 可选四锁 ${r.shared} | 第 1/2/3 分钟发弹 ${r.minutes.map(m => m.fired).join('/')} | 末 10 秒 空场 ${last.quiet} 发弹 ${last.fired} 净距 ${px(last.minClear)}`)
  }
  for (const [label, limits] of [['延迟', DELAYED], ['吃力', CLUMSY]] as const) for (const style of STYLES) {
    const all = Array.from({ length: runs }, (_, i) => measure(fly(makePilot({ style, ...limits, seed: i + 1, hull: 999 }), 'm1')))
    const mean = (f: (r: Report) => number) => all.reduce((n, r) => n + f(r), 0) / runs
    const between = (a: number, b: number) => mean(r => r.tens.slice(a / 10, b / 10).reduce((n, t) => n + t.hits, 0)).toFixed(2)
    const ships = all.map(r => r.ships[r.ships.length - 1])
    console.log(`  ${label} ${style.padEnd(4)} 受击均值 ${mean(r => r.hits).toFixed(2)}（0–60s ${between(0, 60)} 60–150s ${between(60, 150)} 150–170s ${between(150, 170)} 末10s ${between(170, 180)}） 三格机体可通关 ${all.filter(r => r.hits < 3).length}/${runs} | 旗舰存活中位 ${(middle(ships.map(x => (x.end < 0 ? 10800 : x.end) - x.spawn)) / TICK_HZ).toFixed(1)}s 开火均值 ${(ships.reduce((n, x) => n + x.volleys, 0) / runs).toFixed(1)} | 升级中位 ${[2, 3, 4].map(lv => middle(all.map(r => r.upgrades.find(u => u.level === lv)?.tick ?? 10800))).join('/')} | 可选四锁 ${mean(r => r.shared).toFixed(1)} | 末10秒空场 ${mean(r => r.tens[17].quiet).toFixed(0)}`)
  }
}

function main() {
  const { flags } = parseArgs(process.argv.slice(2))
  withVariant((typeof flags.variant === 'string' ? flags.variant : 'A') as Variant, run)
}

function run() {
  const { flags, positional } = parseArgs(process.argv.slice(2))
  const level = (typeof flags.level === 'string' ? flags.level : 'm1') as LevelId
  const num = (key: string, fallback: number) => (typeof flags[key] === 'string' ? Number(flags[key]) : fallback)
  const began = Date.now()
  if (positional[0] !== 'replay') console.log(`数据指纹 ${level} ${fingerprint(level)}${typeof flags.variant === 'string' ? `（内存对照组 ${flags.variant}）` : ''}`)
  switch (positional[0]) {
    case 'stats':
      for (const style of ['gun', 'snap', 'hold'] as const) printReport(`${level} ${style}`, measure(fly(makePilot({ style }), level)))
      break
    case 'wings': {
      const only = flags.pilot
      if (!only || only === 'still') printWings('原地 9 个位置 y=600，999 格机体', Array.from({ length: 9 }, (_, i) => fly({
        name: 'still', tuning: { hullMax: 999 }, act: s => move(clamp(48 + 48 * i - s.player.x, -6, 6), 0),
      }, level)))
      for (const style of STYLES) {
        if (!only || only === 'clean') printWings(`正常 ${style}`, [fly(makePilot({ style }), level)])
        for (const [label, limits] of [['delayed', DELAYED], ['clumsy', CLUMSY]] as const) {
          if (!only || only === label) printWings(`${label === 'delayed' ? '延迟' : '吃力'} ${style}`, Array.from({ length: num('runs', 24) }, (_, i) => fly(makePilot({ style, ...limits, seed: i + 1, hull: 999 }), level)))
        }
      }
      break
    }
    case 'pike': {
      const roam = makePilot({ style: 'gun' })
      for (const [label, act] of [['原地', () => IDLE_INPUT], ['横扫', (s: SimSnapshot) => move(clamp(240 + 200 * Math.sin(s.tick / 40) - s.player.x, -6, 6), 0)], ['闪避', roam.act]] as Array<[string, (s: SimSnapshot) => InputIntent]>) {
        console.log(`\n玩家${label}`)
        for (const c of checkPikes(act)) console.log(`  入场 t${c.spawn} 预警 t${c.warn} 冲刺 t${c.dash}（${c.warnTicks} tick） 航向 ${c.heading.toFixed(1)}° 瞄准偏差 ${c.aimError.toFixed(3)} px 预警后向量与位移最大偏差 ${c.drift.toExponential(1)} ${c.stayHit ? '停在预警点会被撞' : '停在预警点不会被撞'}`)
      }
      break
    }
    case 'drill':
      for (const kind of WINGS) {
        const list = getLevel('m1').spawns.filter(x => x.spec.type === 'drone' && x.spec.kind === kind)
        console.log(`\n${kind} ${list.length} 架，机体不可击毁，玩家从正下方起步且一直想回到它下面`)
        for (const y of [680, 600, 440, 300]) for (const [delay, speed] of [[0, 5], [15, 3], [15, 2], [24, 3], [36, 3], [36, 2]]) {
          const out = list.map(x => drill(x, clampX((x.spec as { x: number }).x), makePilot({ style: 'gun', delay, speed, y }).act, y))
          console.log(`  y=${y} 反应 ${delay} tick 速度 ${speed}：受击 机体 ${out.reduce((n, d) => n + d.body, 0)} 弹 ${out.reduce((n, d) => n + d.shot, 0)} / 开火 ${out.reduce((n, d) => n + d.attacks, 0)}`)
        }
        const still = list.map(x => drill(x, clampX((x.spec as { x: number }).x), () => IDLE_INPUT))
        console.log(`  完全不动：受击 机体 ${still.reduce((n, d) => n + d.body, 0)} 弹 ${still.reduce((n, d) => n + d.shot, 0)}`)
      }
      {
        const list = getLevel('m1').spawns.filter(x => x.spec.type === 'drone' && x.spec.kind === 'bastion')
        console.log('\n双砧：留在两列之间，横坐标跟随弹对中线')
        for (const jitter of [0, 2, 4, 5, 6, 8, 12]) {
          const out = list.map(x => drill(x, clampX((x.spec as { x: number }).x), laneKeeper(jitter)))
          console.log(`  手抖 ±${jitter} px：受击 机体 ${out.reduce((n, d) => n + d.body, 0)} 弹 ${out.reduce((n, d) => n + d.shot, 0)} / 齐射 ${out.reduce((n, d) => n + d.attacks, 0)}`)
        }
      }
      break
    case 'ab':
      for (const v of (typeof flags.only === 'string' ? flags.only.split(',') : ['A', 'B', 'C', 'D']) as Variant[]) withVariant(v, () => printVariant(v, num('runs', 24)))
      break
    case 'replay':
      for (const file of positional.slice(1)) {
        const r = measure(JSON.parse(readFileSync(file, 'utf8')) as Replay)
        const sum = (f: (x: Span) => number) => r.minutes.map(f)
        console.log(`${basename(file)} ${r.status} ${fmtTime(r.tick)} 得分 ${r.score} 受击 ${r.hits} 每分钟发弹 ${sum(x => x.fired)} 击毁 ${sum(x => Object.values(x.killed).reduce((a, b) => a + b))} 齐射伤害 ${sum(x => x.lock)} 四锁 ${r.volleys.filter(n => n === 4).length} 炮舰开火 ${r.ships.map(x => x.volleys)}`)
      }
      break
    case 'hold': {
      const rows: Array<{ label: string; r: Replay }> = []
      for (let y = 440; y <= 680; y += 40) for (let x = 24; x <= 456; x += 24) rows.push({ label: `(${x},${y})`, r: holdAt(x, y, level) })
      const wins = rows.filter(v => v.r.final.status === 'won')
      const sorted = [...rows].sort((a, b) => b.r.final.tick - a.r.final.tick)
      console.log(`${level} 定点 ${rows.length} 处：通关 ${wins.length}`)
      for (const v of sorted.slice(0, 12)) console.log(`  ${v.label} ${v.r.final.status} @ ${fmtTime(v.r.final.tick)} 受击 ${v.r.final.stats?.hitsTaken} 击毁 ${v.r.final.stats?.kills} 得分 ${v.r.final.stats?.score}`)
      const ticks = rows.map(v => v.r.final.tick).sort((a, b) => a - b)
      console.log(`  存活中位 ${fmtTime(ticks[ticks.length >> 1])}`)
      for (const mode of ['aim', 'sweep'] as const) for (const y of [440, 520, 600, 640, 680]) {
        const { final } = holdAt(240, y, level, mode)
        console.log(`  ${mode === 'aim' ? '只瞄不躲' : '匀速横扫'} y=${y} ${final.status} @ ${fmtTime(final.tick)} 受击 ${final.stats?.hitsTaken} 击毁 ${final.stats?.kills} 得分 ${final.stats?.score}`)
      }
      break
    }
    case 'human': {
      const runs = num('runs', 24), delay = num('delay', 15), speed = num('speed', 5), noise = num('noise', 30)
      for (const style of ['gun', 'snap', 'hold'] as const) {
        const reports = Array.from({ length: runs }, (_, i) => measure(fly(makePilot({ style, delay, speed, noise, seed: i + 1 }), level)))
        const won = reports.filter(r => r.status === 'won')
        const mean = (f: (r: Report) => number, of = reports) => of.length ? of.reduce((n, r) => n + f(r), 0) / of.length : NaN
        console.log(`\n[${level} ${style}] 延迟 ${delay} tick 速度 ${speed} 抖动 ±${noise}：通关 ${won.length}/${runs}  平均受击 ${mean(r => r.hits).toFixed(2)}  通关均分 ${mean(r => r.score, won).toFixed(0)}  平均四锁 ${mean(r => r.volleys.filter(n => n === 4).length, won).toFixed(1)}`)
        for (const lv of [2, 3, 4]) {
          const t = reports.map(r => r.upgrades.find(u => u.level === lv)?.tick).filter(v => v !== undefined).sort((a, b) => a - b)
          if (t.length) console.log(`  L${lv} ${t.length} 局到达：最早 ${fmtTime(t[0])} 中位 ${fmtTime(t[t.length >> 1])} 最晚 ${fmtTime(t[t.length - 1])}`)
        }
        const slots = getLevel(level).length / 600
        console.log('  每 10 秒受击 / 仍存活局数：' + Array.from({ length: slots }, (_, i) => `${i * 10}s ${reports.reduce((n, r) => n + (r.tens[i]?.hits ?? 0), 0)}/${reports.filter(r => r.tens[i]).length}`).join('  '))
      }
      break
    }
    case 'route': {
      const r = widestRoute(level, { speed: num('speed', 5), beam: num('beam', 8), floor: num('floor', 40) })
      console.log(`${level} speed=${num('speed', 5)} beam=${num('beam', 8)} 起始要求 ${num('floor', 40)} px：${r.ok ? '找到无伤路线' : `失败 @ t${r.failTick}`}`)
      for (const p of r.pinches.slice(0, 8)) console.log(`  t${p.tick}（${fmtTime(p.tick)}）净距要求降到 ${p.floor} px 才通过`)
      if (r.ok) printReport(`${level} route`, measure(r.replay))
      break
    }
    case 'four':
      for (const style of ['snap', 'hold'] as const) {
        if (typeof flags.style === 'string' && flags.style !== style) continue
        const inputs = runReplay(fly(makePilot({ style }), 'm1')).inputs
        for (const speed of flags.speed ? [num('speed', 3)] : [3, 6]) for (const c of [...OPTIONAL, FORCED]) {
          const f = findFourLock(inputs, c, speed, num('floor', 4))
          console.log(`${style} 起点 speed=${speed} ${c.name}：` + (f
            ? `四锁 t${f.tick}（${fmtTime(f.tick)}） 等待 ${f.wait} tick 位移 ${f.travel.toFixed(0)} px 最近净距 ${px(f.minClear)} 齐射得分 +${f.score}${f.automatic ? '  停手也会自动凑满' : ''}`
            : '未找到'))
        }
      }
      break
    default:
      console.error('用法：npx tsx tools/sim/m1-review.ts <stats|hold|human|route|four|wings|pike|drill|ab> [--level m1] [--variant A|B|C|D]')
      process.exit(2)
  }
  console.log(`\n耗时 ${((Date.now() - began) / 1000).toFixed(1)}s`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
