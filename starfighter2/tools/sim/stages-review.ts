// 第二、三关 H1 独立复核（Claude Opus 5.6，docs/design/review-h1-opus.md 的数据来源）。只读，结果只打印到终端。
//   npx tsx tools/sim/stages-review.ts gates     两排换线：几何、逐像素站定、换线时间窗、延迟与手抖代理
//   npx tsx tools/sim/stages-review.ts anchors   冰锚：早拆余量、清弹归属逐拍、A/B 同输入与自适应
//   npx tsx tools/sim/stages-review.ts breaker   破冰犁：锁核、主炮、漏杀三路，尾声预告
//   npx tsx tools/sim/stages-review.ts echo      录针：弹道危险窗、提前回扫、镜鳐引诱是否落在旧弹道上
//   npx tsx tools/sim/stages-review.ts eclipse   冕蚀：逐拍拆核不变量、同拍双拆、撤离、A/B
//   npx tsx tools/sim/stages-review.ts camp      全场定点扫描：有没有不动也打不到的位置
//   npx tsx tools/sim/stages-review.ts upgrade   升级门槛：整关累计与 H1 独立开局
//   npx tsx tools/sim/stages-review.ts replay    随机输入：回放、跳转、克隆、哈希敏感度
// 文中 t 一律是原关卡时刻（局部 tick + 偏移）。代理是程序，没有经过真人标定，只能比较方案。
import { pathToFileURL } from 'node:url'
import { IDLE_INPUT, type EntityId, type H1Id, type H1Role, type InputIntent, type Replay, type SimEvent, type SimSnapshot, type Tuning } from '../../src/contract'
import { createRecorder, decodeInputs, H1, jumpTo, runReplay } from '../../src/sim'
import { createLevelSim, getLevel, type SimImpl } from '../../src/sim/sim'
import { CLUMSY, DELAYED, makePilot, move, type PilotOptions } from './m1-review'

export const CLIPS = Object.keys(H1) as H1Id[]
export const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1)

// ---------- 驱动 ----------

/** t 是即将执行的那一拍的原关时刻，s 是上一拍结束后的快照。 */
export type Act = (t: number, s: SimSnapshot) => InputIntent
export type Ev = SimEvent & { at: number }
export interface Options {
  tuning?: Partial<Tuning>
  invincible?: boolean
  until?: number
  watch?: (sim: SimImpl, t: number) => void
}
export interface Run {
  id: H1Id
  sim: SimImpl
  events: Ev[]
  replay: Replay
  hits: number
  /** 每次受击的来源机型。子弹归到发射者，核心归到 socket。 */
  hitBy: Array<{ at: number; role: H1Role | '?'; bullet: boolean }>
}

export function run(id: H1Id, act: Act, o: Options = {}): Run {
  const init = { levelId: id, seed: 1, ...(o.tuning ? { tuning: o.tuning } : {}), ...(o.invincible ? { mode: { volley: 'lift' as const, invincible: true } } : {}) }
  const sim = createLevelSim(init, getLevel(id)), rec = createRecorder(init, { pilot: 'stages-review' })
  const { offset, end } = H1[id], raw: SimEvent[] = [], events: Ev[] = []
  const roles = new Map<EntityId, { role: H1Role | '?'; bullet: boolean }>()
  const hitBy: Run['hitBy'] = []
  while (sim.snapshot.status === 'playing' && sim.snapshot.tick + offset < (o.until ?? end)) {
    const t = sim.snapshot.tick + offset + 1
    rec.step(sim, act(t, sim.snapshot))
    for (const e of sim.snapshot.entities) {
      if (roles.has(e.id)) continue
      if (e.h1) roles.set(e.id, { role: e.h1.role, bullet: false })
      else if (e.kind === 'bullet') roles.set(e.id, { role: roles.get(e.owner)?.role ?? '?', bullet: true })
    }
    raw.length = 0
    sim.drainEvents(raw)
    for (const e of raw) {
      events.push({ ...e, at: e.tick + offset })
      if (e.t === 'playerHit') hitBy.push({ at: e.tick + offset, ...(roles.get(e.by) ?? { role: '?', bullet: true }) })
    }
    o.watch?.(sim, t)
  }
  return { id, sim, events, replay: rec.finish(sim), hits: sim.world.hitsTaken, hitBy }
}

export const still: Act = () => IDLE_INPUT
export const lift = (i: InputIntent): InputIntent => ({ ...i, pointerDown: false, fire: 'lift' })
const cap = (v: number, m: number) => Math.max(-m, Math.min(m, v))
/** 朝目标移动，每轴每拍不超过 speed。speed 为 Infinity 时是搭场景用的瞬移，不代表可行走位。 */
export const go = (s: SimSnapshot, x: number, y: number, speed = 5) => move(cap(x - s.player.x, speed), cap(y - s.player.y, speed))
export const drive = (o: PilotOptions): Act => {
  const pilot = makePilot({ y: 600, ...o })
  return (_t, s) => pilot.act(s)
}
const of = <T extends SimEvent['t']>(r: Run, t: T) => r.events.filter((e): e is Ev & Extract<SimEvent, { t: T }> => e.t === t)
export const breaks = (r: Run) => of(r, 'coreBreak').map(e => ({ at: e.at, side: Math.sign(e.x - 240), down: e.shipDown }))
export const shipKill = (r: Run) => of(r, 'kill').find(e => e.kind === 'gunship')
export const fires = (r: Run) => of(r, 'enemyFire')
/** 给很多格机体，让每局都飞完，便于比较受击次数。 */
const LONG: Partial<Tuning> = { hullMax: 99 }
const NOLOCK: Partial<Tuning> = { lockTicks: 1e9 }

export const median = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1]
export function spans(xs: number[]) {
  const out: Array<[number, number]> = []
  for (const x of xs) {
    const last = out.at(-1)
    if (last && x === last[1] + 1) last[1] = x
    else out.push([x, x])
  }
  return out
}
const text = (list: Array<[number, number]>) => list.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(' ') || '无'

// ---------- 两排换线 ----------

export const ROWS = { first: [72, 240, 408], second: [156, 324] }
/** 纯几何：机心允许的整数位置里，离每颗弹都不小于 9 的位置。 */
export const clear = (centres: number[]) => Array.from({ length: 437 }, (_, i) => i + 22)
  .filter(x => centres.every(c => [-24, 0, 24].every(d => Math.abs(x - c - d) >= 9)))
export const both = () => { const b = new Set(clear(ROWS.second)); return clear(ROWS.first).filter(x => b.has(x)) }

/** 从开场起停在 (x, y) 不动。只看到第二排越过机体为止，雪燕还没入场。 */
export function hold(id: H1Id, x: number, y: number, shotDamage: number, until?: number) {
  return run(id, still, { tuning: { ...LONG, spawnX: x, spawnY: y, shotDamage }, until })
}
export function sweep(y: number, shotDamage: number) {
  const safe: number[] = [], early: number[] = []
  for (let x = 22; x <= 458; x++) {
    const r = hold('h1-gates', x, y, shotDamage, 1500)
    if (!r.hits) safe.push(x)
    if (fires(r).length < 5) early.push(x)
  }
  return { safe, early }
}

/** 先停在 156，在第 depart 拍以键盘速度去 240。返回是否受击。 */
export function crossing(y: number, depart: number, speed = 5) {
  return run('h1-gates', (t, s) => go(s, t < depart ? 156 : 240, y, t < 1190 ? 1e3 : speed), { tuning: { ...LONG, ...NOLOCK }, until: 1500 }).hits
}

export interface Hand { delay: number; speed: number; jitter: number; seed: number; y?: number; /** 能同时权衡多少 tick 内先后到达的两排。0 表示只看下一排。 */ look?: number }
/**
 * 看预告走位的代理：短齿亮起 delay 拍后才知道这一排，弹出膛后仍记得它；
 * 总是去最近的、让得开下一排的位置，手抖每 12 拍换一次偏移。不锁定，只用主炮。
 */
export function reader(h: Hand): Act {
  let rnd = h.seed >>> 0, off = 0
  const random = () => (rnd = (Math.imul(rnd, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const known = new Map<string, { xs: Set<number>; fireAt: number }>(), y = h.y ?? 600
  const lead = (y - 150) / 3
  let aim = 240
  return (t, s) => {
    for (const e of s.entities) {
      const u = e.h1
      if (u?.role !== 'shutter' || u.stopped || t < u.warnAt + h.delay || t > u.fireAt) continue
      const key = String(u.fireAt), row = known.get(key) ?? { xs: new Set<number>(), fireAt: u.fireAt }
      row.xs.add(e.x)
      known.set(key, row)
    }
    if (t % 12 === 0) off = (random() * 2 - 1) * h.jitter
    const ahead = [...known.values()].filter(r => r.fireAt + lead + 4 + Math.min(h.delay, 8) > t).sort((a, b) => a.fireAt - b.fireAt)
    const group = ahead.filter(r => r.fireAt - ahead[0].fireAt <= (h.look ?? 0))
    if (group.length) {
      const list = (rows: typeof group, gap: number) => Array.from({ length: 437 }, (_, i) => i + 22).filter(x => rows.every(r => [...r.xs].every(c => [-24, 0, 24].every(d => Math.abs(x - c - d) >= gap))))
      // 优先留足余量，没有就退到勉强能过的缝。
      const options = [24, 16, 9].map(g => list(group, g)).find(l => l.length) ?? list([group[0]], 16)
      if (!options.includes(aim)) aim = options.reduce((a, b) => (Math.abs(b - s.player.x) < Math.abs(a - s.player.x) ? b : a))
    } else aim = 240
    return go(s, aim + off, y, h.speed)
  }
}
export const HANDS = { '延迟15 手抖±8': { delay: 15, speed: 5, jitter: 8 }, '延迟24 手抖±16': { delay: 24, speed: 3.5, jitter: 16 }, '延迟24 手抖±30': { delay: 24, speed: 3.5, jitter: 30 } }

function gates() {
  const joint = both(), wide = spans(joint)
  console.log(`几何：第一排可站 ${clear(ROWS.first).length}，第二排 ${clear(ROWS.second).length}，两排共同 ${joint.length}/437（${(joint.length / 4.37).toFixed(1)}%），最宽 ${Math.max(...wide.map(([a, b]) => b - a + 1))}：${text(wide)}`)
  for (const y of [240, 300, 600]) for (const dmg of [0, 1]) {
    const r = sweep(y, dmg), list = spans(r.safe)
    console.log(`站定 y=${y} ${dmg ? '一级主炮' : '不击杀'}：安全 ${r.safe.length}/437，最宽 ${Math.max(0, ...list.map(([a, b]) => b - a + 1))}，x=240 ${r.safe.includes(240) ? '安全' : '中弹'}；少于 5 架开火的位置 ${r.early.length}`)
  }
  for (const y of [300, 450, 600]) {
    const ok = Array.from({ length: 300 }, (_, i) => 1195 + i).filter(t => !crossing(y, t))
    console.log(`换线 156→240 y=${y}：无伤出发窗 ${text(spans(ok))}，共 ${ok.length} 拍`)
  }
  for (const [name, h] of Object.entries(HANDS)) for (const y of [300, 600]) {
    const rs = SEEDS.map(seed => run('h1-gates', reader({ ...h, seed, y }), { tuning: { ...LONG, ...NOLOCK }, until: 1500 }))
    console.log(`代理 ${name} y=${y}：两排无伤 ${rs.filter(r => !r.hits).length}/24`)
  }
  for (const [name, p] of [['延迟', DELAYED], ['手笨', CLUMSY]] as const) {
    const rs = SEEDS.map(seed => run('h1-gates', drive({ style: 'gun', seed, ...p }), { tuning: { ...LONG, ...NOLOCK } }))
    console.log(`只看弹不看预告的代理 ${name}：整段无伤 ${rs.filter(r => !r.hits).length}/24，受击来源 ${sources(rs)}`)
  }
}

export function sources(rs: Run[]) {
  const n: Record<string, number> = {}
  for (const r of rs) for (const h of r.hitBy) { const k = h.role + (h.bullet ? '弹' : '机体'); n[k] = (n[k] ?? 0) + 1 }
  return Object.entries(n).map(([k, v]) => `${k}${v}`).join(' ') || '无'
}

// ---------- 冰锚 ----------

export const ANCHOR = { 1: { x: 240, open: 2820, fire: [2760, 2868] }, 2: { x: 156, open: 2892, fire: [2856, 2964] } } as const
/** 停在锚正下方，凑够两锁后再过 delay 拍抬指。只到早拆结束为止。 */
export function early(id: H1Id, y: number, delay: number, x = 240) {
  let ready = 0
  const r = run(id, (t, s) => {
    // t2600 前躲开两架折刃的横切，之后瞬移就位，只考察拆锚这一段。
    const input = go(s, x, t < 2600 ? 680 : y, t < 2700 ? 1e3 : 5)
    if (!ready && s.player.lockTotal >= 2) ready = t - 1
    return ready && t === ready + delay ? lift(input) : input
  }, { tuning: { ...LONG }, until: 2900 })
  return { hits: r.hitBy.filter(h => h.at > 2700).length, first: r.hitBy.find(h => h.at > 2700)?.at, volley: of(r, 'volley')[0]?.at, cancels: r.sim.world.cancels }
}
/** 无敌、不击杀，在第 at 拍拆掉 group 对应的锚，返回清弹与后续开火。 */
export function cut(id: H1Id, group: 1 | 2, at: number) {
  const a = ANCHOR[group]
  const flying = { own: 0, other: 0 }
  const r = run(id, (t, s) => {
    const y = 1.5 * (t - (group === 1 ? 2618 : 2634)) + 120
    const input = go(s, t >= at - 24 && t <= at ? a.x : 22, t >= at - 24 && t <= at ? y : 680, 1e3)
    return t === at ? lift(input) : input
  }, {
    invincible: true, tuning: { shotDamage: 0 }, until: 3180,
    watch(sim, t) {
      if (t !== at - 1) return
      for (const b of sim.world.entities) if (b.kind === 'bullet') { if (b.gateGroup === group) flying.own++; else flying.other++ }
    },
  })
  const fire = fires(r).filter(e => e.at >= at)
  return { broke: of(r, 'kill').some(e => e.at === at && e.by === 'lock'), cancels: r.sim.world.cancels, flying, after: fire.map(e => [e.at, e.x] as [number, number]) }
}
export const replayOn = (r: Run, id: H1Id) => {
  const inputs = decodeInputs(r.replay.inputs), { offset } = H1[id]
  return run(id, t => inputs[t - offset - 1] ?? IDLE_INPUT, { tuning: r.replay.init.tuning })
}

function anchors() {
  for (const x of [240, 252]) for (const delay of [1, 8, 15, 24]) {
    const ys: number[] = []
    for (let y = 383; y <= 463; y += 4) if (!early('h1-anchors', y, delay, x).hits) ys.push(y)
    const base = early('h1-anchors', 455, delay, x)
    console.log(`早拆 A x=${x} 满两锁后 ${delay} 拍抬指：y=383…463 每 4 一档，无伤 ${ys.length}/21${ys.length ? `（${ys[0]}…${ys.at(-1)}）` : ''}；y=455 齐射 t${base.volley}，清 ${base.cancels}`)
  }
  for (const g of [1, 2] as const) {
    const from = ANCHOR[g].open + 18, bad: number[] = []
    for (let at = from; at <= from + 130; at++) {
      const r = cut('h1-anchors', g, at)
      const leak = r.after.filter(([, x]) => (g === 1 ? ROWS.first : ROWS.second).includes(x)).length
      if (!r.broke || r.cancels !== r.flying.own || leak) bad.push(at)
    }
    console.log(`清弹归属 锚${g} t${from}…${from + 130}：不符的时刻 ${bad.length ? bad.join(',') : 0}`)
  }
  for (const [name, h] of Object.entries(HANDS)) for (const look of [0, 30]) {
    const rs = SEEDS.map(seed => run('h1-score', reader({ ...h, seed, look }), { tuning: { ...LONG, ...NOLOCK }, until: 3180 }))
    const late = rs.flatMap(r => r.hitBy).filter(x => x.at >= 2990 && x.at <= 3030).length
    console.log(`完全不拆，${name} ${look ? '会合看两排' : '只看下一排'}：无伤 ${rs.filter(r => !r.hits).length}/24，合计受击 ${rs.reduce((n, r) => n + r.hits, 0)}，其中 t2990–3030 ${late}，来源 ${sources(rs)}`)
  }
  for (const [name, p] of [['熟练', {}], ['延迟', DELAYED], ['手笨', CLUMSY]] as const) for (const style of ['snap', 'hold', 'gun'] as const) {
    const seeds = name === '熟练' ? [1] : SEEDS
    const tuning = { ...LONG, ...(style === 'gun' ? NOLOCK : {}) }
    const a = seeds.map(seed => run('h1-anchors', drive({ style, seed, ...p }), { tuning }))
    const b = seeds.map(seed => run('h1-score', drive({ style, seed, ...p }), { tuning }))
    const same = a.map(r => replayOn(r, 'h1-score'))
    const avg = (rs: Run[], f: (r: Run) => number) => (rs.reduce((n, r) => n + f(r), 0) / rs.length).toFixed(1)
    const row = (rs: Run[]) => `得分 ${avg(rs, r => r.sim.world.score)} 受击 ${avg(rs, r => r.hits)} 清弹 ${avg(rs, r => r.sim.world.cancels)}`
    console.log(`${name} ${style}：A ${row(a)}｜同输入放到 B ${row(same)}｜B 自适应 ${row(b)}｜A 首拆 t${median(a.map(r => of(r, 'kill').find(e => e.kind === 'turret')?.at ?? 9999))} 四锁局 ${a.filter(r => of(r, 'volley').some(v => v.locks === 4)).length}/${a.length}`)
  }
}

// ---------- 破冰犁 ----------

export const PLOW = Array.from({ length: 12 }, (_, i) => 9312 + 108 * i)
/** 逐拍收集“现在画面上有首发预告”的时刻，条件与 src/h1/signals.ts 一致。 */
export function boardedWarnings(id: H1Id, role: H1Role) {
  const shown: number[] = []
  run(id, still, { invincible: true, tuning: { shotDamage: 0, ...NOLOCK }, watch(sim, t) {
    for (const e of sim.world.entities) if (e.h1?.role === role && !e.h1.stopped && t >= e.h1.warnAt && t < e.h1.fireAt) shown.push(t)
  } })
  return spans([...new Set(shown)])
}

/** 从 from 起，场上没有任何可以打或锁的目标的最长一段。 */
export function empty(r: Run, from: number) {
  let start = from, best = [0, from, from]
  const inputs = decodeInputs(r.replay.inputs), { offset } = H1[r.id]
  run(r.id, t => inputs[t - offset - 1], { tuning: r.replay.init.tuning, watch(sim, t) {
    if (t < from || sim.world.entities.some(e => e.shootable || e.targetable)) start = t + 1
    else if (t - start + 1 > best[0]) best = [t - start + 1, start, t]
  } })
  return best
}
const gap = (rs: Run[], from: number) => { const g = rs.map(r => empty(r, from)).sort((a, b) => a[0] - b[0])[rs.length >> 1]; return `最长空场中位 ${g[0]} 拍（例 t${g[1]}–${g[2]}）` }

function breaker() {
  const ref = run('h1-breaker', still, { invincible: true, tuning: { shotDamage: 0, ...NOLOCK } })
  const own = fires(ref).filter(e => e.at >= 9312)
  console.log(`开火时刻 ${[...new Set(own.map(e => e.at))].join(' ')}`)
  console.log(`预告区间 ${text(boardedWarnings('h1-breaker', 'breaker'))}（没有对应开火的：${text(boardedWarnings('h1-breaker', 'breaker').filter(([, b]) => !own.some(e => e.at === b + 1)))}）`)
  for (const [name, p] of [['熟练', {}], ['延迟', DELAYED], ['手笨', CLUMSY]] as const) for (const style of ['snap', 'gun'] as const) {
    const seeds = name === '熟练' ? [1] : SEEDS
    const rs = seeds.map(seed => run('h1-breaker', drive({ style, seed, ...p }), { tuning: { ...LONG, ...(style === 'gun' ? NOLOCK : {}) } }))
    const kills = rs.map(r => shipKill(r)?.at ?? 99999), rows = rs.map((r, i) => new Set(fires(r).filter(e => e.at >= 9312 && e.at < kills[i]).map(e => e.at)).size)
    const by = rs.map(r => shipKill(r)?.by ?? '撤离')
    console.log(`${name} ${style === 'gun' ? '纯主炮' : '锁核'}：击毁 ${kills.filter(k => k < 99999).length}/${rs.length}（锁 ${by.filter(b => b === 'lock').length}，主炮 ${by.filter(b => b === 'shot').length}），时刻中位 t${median(kills)} 最快 t${Math.min(...kills)}，击毁前见到的排数 最少 ${Math.min(...rows)} 中位 ${median(rows)}，平均受击 ${(rs.reduce((n, r) => n + r.hits, 0) / rs.length).toFixed(2)}，来源 ${sources(rs)}；${gap(rs, 9312)}`)
  }
}

// ---------- 录针 ----------

/** 取样时在 (240, y)，随即让开 60 px，到 T+back 时回到原 x。返回第一次被哪一发打中（1 首发，2 补弹）。 */
export function comeback(y: number, back: number) {
  const T0 = 390
  const r = run('h1-echo', (t, s) => go(s, t > T0 && t < T0 + back - 11 ? 300 : 240, y, t < 300 ? 1e3 : 5), { tuning: { ...LONG, shotDamage: 0, ...NOLOCK }, until: 700 })
  const shot = r.events.filter((e): e is Ev & Extract<SimEvent, { t: 'spawn' }> => e.t === 'spawn' && e.kind === 'bullet').map(e => e.id)
  const hit = of(r, 'playerHit').find(e => shot.includes(e.by))
  return hit ? { at: hit.at - T0, which: shot.indexOf(hit.by) + 1 } : null
}
/** 首个引诱镜鳐（t440 入场）：站在 y 高度，哪些 x 的主炮能打到它，哪些 x 会被旧弹道打中。 */
export function lure(y: number) {
  const shoot: number[] = [], danger: number[] = []
  for (let x = 160; x <= 300; x++) {
    let id = 0, first = 0
    const r = run('h1-echo', (t, s) => go(s, t <= 391 ? 240 : x, y, 1e3), {
      invincible: true, tuning: { ...NOLOCK }, until: 640,
      watch(sim, t) {
        const g = sim.world.entities.find(e => e.h1?.role === 'glider' && e.h1.born === 440)
        if (g) id = g.id
        for (const b of sim.world.entities) if (b.kind === 'bullet' && Math.hypot(b.x - x, b.y - y) < 9) first ||= t
      },
    })
    if (r.events.some(e => e.t === 'damage' && e.id === id)) shoot.push(x)
    if (first) danger.push(x)
  }
  return { shoot, danger, overlap: shoot.filter(x => danger.includes(x)) }
}
/** 躲开后只在镜鳐翻面的停留时段回到它下方（x），翻完就走。停留时段取自镜鳐自己的状态。 */
export function chase(x: number, y = 600) {
  let from = Infinity, to = Infinity
  const r = run('h1-echo', (t, s) => {
    const g = s.entities.find(e => e.h1?.role === 'glider' && e.h1.born > 390 && e.h1.born < 600)?.h1
    if (g) { from = g.warnAt; to = g.fireAt }
    return go(s, t <= 390 ? 240 : t >= from - Math.ceil(Math.abs(300 - x) / 5) && t <= to ? x : 300, y, t < 300 ? 1e3 : 5)
  }, { tuning: { ...LONG, shotDamage: 0, ...NOLOCK }, until: 700 })
  return { hits: r.hitBy.filter(h => h.role === 'scribe').length, from: from - 390, to: to - 390 }
}
/** 逐架录针的结局：取样前被毁、首发前被毁、两发之间被毁、两发都打出。 */
export function scribes(rs: Run[]) {
  const n = { 取样前: 0, 首发前: 0, 补弹前: 0, 两发: 0, 近身跳过: 0 }
  for (const r of rs) for (const born of [330, 750, 1080, 1152, 1620, 1692]) {
    const spawn = r.events.find(e => e.t === 'spawn' && e.at === born && e.kind === 'drone' && e.y === 144)
    if (!spawn || spawn.t !== 'spawn') continue
    const shots = fires(r).filter(e => e.id === spawn.id).length, kill = of(r, 'kill').find(e => e.id === spawn.id)?.at ?? Infinity
    if (shots === 2) n.两发++
    else if (kill <= born + 60) n.取样前++
    else if (!shots && kill <= born + 114) n.首发前++
    else if (shots === 1 && kill <= born + 132) n.补弹前++
    else n.近身跳过++
  }
  return n
}

function echo() {
  for (const y of [450, 600]) {
    const list = Array.from({ length: 180 }, (_, i) => 60 + i).map(back => ({ back, hit: comeback(y, back) }))
    const pick = (w: number) => text(spans(list.filter(x => x.hit?.which === w).map(x => x.back)))
    console.log(`提前回扫 y=${y}：回到旧位置的时刻 T+，被首发打中 ${pick(1)}，被补弹打中 ${pick(2)}，其余安全`)
  }
  for (const y of [400, 450, 500, 600]) {
    const r = lure(y)
    console.log(`引诱 y=${y}：能打到镜鳐的 x ${text(spans(r.shoot))}；会中录针弹的 x ${text(spans(r.danger))}；重叠 ${r.overlap.length}`)
  }
  for (const x of [205, 212, 240]) { const c = chase(x); console.log(`镜鳐停留 T+${c.from}…${c.to} 期间站到 x=${x}，翻完即走：被旧弹打中 ${c.hits}`) }
  const routes: Array<[string, Act]> = [['原地不动', still], ['持续左右横移', (t, s) => go(s, Math.floor(t / 80) % 2 ? 360 : 120, 600, 3)]]
  for (const [name, act] of routes) {
    const r = run('h1-echo', act, { tuning: LONG })
    console.log(`${name}：受击 ${r.hits}（${sources([r])}），录针 ${JSON.stringify(scribes([r]))}`)
  }
  for (const [name, p] of [['熟练', {}], ['延迟', DELAYED], ['手笨', CLUMSY]] as const) {
    const rs = (name === '熟练' ? [1] : SEEDS).map(seed => run('h1-echo', drive({ style: 'snap', seed, ...p }), { tuning: LONG }))
    console.log(`追击代理 ${name}：平均受击 ${(rs.reduce((n, r) => n + r.hits, 0) / rs.length).toFixed(2)}（${sources(rs)}），录针结局 ${JSON.stringify(scribes(rs))}，升 II 中位 t${median(rs.map(upgradedAt))}`)
  }
}

// ---------- 冕蚀 ----------

export const GUN = { left: 9360, right: 9432 }
export const nextRound = (side: number, at: number) => { let t = side < 0 ? GUN.left : GUN.right; while (t < at) t += 180; return t }
const coreX = (side: number) => 240 + 92 * side

/** 无敌、不击杀，在第 at 拍拆掉 side 侧核心，随后（可选）尽快去拆另一侧。 */
export function split(id: 'h1-eclipse' | 'h1-sealed', side: -1 | 1, at: number, chase = false) {
  const state = { flying: 0, sealed: 0, openAt: 0, firstLock: 0 }
  const r = run(id, (t, s) => {
    if (t <= at) { const input = go(s, t >= at - 42 ? coreX(side) : 240, t >= at - 42 ? 312 : 680, 1e3); return t === at ? lift(input) : input }
    if (!chase) return go(s, 240, 680, 1e3)
    const input = go(s, coreX(-side), 312, 5)
    return s.player.lockTotal === 4 ? lift(input) : input
  }, {
    invincible: true, tuning: { shotDamage: 0 }, until: 10800,
    watch(sim, t) {
      const cores = sim.world.entities.filter(e => e.kind === 'core')
      if (t === at - 1) { const own = cores.find(c => c.h1!.side === side)!; state.flying = sim.world.entities.filter(b => b.kind === 'bullet' && b.owner === own.id).length }
      const rest = cores.find(c => c.h1!.side === -side)
      if (t >= at && rest && t < 10560) { if (!rest.targetable) state.sealed++; else state.openAt ||= t; if (rest.locks) state.firstLock ||= t }
    },
  })
  return { r, breaks: breaks(r), cancels: of(r, 'cancel').filter(e => e.at === at).reduce((n, e) => n + e.points.length, 0), ...state }
}
/** 两侧各预伤 2，再在第 at 拍同时拆。 */
export function twin(id: 'h1-eclipse' | 'h1-sealed', at: number) {
  let flying = 0, score = 0
  const leg = (t: number, from: number) => (t < from + 19 ? -1 : 1)
  const r = run(id, (t, s) => {
    const x = t < 9400 ? coreX(leg(t, 9361)) : t >= at - 40 ? coreX(leg(t, at - 40)) : 240
    const input = go(s, x, t < 9400 || t >= at - 40 ? 312 : 680, 1e3)
    return t === 9400 || t === at ? lift(input) : input
  }, { invincible: true, tuning: { shotDamage: 0 }, until: at + 60, watch(sim, t) {
    if (t === at - 1) { flying = sim.world.entities.filter(b => b.kind === 'bullet' && sim.world.find(b.owner)?.kind === 'core').length; score = sim.world.score }
  } })
  return { breaks: breaks(r), kills: r.sim.world.kills, gain: r.sim.world.score - score, cancels: r.sim.world.cancels, flying, late: fires(r).filter(e => e.at >= at).length }
}

/** 首拆后，被拆侧应开火而没开火的那一轮里，另一侧核心是否还在。 */
export function sawSilence(r: Run) {
  const [a, b] = breaks(r)
  if (!a) return false
  const end = Math.min(b?.at ?? Infinity, shipKill(r)?.at ?? Infinity, 10560)
  return end > nextRound(a.side, a.at) + 18
}
/** 首拆后，另一侧至少打出过一发。 */
export function sawOneGun(r: Run) {
  const [a, b] = breaks(r)
  return !!a && fires(r).some(e => e.at > a.at && e.at < (b?.at ?? shipKill(r)?.at ?? 10560) && e.y === 180)
}

function eclipse() {
  const ref = run('h1-eclipse', still, { invincible: true, tuning: { shotDamage: 0, ...NOLOCK } })
  const times = (r: Run, side: number, from: number) => fires(r).filter(e => e.y === 180 && Math.sign(e.x - 240) === side && e.at >= from).map(e => e.at).join()
  for (const id of ['h1-eclipse', 'h1-sealed'] as const) for (const side of [-1, 1] as const) {
    const bad: string[] = [], seals: number[] = []
    for (let at = 9403; at <= 9403 + 180; at++) {
      const x = split(id, side, at)
      if (x.breaks.length !== 1 || x.breaks[0].at !== at) bad.push(`t${at} 拆核 ${JSON.stringify(x.breaks)}`)
      if (x.cancels !== x.flying) bad.push(`t${at} 清弹 ${x.cancels}≠${x.flying}`)
      if (times(x.r, side, at)) bad.push(`t${at} 被拆侧仍开火`)
      if (times(x.r, -side, at) !== times(ref, -side, at)) bad.push(`t${at} 存活侧节拍改变`)
      seals.push(x.sealed)
      const want = id === 'h1-sealed' ? nextRound(side, at) + 18 - at : 0
      if (x.sealed !== want) bad.push(`t${at} 闭甲 ${x.sealed}≠${want}`)
    }
    console.log(`${id} 先拆${side < 0 ? '左' : '右'} t9403…9583 逐拍：不符 ${bad.length} ${bad.slice(0, 4).join('；')}｜闭甲时长 ${Math.min(...seals)}–${Math.max(...seals)}，短于 36 拍的时刻 ${seals.filter(n => n < 36).length}/181`)
  }
  const wrong: string[] = []
  for (let at = 9445; at <= 9640; at++) for (const id of ['h1-eclipse', 'h1-sealed'] as const) {
    const x = twin(id, at)
    if (x.breaks.length !== 2 || x.kills !== 1 || x.late || x.cancels !== x.flying || x.gain !== 2800 + 10 * x.flying || x.breaks.some(b => !b.down)) wrong.push(`${id} t${at} ${JSON.stringify(x)}`)
  }
  console.log(`同拍双拆 t9445…9640 逐拍 × 两版：不符 ${wrong.length} ${wrong.slice(0, 2).join('；')}`)
  const tail = [10360, 10373, 10440, 10500, 10558, 10559].map(at => { const x = split('h1-sealed', -1, at); return `t${at} 闭甲 ${x.sealed}` })
  console.log(`撤离前先拆左：${tail.join('，')}`)
  console.log(`连拆最短间隔（键盘速度，右核从 t9397 起追）：A ${JSON.stringify(split('h1-eclipse', -1, 9403, true).breaks.map(b => b.at))} B ${JSON.stringify(split('h1-sealed', -1, 9403, true).breaks.map(b => b.at))}`)
  for (const [name, p] of [['熟练', {}], ['延迟', DELAYED], ['手笨', CLUMSY]] as const) for (const style of ['snap', 'hold', 'gun'] as const) {
    const seeds = name === '熟练' ? [1] : SEEDS, tuning = { ...LONG, ...(style === 'gun' ? NOLOCK : {}) }
    const a = seeds.map(seed => run('h1-eclipse', drive({ style, seed, ...p }), { tuning })), b = seeds.map(seed => run('h1-sealed', drive({ style, seed, ...p }), { tuning }))
    const same = a.map(r => replayOn(r, 'h1-sealed'))
    const row = (rs: Run[]) => {
      const gaps = rs.flatMap(r => { const q = breaks(r); return q.length === 2 ? [q[1].at - q[0].at] : [] }), ends = rs.map(r => shipKill(r)?.at ?? 99999)
      return `首拆中位 t${median(rs.map(r => breaks(r)[0]?.at ?? 99999))} 双拆 ${gaps.length} 间隔中位 ${gaps.length ? median(gaps) : '—'} 舰毁中位 t${median(ends)} 主炮击毁 ${rs.filter(r => shipKill(r)?.by === 'shot').length} 见单侧开火 ${rs.filter(sawOneGun).length} 见整轮停火 ${rs.filter(sawSilence).length} 受击 ${(rs.reduce((n, r) => n + r.hits, 0) / rs.length).toFixed(2)}`
    }
    console.log(`${name} ${style}（${seeds.length} 局）\n    A 自适应：${row(a)}\n    A 的输入放到 B：${row(same)}\n    B 自适应：${row(b)}`)
  }
}

// ---------- 定点扫描 ----------

export function camp(id: H1Id, stepX = 6, stepY = 12) {
  const safe: Array<{ x: number; y: number; r: Run }> = []
  let total = 0
  for (let y = 140; y <= 680; y += stepY) for (let x = 24; x <= 456; x += stepX) {
    total++
    // 停在原地、允许满锁自动发射，三格机体，与真实玩家松手不动完全一致。
    const r = run(id, still, { tuning: { spawnX: x, spawnY: y } })
    if (!r.hits) safe.push({ x, y, r })
  }
  return { safe, total }
}
function camps(ids: H1Id[]) {
  for (const id of ids) {
    const { safe, total } = camp(id), near = safe.filter(p => p.y < 276)
    console.log(`${id}：整段站定不受击 ${safe.length}/${total}，其中 y<276 ${near.length}`)
    const kill = safe.filter(p => shipKill(p.r))
    if (id === 'h1-breaker' || id === 'h1-eclipse') {
      console.log(`    其中还能击毁旗舰 ${kill.length}：${kill.slice(0, 6).map(p => `(${p.x},${p.y}) t${shipKill(p.r)!.at} ${shipKill(p.r)!.by} 旗舰开火 ${fires(p.r).filter(e => e.y === 180).length} 次`).join('；')}`)
      for (const y of [212, 224, 236, 248, 260, 272, 276, 288]) {
        const r = run(id, still, { tuning: { spawnX: 240, spawnY: y } })
        console.log(`    (240,${y})：受击 ${r.hits}（${sources([r])}），旗舰弹 ${fires(r).filter(e => e.y === 180).length} 次，舰毁 ${shipKill(r) ? `t${shipKill(r)!.at} ${shipKill(r)!.by}` : '无'}，得分 ${r.sim.world.score}`)
      }
      // 从 (240,600) 真实飞上去：护卫走后以键盘速度进场，之后一动不动。
      const r = run(id, (t, s) => go(s, 240, t < 9230 ? 600 : 240))
      console.log(`    从 (240,600) 于 t9230 飞到 (240,240) 后不动：受击 ${r.hits}（${sources([r])}），旗舰弹 ${fires(r).filter(e => e.y === 180).length} 次，舰毁 ${shipKill(r) ? `t${shipKill(r)!.at} ${shipKill(r)!.by}` : '无'}`)
    }
  }
}

// ---------- 升级 ----------

export const upgradedAt = (r: Run) => (r.sim.world.player.upgradedAt || 99999 - H1[r.id].offset) + H1[r.id].offset
/** 按策划表的分段数量与 H1 逐组时刻，算到某时刻为止整关已出场的可击毁目标（含下层）。 */
export const BUDGET = {
  ice: { rows: [[0, 18, 10], [18, 36, 11], [36, 60, 12], [60, 90, 24], [90, 120, 25], [120, 150, 29], [150, 180, 9]], kills: [9, 23, 50] },
  corona: { rows: [[0, 18, 9], [18, 36, 10], [36, 60, 13], [60, 90, 22], [90, 120, 23], [120, 150, 26], [150, 180, 9]], kills: [7, 23, 48] },
} as const
export function entered(scene: 'ice' | 'corona', second: number) {
  let n = 0
  for (const [a, b, count] of BUDGET[scene].rows) n += count * Math.max(0, Math.min(1, (second - a) / (b - a)))
  return n
}
function upgrade() {
  for (const scene of ['ice', 'corona'] as const) {
    const k = BUDGET[scene].kills
    console.log(`${scene} 整关：` + [30, 75, 120].map((s, i) => `${s}s 约出场 ${entered(scene, s).toFixed(0)}，门槛 ${k[i]}（${(100 * k[i] / entered(scene, s)).toFixed(0)}%）`).join('；'))
  }
  // 18 秒前的目标 H1 换线片段里没有：雪燕 9 + 练习锚 1。独立开局从 0 计，整关从 0…10 计。
  for (const id of ['h1-gates', 'h1-echo'] as const) {
    const exact = H1[id].entries.filter(e => e.at < 1800).length
    console.log(`${id} 片段内 t1800 前出场 ${exact}`)
    for (const [name, p] of [['熟练', {}], ['延迟', DELAYED], ['手笨', CLUMSY]] as const) for (const style of ['gun', 'snap'] as const) {
      const rs = (name === '熟练' ? [1] : SEEDS).map(seed => run(id, drive({ style, seed, ...p }), { tuning: { ...LONG, ...(style === 'gun' ? NOLOCK : {}) } }))
      const at1800 = rs.map(r => of(r, 'kill').filter(e => e.at <= 1800).length)
      console.log(`    ${name} ${style}：t1800 击毁 最少 ${Math.min(...at1800)} 中位 ${median(at1800)} 最多 ${Math.max(...at1800)}；片段内升 II ${rs.filter(r => r.sim.world.player.weaponLevel === 2).length}/${rs.length}，中位 t${median(rs.map(upgradedAt))}`)
    }
  }
}

// ---------- 回放 ----------

export function fuzz(seed: number): Act {
  let rnd = seed >>> 0, vx = 0, vy = 0
  const random = () => (rnd = (Math.imul(rnd, 1664525) + 1013904223) >>> 0) / 2 ** 32
  return t => {
    if (t % 17 === 0) { vx = (random() * 2 - 1) * 7; vy = (random() * 2 - 1) * 5 }
    const input = move(vx, vy)
    return random() < 0.02 ? lift(input) : input
  }
}
/** 返回出问题的条目，空数组表示全部一致。 */
export function verify(id: H1Id, seed: number): string[] {
  const bad: string[] = [], r = run(id, fuzz(seed), { tuning: LONG })
  const file = JSON.parse(JSON.stringify(r.replay)) as Replay, check = runReplay(file)
  if (!check.ok || !check.finalOk || check.warnings.length || check.mismatches.length) bad.push('重放')
  if (file.hashes.length !== Math.floor(file.ticks / 60)) bad.push('哈希数')
  const inputs = decodeInputs(file.inputs)
  for (const k of [1, 60, Math.floor(inputs.length * 0.37), Math.floor(inputs.length * 0.71), inputs.length - 1]) {
    const next = jumpTo(file, k)
    for (let i = k; i < inputs.length; i++) next.recorder.step(next.sim, inputs[i])
    if (JSON.stringify(next.recorder.finish(next.sim).final) !== JSON.stringify(file.final)) bad.push(`跳转 ${k}`)
  }
  // 克隆后让分支先乱飞，再让原局继续，原局不能受影响。
  const init = file.init, sim = createLevelSim(init, getLevel(id)), half = inputs.length >> 1
  for (let i = 0; i < half; i++) sim.step(inputs[i])
  const fork = sim.clone(), wild = sim.clone(), act = fuzz(seed + 1000)
  if (fork.hash() !== sim.hash()) bad.push('克隆哈希')
  while (wild.snapshot.status === 'playing') wild.step(act(wild.snapshot.tick, wild.snapshot))
  for (let i = half; i < inputs.length; i++) { sim.step(inputs[i]); fork.step(inputs[i]) }
  if (sim.hash() !== file.final.hash || fork.hash() !== file.final.hash) bad.push('克隆后续')
  return bad
}
/** 逐个改动 H1 状态字段，返回哈希没有变化的字段。 */
export function blind(id: H1Id, at: number, pick: (e: { h1?: { role: H1Role }; kind: string }) => boolean) {
  const base = run(id, still, { invincible: true, tuning: { shotDamage: 0, ...NOLOCK }, until: at }).sim, out: string[] = []
  const changes: Record<string, (h: Record<string, unknown>) => void> = {
    born: h => { h.born = Number(h.born) + 1 }, origin: h => { h.origin = Number(h.origin) + 1 }, group: h => { h.group = Number(h.group) + 1 },
    side: h => { h.side = h.side === 1 ? -1 : 1 }, sealedUntil: h => { h.sealedUntil = Number(h.sealedUntil) + 1 }, warnAt: h => { h.warnAt = Number(h.warnAt) + 1 },
    fireAt: h => { h.fireAt = Number(h.fireAt) + 1 }, stopped: h => { h.stopped = !h.stopped }, role: h => { h.role = 'crook' },
    aim: h => { h.aim = h.aim ? { ...(h.aim as { x: number; y: number }), x: (h.aim as { x: number }).x + 1 } : { x: 1, y: 1 } },
  }
  for (const [name, change] of Object.entries(changes)) {
    const c = base.clone(), e = c.world.entities.find(pick)
    if (!e?.h1) return ['没有找到单位']
    change(e.h1 as unknown as Record<string, unknown>)
    if (c.hash() === base.hash()) out.push(name)
  }
  return out
}
function replays() {
  for (const id of CLIPS) {
    const bad = SEEDS.slice(0, 12).flatMap(seed => verify(id, seed).map(x => `种子 ${seed} ${x}`))
    console.log(`${id}：12 组随机输入 × 重放、5 处跳转、克隆分支，不一致 ${bad.length} ${bad.join('；')}`)
  }
  console.log('改字段后哈希不变：冕蚀核', blind('h1-sealed', 9310, e => e.h1?.role === 'socket'), '闸翼', blind('h1-anchors', 2800, e => e.h1?.role === 'shutter'), '录针', blind('h1-echo', 395, e => e.h1?.role === 'scribe'))
}

function main() {
  const [command, ...rest] = process.argv.slice(2)
  const table: Record<string, () => void> = {
    gates, anchors, breaker, echo, eclipse, upgrade, replay: replays,
    camp: () => camps(rest.length ? (rest as H1Id[]) : CLIPS),
  }
  if (!table[command]) { console.error(`用法：npx tsx tools/sim/stages-review.ts <${Object.keys(table).join('|')}>`); process.exit(2) }
  table[command]()
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
