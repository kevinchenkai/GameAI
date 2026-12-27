// 第二、三关 H2 独立复核（Claude Opus 5.6，docs/design/review-h2-opus.md 的数据来源）。只读，结果只打印到终端。
//   npx tsx tools/sim/h2-review.ts budget        排波对账、同屏预告种类
//   npx tsx tools/sim/h2-review.ts clean ice     普通模式无伤路线（前瞻搜索），同时统计双目标四锁和最长空场
//   npx tsx tools/sim/h2-review.ts hands ice snap 延迟、手抖分开和叠加的代理：生还、升级、空场、抢杀
//   npx tsx tools/sim/h2-review.ts groups        13 组联动锚逐拍清弹归属
//   npx tsx tools/sim/h2-review.ts chords        合弦取样点、两弹会合、抢杀
//   npx tsx tools/sim/h2-review.ts cores         冕蚀分侧停火、同拍双拆、撤离
//   npx tsx tools/sim/h2-review.ts breaker       破冰犁最早击毁与其后空场
//   npx tsx tools/sim/h2-review.ts upgrade       升级门槛与保底
//   npx tsx tools/sim/h2-review.ts file <回放…>  本地真机回放
//   npx tsx tools/sim/h2-review.ts mounts        炮口、挂点和判定半径，建模冻结用
//   npx tsx tools/sim/h2-review.ts camp ice      原地不动能不能活到终点
//   npx tsx tools/sim/h2-review.ts replay        回放、跳转、克隆、终局
// t 都是关内绝对 tick。代理是程序，没有经过真人标定，只能比较方案。
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { IDLE_INPUT, type EntityId, type EntityView, type H1Role, type InputIntent, type Replay, type SimEvent, type SimSnapshot, type StageId, type Tuning } from '../../src/contract'
import { createRecorder, decodeInputs, jumpTo, runReplay, STAGES } from '../../src/sim'
import { createLevelSim, getLevel, type SimImpl } from '../../src/sim/sim'
import { makePilot, move, type PilotOptions } from './m1-review'

export const IDS: StageId[] = ['ice', 'corona']
export const STOP = 10560, END = 10800
const root = new URL('../../src/', import.meta.url)
/** 被测源码指纹：模拟与契约全部文件。报告里的数字只对应同一指纹。 */
export function fingerprint() {
  const h = createHash('sha256')
  for (const dir of ['contract/', 'sim/']) {
    const base = new URL(dir, root)
    for (const f of (readdirSync(base, { recursive: true }) as string[]).filter(f => f.endsWith('.ts')).sort()) h.update(f).update(readFileSync(new URL(f, base)))
  }
  return h.digest('hex').slice(0, 12)
}

// ---------- 驱动 ----------

/** t 是即将执行的那一拍，s 是上一拍结束后的快照。 */
export type Act = (t: number, s: SimSnapshot) => InputIntent
export type Ev = SimEvent
type Of<T extends SimEvent['t']> = Extract<SimEvent, { t: T }>
export interface Unit { id: EntityId; role: H1Role; born: number; x: number; group: number; side: number; shots: number[]; kill?: number; by?: 'shot' | 'lock' }
export interface Run {
  id: StageId; sim: SimImpl; events: Ev[]; replay: Replay
  hits: Array<{ at: number; role: string; bullet: boolean }>
  units: Map<EntityId, Unit>
  /** 场上没有任何可打或可锁目标的区间 [开始, 结束]。 */
  gaps: Array<[number, number]>
  ups: number[]
  /** 逐拍记录：玩家位置和每个可打目标的位置，供 reach() 计算三种口径。 */
  path: Array<[number, number]>
  open: Array<Array<{ id: EntityId; x: number; y: number; r: number; below: boolean; seen: boolean }>>
}
/** 很多格机体让每局都飞完。代理不看机体数，所以第三次受击以前与普通模式逐拍相同，生还 = 受击少于 3。 */
export const LONG: Partial<Tuning> = { hullMax: 99 }
export const NOLOCK: Partial<Tuning> = { lockTicks: 1e9 }

/** 主炮此刻真能打到、或准星此刻能锁的目标，排除屏幕外的。 */
export const playable = (e: Readonly<EntityView> & { shootable?: boolean }) =>
  e.targetable ? e.y >= 0 && e.y <= 560 : !!e.shootable && e.band === 'plane' && e.trans >= 1 && e.y > -10 && e.y < 680 && e.x > 0 && e.x < 480

export function run(id: StageId, act: Act, o: { replayInit?: Replay['init']; tuning?: Partial<Tuning>; invincible?: boolean; until?: number; watch?: (s: SimImpl, t: number) => void } = {}): Run {
  const init = o.replayInit ?? { levelId: id, seed: 1, ...(o.tuning ? { tuning: o.tuning } : {}), ...(o.invincible ? { mode: { volley: 'lift' as const, invincible: true } } : {}) }
  const sim = createLevelSim(init, getLevel(id)), rec = createRecorder(init, { pilot: 'h2-review' })
  const events: Ev[] = [], units: Run['units'] = new Map(), bullets = new Map<EntityId, string>(), hits: Run['hits'] = [], gaps: Run['gaps'] = [], ups: number[] = [], path: Run['path'] = [[240, 600]], open: Run['open'] = [[]]
  let from = 0
  while (sim.snapshot.status === 'playing' && sim.snapshot.tick < (o.until ?? END)) {
    const t = sim.snapshot.tick + 1, n = events.length, rank = sim.world.player.weaponLevel
    rec.step(sim, act(t, sim.snapshot))
    for (const e of sim.world.entities) {
      if (e.h1 && !units.has(e.id)) units.set(e.id, { id: e.id, role: e.h1.role, born: e.h1.born, x: e.h1.origin, group: e.h1.group, side: e.h1.side, shots: [] })
      else if ((e.kind === 'bullet' || e.kind === 'flak') && !bullets.has(e.id)) bullets.set(e.id, units.get(e.owner)?.role ?? '?')
    }
    sim.drainEvents(events)
    for (let i = n; i < events.length; i++) {
      const e = events[i]
      if (e.t === 'playerHit') hits.push({ at: t, role: units.get(e.by)?.role ?? bullets.get(e.by) ?? '?', bullet: !units.has(e.by) })
      else if (e.t === 'enemyFire') units.get(e.id)?.shots.push(t)
      else if (e.t === 'kill') { const u = units.get(e.id); if (u) { u.kill = t; u.by = e.by } }
    }
    if (sim.world.player.weaponLevel !== rank) ups.push(t)
    path[t] = [sim.world.player.x, sim.world.player.y]
    open[t] = sim.world.entities.filter(e => !e.dead && (e.shootable || e.targetable)).map(e => ({ id: e.id, x: e.x, y: e.y, r: e.radius, below: e.band === 'below', seen: playable(e) }))
    if (sim.world.entities.some(playable)) { if (from && t - from >= 1) gaps.push([from, t - 1]); from = 0 } else from ||= t
    o.watch?.(sim, t)
  }
  if (from) gaps.push([from, sim.snapshot.tick])
  return { id, sim, events, replay: rec.finish(sim), hits, units, gaps, ups, path, open }
}
export const still: Act = () => IDLE_INPUT
export const lift = (i: InputIntent): InputIntent => ({ ...i, pointerDown: false, fire: 'lift' })
const cap = (v: number, m: number) => Math.max(-m, Math.min(m, v))
/** 朝目标移动，每轴每拍不超过 speed。1e3 是搭场景用的瞬移，不代表可行走位。 */
export const go = (s: SimSnapshot, x: number, y: number, speed = 5) => move(cap(x - s.player.x, speed), cap(y - s.player.y, speed))
export const of = <T extends SimEvent['t']>(events: Ev[], t: T) => events.filter((e): e is Of<T> => e.t === t)
export const len = ([a, b]: [number, number]) => b - a + 1
export const longest = (gaps: Run['gaps'], a = 0, b = STOP) =>
  gaps.map(([x, y]): [number, number] => [Math.max(x, a), Math.min(y, b)]).filter(g => g[1] >= g[0]).sort((x, y) => len(y) - len(x))[0] ?? [a, a - 1]
/**
 * 三种空场。理论：模拟里有可受击或可锁的目标，不管在不在屏幕里。屏幕内：同时要求在战场可见范围。
 * 可达：屏幕内，并且从玩家此刻的位置按键盘速度移动，within 拍内能让主炮命中或叠上一锁（目标按本局真实轨迹走）。
 */
export function reach(r: Run, within = 45) {
  const out = { 理论: [] as Run['gaps'], 屏幕内: [] as Run['gaps'], 可达: [] as Run['gaps'] }, start: Record<string, number> = {}
  const mark = (k: keyof typeof out, t: number, ok: boolean) => { if (!ok) start[k] ||= t; else if (start[k]) { out[k].push([start[k], t - 1]); start[k] = 0 } }
  const last = r.open.length - 1
  for (let t = 1; t <= last; t++) {
    const [px, py] = r.path[t], seen = r.open[t].filter(e => e.seen)
    const can = seen.some(e => {
      for (let k = 0; k <= within && t + k <= last; k++) {
        const later = r.open[t + k].find(o => o.id === e.id)
        // 在这段时间里真的被打掉，当然算可达。
        if (!later) { const at = r.units.get(e.id)?.kill; return !!at && at <= t + within }
        if (e.below) { if (k >= 9 && Math.hypot(Math.max(0, Math.abs(later.x - px) - 5 * (k - 9)), Math.max(0, Math.abs(later.y + 120 - py) - 5 * (k - 9))) <= 40) return true; continue }
        const flight = (py - 18 - later.y) / 15
        if (flight >= 0 && k >= flight && Math.abs(later.x - px) - 5 * (k - flight) <= e.r + 11) return true
      }
      return false
    })
    mark('理论', t, r.open[t].length > 0); mark('屏幕内', t, seen.length > 0); mark('可达', t, can)
  }
  for (const k of Object.keys(out) as Array<keyof typeof out>) if (start[k]) out[k].push([start[k], last])
  return out
}
const three = (r: Run, a = 0, b = STOP - 1) => Object.entries(reach(r)).map(([k, g]) => { const m = longest(g, a, b); return `${k} ${len(m)}（t${m[0]}–${m[1]}）` }).join('，')
export const median = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1]
/** 一次齐射四锁、落在至少两个下层装置上，不含旗舰核心。 */
export const duals = (events: Ev[]) => of(events, 'volley').filter(v => v.locks === 4 && v.hits.length >= 2 && v.hits.every(h => h.kind === 'turret'))
export const flagship = (r: Run) => [...r.units.values()].find(u => u.role === 'breaker' || u.role === 'eclipse')
export function tally(list: string[]) {
  const n: Record<string, number> = {}
  for (const k of list) n[k] = (n[k] ?? 0) + 1
  return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}${v}`).join(' ') || '无'
}
export const source = (h: Run['hits'][number]) => h.role + (h.bullet ? '弹' : '机体')

// ---------- 排波与预告 ----------

/** v0.2 §3.2、§4.2 的分段出场数，手抄自策划稿，不从实现推导。 */
export const PLAN: Record<StageId, Partial<Record<H1Role, number[]>>> = {
  ice: { skim: [9, 6, 3, 9, 9, 12, 6], shutter: [0, 5, 5, 7, 8, 8, 2], crook: [0, 0, 2, 4, 4, 6, 0], breaker: [0, 0, 0, 0, 0, 0, 1], mooring: [1, 0, 2, 4, 4, 3, 0] },
  corona: { glider: [6, 6, 6, 9, 9, 12, 6], scribe: [2, 4, 4, 6, 6, 6, 2], chord: [0, 0, 2, 3, 4, 4, 0], eclipse: [0, 0, 0, 0, 0, 0, 1], relay: [1, 0, 1, 4, 4, 4, 0] },
}
const CUT = [0, 1080, 2160, 3600, 5400, 7200, 9000, END]
export const counted = (id: StageId, role: H1Role) => CUT.slice(1).map((b, i) => STAGES[id].h1.entries.filter(e => e.role === role && e.at >= CUT[i] && e.at < b).length)

/** 不击杀时每拍有几种需要判断的预告：开门、折刃转向、录点、合弦、升弹、旗舰。镜鳐翻面不计。 */
export function cues(id: StageId) {
  const out: Array<[number, string]> = []
  run(id, still, { invincible: true, tuning: { shotDamage: 0, ...NOLOCK }, watch(sim, t) {
    const set = new Set<string>()
    for (const e of sim.world.entities) {
      const a = e.h1
      if (e.kind === 'flak' && !e.harmful) set.add('升弹')
      if (!a || a.stopped) continue
      const warn = t >= a.warnAt && t < a.fireAt
      if (a.role === 'shutter' && warn) set.add('开门')
      if (a.role === 'crook' && warn) set.add('折刃')
      if (a.role === 'relay' && warn) set.add('升弹')
      if (a.role === 'scribe' && a.aim) set.add('录点')
      if (a.role === 'chord' && a.aim) set.add('合弦')
      if ((a.role === 'breaker' && warn && a.fireAt) || (a.role === 'socket' && a.aim)) set.add('旗舰')
    }
    if (set.size > 2) out.push([t, [...set].sort().join('+')])
  } })
  const spans: Array<{ from: number; to: number; kinds: string }> = []
  for (const [t, kinds] of out) {
    const last = spans.at(-1)
    if (last && last.kinds === kinds && last.to === t - 1) last.to = t
    else spans.push({ from: t, to: t, kinds })
  }
  return spans
}
function budget(only?: StageId) {
  for (const id of only ? [only] : IDS) {
    for (const [role, want] of Object.entries(PLAN[id]) as Array<[H1Role, number[]]>) {
      const got = counted(id, role), sum = (l: number[]) => l.reduce((a, b) => a + b, 0)
      console.log(`${id} ${role.padEnd(8)} 实际 ${got.join('/')} = ${sum(got)}${got.join() === want.join() ? '，与 v0.2 一致' : `，v0.2 为 ${want.join('/')} = ${sum(want)}`}`)
    }
    const over = cues(id)
    console.log(`${id} 同时超过两种预告：${over.map(o => `t${o.from}–${o.to} ${o.kinds}`).join('；') || '无'}`)
    const ref = run(id, still, { invincible: true, tuning: { shotDamage: 0, ...NOLOCK } })
    console.log(`${id} 一架都不打时的空场 >300 拍：${ref.gaps.filter(g => len(g) > 300).map(g => `t${g[0]}–${g[1]}（${len(g)}）`).join('；') || '无'}`)
  }
}

// ---------- 无伤路线与双目标四锁 ----------

/** 只看当前局面的手动规则：下层装置优先，成对装置攒四锁一次放。 */
function wish(s: SimSnapshot, t: number, gunner: boolean) {
  const below = s.entities.filter(e => e.band === 'below' && e.h1 && e.locks < e.hp && e.y > 0 && e.y < 540 && (e.targetable || (e.h1.sealedUntil >= t && e.h1.sealedUntil - t < 100 && !e.h1.side)))
  const p = s.player, near = (list: typeof below) => list.sort((a, b) => Math.hypot(a.x - p.x, a.y + 120 - p.y) - Math.hypot(b.x - p.x, b.y + 120 - p.y))[0]
  const open = near(below.filter(e => e.targetable)), soon = near(below.filter(e => !e.targetable))
  const target = gunner ? undefined : open ?? soon
  // 已有两锁、另一座还没开放时继续等，不提前放掉。
  const more = below.length > 0 || s.entities.some(e => e.h1?.role === 'mooring' && !e.targetable && e.h1.sealedUntil >= t && e.h1.sealedUntil - t < 130) || s.entities.some(e => e.h1?.role === 'relay' && e.y <= 0)
  const fire = !gunner && (p.lockTotal >= 4 || (p.lockTotal > 0 && !more))
  if (target) return { x: target.x, y: Math.max(300, Math.min(680, target.y + 120)), fire }
  const plane = s.entities.filter(e => e.band === 'plane' && e.h1 && e.y < 420 && e.trans > 0.2).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]
  return { x: plane?.x ?? 240, y: 600, fire }
}
const DIRS: Array<[number, number]> = [[0, 0], ...Array.from({ length: 8 }, (_, i): [number, number] => [Math.round(Math.cos(i * Math.PI / 4)) * 5, Math.round(Math.sin(i * Math.PI / 4)) * 5])]
/** 每 5 拍克隆局面向前看 50 拍，选不受击、净距够、又离目标近的方向。速度不超过键盘。 */
export function planner(sim: () => SimImpl, gunner = false): Act {
  let dir = DIRS[0], goal = { x: 240, y: 600, fire: false }
  return (t, s) => {
    goal = wish(s, t, gunner)
    if (t % 5 === 1) {
      let best = Infinity
      const near = s.entities.some(e => e.harmful || (e.kind === 'flak'))
      const direct: [number, number] = [cap(goal.x - s.player.x, 5), cap(goal.y - s.player.y, 5)]
      const options = near ? [direct, ...DIRS] : [direct]
      if (options.length === 1) dir = direct
      else for (const d of options) for (const hold of [5, 20]) {
        const c = sim().clone(), before = c.world.hitsTaken
        let cost = 0
        for (let k = 0; k < 50; k++) {
          c.step(k < hold ? move(d[0], d[1]) : IDLE_INPUT)
          const p = c.world.player
          if (c.world.hitsTaken > before) { cost += 1e6 - k * 1e3; break }
          for (const e of c.world.entities) if (e.harmful && e.band === 'plane') { const q = Math.hypot(e.x - p.x, e.y - p.y) - e.radius - p.coreR; if (q < 6) cost += (6 - q) * 20 }
          if (k === hold - 1) cost += Math.hypot(goal.x - p.x, goal.y - p.y)
        }
        if (cost < best) { best = cost; dir = d }
      }
    }
    const input = move(Math.abs(goal.x - s.player.x) < Math.abs(dir[0]) && dir === DIRS[0] ? 0 : dir[0], dir[1])
    return goal.fire ? lift(input) : input
  }
}
/** 规则、机体和参数全部用默认值，gunner 时只额外关闭锁定。 */
export function cleanRun(id: StageId, gunner = false) {
  const tuning = gunner ? NOLOCK : undefined
  // 第一拍还拿不到局面，用同参数的新局代替：t=0 时两者状态相同。
  let live = createLevelSim({ levelId: id, seed: 1, ...(tuning ? { tuning } : {}) }, getLevel(id))
  return run(id, planner(() => live, gunner), { tuning, watch(sim) { live = sim } })
}

export const pairs = (id: StageId): Array<[number, number]> => {
  const list = STAGES[id].h1.entries.filter(e => (e.role === 'mooring' && e.group) || (e.role === 'relay' && e.at > 2400)).map(e => e.at)
  const out: Array<[number, number]> = []
  for (let i = 0; i + 1 < list.length; i++) if (list[i + 1] - list[i] < 60) out.push([list[i], list[++i]])
  return out
}
function describe(r: Run) {
  const w = r.sim.world, f = flagship(r), g = longest(r.gaps)
  return `${w.status} t${w.tick} 受击 ${r.hits.length} 机体 ${w.player.hull} 击毁 ${w.kills} 得分 ${w.score} 升级 t${r.ups.join('/')} 旗舰 ${f?.kill ? `t${f.kill} ${f.by}` : '撤离'} 最长空场 t${g[0]}–${g[1]}（${len(g)}）`
}
function cleans(only?: StageId) {
  for (const id of only ? [only] : IDS) for (const gunner of [false, true]) {
    const r = cleanRun(id, gunner)
    console.log(`${id} ${gunner ? '纯主炮' : '锁定'} 前瞻路线：${describe(r)}${r.hits.length ? ` 受击 ${r.hits.map(h => `t${h.at} ${source(h)}`).join(' ')}` : ''}`)
    console.log(`    空场 >300 拍：${r.gaps.filter(g => len(g) > 300).map(g => `t${g[0]}–${g[1]}（${len(g)}）`).join('；') || '无'}；停火前最长：${three(r)}`)
    if (gunner) continue
    const four = duals(r.events)
    console.log(`    成对装置 ${pairs(id).length} 组，双目标四锁 ${four.length} 次：${four.map(v => `t${v.tick}`).join(' ')}`)
  }
}

// ---------- 延迟与手抖 ----------

export const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1)
export interface Hand { /** 敌人和弹晚看到多少拍，自己的位置不延迟。看到后按当时速度直线外推。 */ lag: number; /** 不做外推，当作下限。 */ blind?: boolean; /** 走位执行误差，像素。加在动作上，代理自己不知道。 */ shake: number; speed?: number }
/** 先单列，再叠加。每个种子另给一个停留高度，避免无手抖时 24 局完全相同。 */
export const HANDS: Array<[string, Hand]> = [
  ['基准', { lag: 0, shake: 0 }],
  ['只延迟 8', { lag: 8, shake: 0 }], ['只延迟 15', { lag: 15, shake: 0 }], ['只延迟 24', { lag: 24, shake: 0 }],
  ['只手抖 ±8', { lag: 0, shake: 8 }], ['只手抖 ±16', { lag: 0, shake: 16 }], ['只手抖 ±30', { lag: 0, shake: 30 }],
  ['延迟 15+手抖 16', { lag: 15, shake: 16 }], ['延迟 24+手抖 30，慢速', { lag: 24, shake: 30, speed: 3.5 }],
]
const freeze = (s: SimSnapshot): SimSnapshot => ({ ...s, player: { ...s.player, reticle: { ...s.player.reticle } }, entities: s.entities.map(e => ({ ...e, h1: e.h1 && { ...e.h1 } })) })
export function handicap(act: Act, hand: Hand, seed: number): Act {
  let rnd = (seed * 7919) >>> 0, from = [0, 0], to = [0, 0], off = [0, 0]
  const random = () => (rnd = (Math.imul(rnd, 1664525) + 1013904223) >>> 0) / 2 ** 32, queue: SimSnapshot[] = []
  return (t, s) => {
    let view = s
    if (hand.lag) {
      queue.push(freeze(s))
      const old = queue.length > hand.lag ? queue.shift()! : queue[0]
      // 新目标要过 lag 拍才存在；已看到的按直线外推，转向和新开火仍然会晚知道。
      const ahead = hand.blind ? old.entities : old.entities.map(e => { const dx = (e.x - e.px) * hand.lag, dy = (e.y - e.py) * hand.lag; return { ...e, x: e.x + dx, y: e.y + dy, px: e.px + dx, py: e.py + dy } })
      view = { ...old, entities: ahead, player: { ...old.player, x: s.player.x, y: s.player.y, px: s.player.px, py: s.player.py } }
    }
    const input = act(t, view)
    if (!hand.shake) return input
    if (t % 12 === 0) { from = to; to = [(random() * 2 - 1) * hand.shake, (random() * 2 - 1) * hand.shake] }
    const u = (t % 12) / 12, now = [0, 1].map(i => from[i] + (to[i] - from[i]) * u), d = move(now[0] - off[0], now[1] - off[1])
    off = now
    return { ...input, dragDx: input.dragDx + d.dragDx, dragDy: input.dragDy + d.dragDy }
  }
}
export function fly(id: StageId, style: PilotOptions['style'], seed: number, hand: Hand) {
  const pilot = makePilot({ style, seed, y: 520 + (seed % 9) * 20, speed: hand.speed ?? 5 })
  return run(id, handicap((_t, s) => pilot.act(s), hand, seed), { tuning: { ...LONG, ...(style === 'gun' ? NOLOCK : {}) } })
}
/** 每架炮位机的结局。首发数按机型：录针 2 发，合弦同拍 2 发，闸翼每次 1 组。 */
export function fates(r: Run, role: 'scribe' | 'chord') {
  const out: string[] = [], lead = role === 'scribe' ? 114 : 120
  for (const u of r.units.values()) {
    if (u.role !== role) continue
    if (u.shots.length === 2) out.push('打满')
    else if (u.shots.length === 1) out.push('只打首发')
    else if ((u.kill ?? Infinity) <= u.born + 60) out.push('取样前被毁')
    else if ((u.kill ?? Infinity) <= u.born + lead) out.push('首发前被毁')
    else out.push('未开火')
  }
  return out
}
const mean = (l: number[]) => (l.reduce((a, b) => a + b, 0) / l.length).toFixed(1)
export function after(r: Run) {
  const k = flagship(r)?.kill
  return k ? longest(r.gaps, k + 1, STOP - 1) : null
}
function hands(only?: StageId, want?: string) {
  for (const id of only ? [only] : IDS) for (const style of ['snap', 'hold', 'gun'] as const) if (!want || want === style) for (const [name, hand] of HANDS) {
    const rs = SEEDS.map(seed => fly(id, style, seed, hand)), alive = rs.filter(r => r.hits.length < 3).length
    const gap = rs.map(r => longest(r.gaps)).sort((a, b) => len(a) - len(b)), mid = gap[gap.length >> 1], max = gap.at(-1)!
    const kills = rs.map(r => flagship(r)?.kill ?? 99999), tail = rs.map(after).filter(g => !!g).map(len)
    const fire = id === 'corona' ? `；录针 ${tally(rs.flatMap(r => fates(r, 'scribe')))}；合弦 ${tally(rs.flatMap(r => fates(r, 'chord')))}` : `；双四锁 ${mean(rs.map(r => duals(r.events).length))}`
    console.log(`${id} ${style} ${name}：生还 ${alive}/24 无伤 ${rs.filter(r => !r.hits.length).length} 受击 ${mean(rs.map(r => r.hits.length))}（${tally(rs.flatMap(r => r.hits.map(source)))}）；升级中位 ${[0, 1, 2].map(i => 't' + median(rs.map(r => r.ups[i]))).join('/')}；空场 中位 ${len(mid)} 最长 ${len(max)}（t${max[0]}–${max[1]}）；旗舰击毁 ${kills.filter(k => k < 99999).length} 中位 t${median(kills)}，其后空场 ${tail.length ? `中位 ${median(tail)} 最长 ${Math.max(...tail)}` : '—'}${fire}`)
  }
}

// ---------- 升级 ----------

export const GOAL: Record<StageId, number[]> = { ice: [9, 23, 50], corona: [7, 23, 48] }
function upgrades(only?: StageId) {
  for (const id of only ? [only] : IDS) {
    const idle = run(id, still, { invincible: true, tuning: { shotDamage: 0, ...NOLOCK } })
    console.log(`${id} 一架不打：保底升级 t${idle.ups.join('/')}`)
    const list = [...idle.units.values()].filter(u => u.role !== 'socket')
    // 目标第一次可受击或可锁的时刻，取自不击杀的整局。
    const first = new Map<EntityId, number>()
    idle.open.forEach((l, t) => l.forEach(e => { if (e.seen && !first.has(e.id)) first.set(e.id, t) }))
    console.log(`    到 t1800/4500/7200：已入场 ${[1800, 4500, 7200].map(t => list.filter(u => u.born <= t).length).join('/')}，已在屏幕内可打 ${[1800, 4500, 7200].map(t => list.filter(u => (first.get(u.id) ?? Infinity) <= t).length).join('/')}，门槛 ${GOAL[id].join('/')}`)
    for (const style of ['snap', 'gun'] as const) for (const [name, hand] of [HANDS[0], HANDS[2], HANDS.at(-1)!]) {
      const rs = SEEDS.map(seed => fly(id, style, seed, hand)), kills = (r: Run, t: number) => [...r.units.values()].filter(u => (u.kill ?? Infinity) <= t).length
      console.log(`    ${style} ${name}：击毁中位 ${[1800, 4500, 7200].map(t => median(rs.map(r => kills(r, t)))).join('/')}（最少 ${[1800, 4500, 7200].map(t => Math.min(...rs.map(r => kills(r, t)))).join('/')}），升级最早–最晚 ${[0, 1, 2].map(i => `t${Math.min(...rs.map(r => r.ups[i]))}–${Math.max(...rs.map(r => r.ups[i]))}`).join(' / ')}`)
    }
  }
}

// ---------- 真机回放 ----------

/** 本地真机回放，只读。文件不入库，测试不依赖它。 */
export function human(path: string) {
  const file = JSON.parse(readFileSync(path, 'utf8')) as Replay, check = runReplay(file), inputs = check.inputs, id = file.init.levelId as StageId
  const r = run(id, t => inputs[t - 1] ?? IDLE_INPUT, { tuning: file.init.tuning, replayInit: check.sim.init, until: inputs.length })
  console.log(`${path}\n${id} 回放 ${check.ok && check.finalOk && r.sim.hash() === file.final.hash ? '一致' : '不一致'}，哈希 ${file.hashes.length}；${describe(r)}`)
  console.log(`    受击 ${r.hits.map(h => `t${h.at} ${source(h)}`).join(' ') || '无'}`)
  console.log(`    齐射 ${of(r.events, 'volley').map(v => `t${v.tick} ${v.cause} ${v.locks}/${v.hits.length}`).join('，')}`)
  console.log(`    双目标四锁 ${duals(r.events).length}，清弹 ${r.sim.world.cancels}，拆核 ${of(r.events, 'coreBreak').map(e => `t${e.tick}`).join(' ') || '无'}，打掉装置 ${[...r.units.values()].filter(u => (u.role === 'mooring' || u.role === 'relay') && u.kill).length}/14`)
  console.log(`    最长空场 ${three(r)}；旗舰击毁后 ${flagship(r)?.kill ? three(r, flagship(r)!.kill! + 1) + `，合计 ${idle(r, flagship(r)!.kill! + 1)}/${STOP - flagship(r)!.kill! - 1} 拍无目标` : '—'}`)
  if (id === 'corona') console.log(`    录针 ${tally(fates(r, 'scribe'))}；合弦 ${tally(fates(r, 'chord'))}`)
  const xs = r.path.map(p => p[0]).sort((a, b) => a - b), ys = r.path.map(p => p[1]).sort((a, b) => a - b), q = (l: number[]) => [0.1, 0.5, 0.9].map(k => Math.round(l[Math.floor(l.length * k)])).join('/')
  console.log(`    位置 10/50/90 分位 x ${q(xs)} y ${q(ys)}`)
}

// ---------- 联动锚 ----------

/** 在 from 拍之前不动不打（无敌、零伤害），返回可反复克隆的局面。 */
export function stage(id: StageId, from: number, tuning: Partial<Tuning> = { shotDamage: 0 }) {
  const sim = createLevelSim({ levelId: id, seed: 1, mode: { volley: 'lift', invincible: true }, tuning }, getLevel(id))
  while (sim.snapshot.tick < from - 1) sim.step(go(sim.snapshot, 22, 680, 1e3))
  sim.drainEvents([])
  return sim
}
export const anchors = () => STAGES.ice.h1.entries.filter(e => e.role === 'mooring' && e.group).map(e => ({ at: e.at, x: e.x, group: e.group!, open: e.at + (e.group! % 2 ? 220 : 276) }))
/** 逐拍拆第 group 座锚，返回所有不符。期望：清掉且只清掉本组在途弹，本组不再开火，别组节拍不变，练习锚不清弹。 */
export function ownership(a: ReturnType<typeof anchors>[number], span = 130, step = 1) {
  const bad: string[] = [], end = a.open + 18 + span + 260
  const members = (s: SimImpl) => new Map(s.world.entities.filter(e => e.h1?.role === 'shutter').map(e => [e.id, e.h1!.group]))
  const schedule = (s: SimImpl, until: number) => {
    const log: Array<[number, number]> = [], group = members(s), ev: SimEvent[] = []
    while (s.snapshot.tick < until) {
      s.step(go(s.snapshot, 22, 680, 1e3))
      for (const [k, v] of members(s)) group.set(k, v)
      ev.length = 0
      s.drainEvents(ev)
      for (const e of of(ev, 'enemyFire')) log.push([e.tick, group.get(e.id) ?? 0])
    }
    return log
  }
  const base = stage('ice', a.open - 2), first = a.open + 18
  let checked = 0, saved = 0
  for (let at = first; at <= first + span; at += step) {
    const s = base.clone()
    const spot = (t: number) => 1.5 * (t - a.at - 18) + 120
    while (s.snapshot.tick < at - 1) { const t = s.snapshot.tick + 1; s.step(t >= at - 22 ? go(s.snapshot, a.x, spot(t), 1e3) : go(s.snapshot, 22, 680, 1e3)) }
    if (spot(at) > 680) break
    const bullets = s.world.entities.filter(e => e.kind === 'bullet'), own = bullets.filter(b => b.gateGroup === a.group).length
    const ref = s.clone(), ev: SimEvent[] = [], refEv: SimEvent[] = [], group = members(s)
    s.drainEvents([])
    s.step(lift(go(s.snapshot, a.x, spot(at), 1e3)))
    s.drainEvents(ev)
    ref.step(go(ref.snapshot, a.x, spot(at), 1e3))
    ref.drainEvents(refEv)
    // 拆锚当拍也可能轮到某组开火，两边都要算上。
    const same = (l: SimEvent[]) => of(l, 'enemyFire').map((e): [number, number] => [e.tick, group.get(e.id) ?? 0])
    checked++
    const cut = of(ev, 'cancel').reduce((n, e) => n + e.points.length, 0), kill = of(ev, 'kill').filter(e => e.by === 'lock')
    if (kill.length !== 1) { bad.push(`t${at} 拆掉 ${kill.length} 座`); continue }
    if (cut !== own) bad.push(`t${at} 清 ${cut} 应为 ${own}`)
    const left = [...same(ev), ...schedule(s, end)], want = [...same(refEv), ...schedule(ref, end)]
    if (left.some(([, g]) => g === a.group)) bad.push(`t${at} 本组仍开火`)
    if (left.filter(([, g]) => g !== a.group).join(';') !== want.filter(([, g]) => g !== a.group).join(';')) bad.push(`t${at} 别组节拍改变`)
    saved = Math.max(saved, cut + 3 * want.filter(([, g]) => g === a.group).length)
  }
  return { bad, checked, saved }
}
function groups() {
  for (const a of anchors()) {
    const r = ownership(a)
    console.log(`锚 ${String(a.group).padStart(2)} x=${a.x} t${a.open} 开放，最早 t${a.open + 18} 拆：逐拍 ${r.checked}，不符 ${r.bad.length} ${r.bad.slice(0, 3).join('；')}；最多省 ${r.saved} 发`)
  }
}

// ---------- 合弦 ----------

/** 取样前后分别站在 x0 / x1，返回两发的瞄准误差、与旧点最近时刻和是否命中。 */
export function chordShot(born: number, x0: number, y0: number, x1: number, y1 = y0) {
  const s = stage('corona', born + 40), sample = born + 60
  let id = 0
  const bullets = new Map<EntityId, { near: number; when: number; from: number }>(), ev: SimEvent[] = []
  const hits: EntityId[] = []
  while (s.snapshot.tick < born + 330) {
    const t = s.snapshot.tick + 1
    s.step(t <= sample ? go(s.snapshot, x0, y0, 1e3) : go(s.snapshot, x1, y1, 5))
    id ||= s.world.entities.find(e => e.h1?.role === 'chord' && e.h1.born === born)?.id ?? 0
    for (const b of s.world.entities) if (b.kind === 'bullet' && b.owner === id) {
      const d = Math.hypot(b.x - x0, b.y - y0), old = bullets.get(b.id) ?? { near: Infinity, when: 0, from: t }
      if (d < old.near) { old.near = d; old.when = t }
      bullets.set(b.id, old)
      if (Math.hypot(b.x - s.world.player.x, b.y - s.world.player.y) < b.radius + 4 && !hits.includes(b.id)) hits.push(b.id)
    }
  }
  s.drainEvents(ev)
  return { shots: of(ev, 'enemyFire').filter(e => e.id === id).map(e => ({ at: e.tick, x: e.x })), bullets: [...bullets.values()], hits: hits.length }
}
function chords() {
  const list = STAGES.corona.h1.entries.filter(e => e.role === 'chord'), bad: string[] = []
  let spread = 0
  for (const c of list) for (const [x0, y0] of [[240, 600], [60, 560], [420, 480], [c.x, 400]] as const) {
    const stay = chordShot(c.at, x0, y0, x0), away = chordShot(c.at, x0, y0, x0 < 240 ? x0 + 120 : x0 - 120)
    const tag = `t${c.at} 取样 (${x0},${y0})`
    for (const [n, r] of [['原地', stay], ['移开', away]] as const) {
      if (r.shots.length !== 2 || r.shots.some(s => s.at !== c.at + 120) || r.shots[1].x - r.shots[0].x !== 72) bad.push(`${tag} ${n} 开火 ${JSON.stringify(r.shots)}`)
      if (r.bullets.some(b => b.near > 1.8)) bad.push(`${tag} ${n} 偏离旧点 ${r.bullets.map(b => b.near.toFixed(1))}`)
    }
    spread = Math.max(spread, Math.abs(stay.bullets[0].when - stay.bullets[1].when))
    if (!stay.hits) bad.push(`${tag} 原地没有命中`)
    if (away.hits) bad.push(`${tag} 移开 120 仍命中`)
  }
  console.log(`合弦 ${list.length} 架 × 4 个取样点：不符 ${bad.length} ${bad.slice(0, 4).join('；')}；两弹到旧点最多相差 ${spread} 拍`)
  for (const dx of [6, 9, 12, 16, 20, 30]) console.log(`    从 (240,600) 取样后只移开 ${dx}px：命中 ${list.filter(c => chordShot(c.at, 240, 600, 240 + dx).hits).length}/${list.length}`)
  for (const [name, hand] of HANDS) for (const style of ['snap', 'gun'] as const) {
    const rs = SEEDS.map(seed => fly('corona', style, seed, hand)), by = (role: 'scribe' | 'chord') => {
      const waves = [[0, 1800], [1800, 4500], [4500, 7200], [7200, 9400]].map(([a, b]) => {
        const l = rs.flatMap(r => [...r.units.values()].filter(u => u.role === role && u.born >= a && u.born < b))
        return l.length ? `${Math.round(100 * l.filter(u => u.shots.length).length / l.length)}%` : '—'
      })
      return waves.join('/')
    }
    console.log(`${name} ${style}：至少打出一发的比例（I/II/III/IV 级时段） 录针 ${by('scribe')} 合弦 ${by('chord')}`)
  }
}

// ---------- 冕蚀与破冰犁 ----------

export const nextGun = (side: number, at: number) => { let t = side < 0 ? 9360 : 9432; while (t < at) t += 180; return t }
const coreX = (side: number) => 240 + 92 * side
export function split(base: SimImpl, side: -1 | 1, at: number) {
  const s = base.clone(), ev: SimEvent[] = []
  while (s.snapshot.tick < at - 1) { const near = s.snapshot.tick + 1 >= at - 42; s.step(go(s.snapshot, near ? coreX(side) : 240, near ? 312 : 680, 1e3)) }
  const cores = s.world.entities.filter(e => e.kind === 'core'), own = cores.find(c => c.h1!.side === side)!, other = cores.find(c => c.h1!.side === -side)!
  const bullets = s.world.entities.filter(e => e.kind === 'bullet'), flying = bullets.filter(b => b.owner === own.id).length
  const ref = s.clone(), refEv: SimEvent[] = []
  s.drainEvents([])
  s.step(lift(go(s.snapshot, coreX(side), 312, 1e3)))
  ref.step(go(ref.snapshot, 240, 680, 1e3))
  let sealed = 0
  while (s.snapshot.tick < END) {
    s.step(go(s.snapshot, 240, 680, 1e3)); ref.step(go(ref.snapshot, 240, 680, 1e3))
    if (s.snapshot.tick < STOP && !s.world.find(other.id)?.targetable) sealed++
  }
  s.drainEvents(ev); ref.drainEvents(refEv)
  const fire = (l: SimEvent[], id: number) => of(l, 'enemyFire').filter(e => e.id === id).map(e => e.tick).join()
  return {
    breaks: of(ev, 'coreBreak'), cancels: of(ev, 'cancel').reduce((n, e) => n + e.points.length, 0), flying,
    silent: fire(ev, own.id) === '', kept: fire(ev, other.id) === fire(refEv, other.id), rest: fire(ev, other.id).split(',').length, sealed, kills: of(ev, 'kill').length, end: s.world.status,
  }
}
export function twin(base: SimImpl, at: number) {
  const s = base.clone(), leg = (t: number, from: number) => (t < from + 19 ? -1 : 1), ev: SimEvent[] = []
  let flying = 0, score = 0
  while (s.snapshot.tick < at + 200) {
    const t = s.snapshot.tick + 1, x = t < 9400 ? coreX(leg(t, 9361)) : t >= at - 40 && t <= at ? coreX(leg(t, at - 40)) : 240
    if (t === at) { flying = s.world.entities.filter(b => b.kind === 'bullet' && s.world.find(b.owner)?.kind === 'core').length; score = s.world.score; s.drainEvents([]) }
    const input = go(s.snapshot, x, t < 9400 || (t >= at - 40 && t <= at) ? 312 : 680, 1e3)
    s.step(t === 9400 || t === at ? lift(input) : input)
  }
  s.drainEvents(ev)
  const main = of(ev, 'kill').filter(e => e.kind === 'gunship')
  return { breaks: of(ev, 'coreBreak').length, down: of(ev, 'coreBreak').every(e => e.shipDown), ships: main.length, cancels: of(ev, 'cancel').reduce((n, e) => n + e.points.length, 0), flying, gain: of(ev, 'coreBreak').reduce((n, e) => n + e.bonus, 0) + main.reduce((n, e) => n + e.score, 0), late: of(ev, 'enemyFire').filter(e => e.y === 180).length, score: s.world.score - score }
}
function cores() {
  const base = stage('corona', 9350)
  for (const side of [-1, 1] as const) {
    const bad: string[] = []
    let seen = 0
    for (let at = 9403; at <= 9583; at++) {
      const r = split(base, side, at)
      if (r.breaks.length !== 1 || r.breaks[0].tick !== at || r.breaks[0].shipDown || r.kills) bad.push(`t${at} 拆核 ${r.breaks.length} 击毁 ${r.kills}`)
      if (r.cancels !== r.flying) bad.push(`t${at} 清 ${r.cancels} 应为 ${r.flying}`)
      if (!r.silent) bad.push(`t${at} 被拆侧仍开火`)
      if (!r.kept) bad.push(`t${at} 存活侧节拍改变`)
      if (r.sealed) bad.push(`t${at} 存活核被封 ${r.sealed}`)
      if (r.end !== 'won') bad.push(`t${at} ${r.end}`)
      seen++
    }
    console.log(`先拆${side < 0 ? '左' : '右'} t9403–9583 逐拍 ${seen}：不符 ${bad.length} ${bad.slice(0, 4).join('；')}`)
  }
  const wrong: string[] = []
  for (let at = 9445; at <= 9640; at++) { const r = twin(base, at); if (r.breaks !== 2 || !r.down || r.ships !== 1 || r.late || r.cancels !== r.flying || r.gain !== 2800) wrong.push(`t${at} ${JSON.stringify(r)}`) }
  console.log(`同拍双拆 t9445–9640 逐拍：不符 ${wrong.length} ${wrong.slice(0, 2).join('；')}`)
  const ref = stage('corona', 10520), ev: SimEvent[] = []
  while (ref.world.status === 'playing') ref.step(go(ref.snapshot, 240, 680, 1e3))
  ref.drainEvents(ev)
  console.log(`撤离：最后开火 t${Math.max(...of(ev, 'enemyFire').map(e => e.tick))}，t${STOP} 后开火 ${of(ev, 'enemyFire').filter(e => e.tick >= STOP).length}，终局 ${ref.world.status} t${ref.world.tick}，终局清弹计分 ${of(ev, 'cancel').length}`)
}

/** 旗舰在第 at 拍被直接拿掉（不计分的夹具），之后由零延迟代理清场，看还剩多长空场。 */
export function removed(id: StageId, at: number, style: PilotOptions['style'] = 'snap') {
  const pilot = makePilot({ style, y: 600, speed: 5 })
  const r = run(id, (_t, s) => pilot.act(s), { tuning: { ...LONG, ...NOLOCK }, watch(sim, t) {
    if (t !== at) return
    for (const e of [...sim.world.entities]) if (e.kind === 'gunship' && !e.dead) sim.world.despawn(e, 'killed')
    sim.world.compact()
  } })
  return { r, gap: longest(r.gaps, at, STOP - 1), all: r.gaps.map(([a, b]): [number, number] => [Math.max(a, at), b]).filter(g => len(g) > 180 && g[0] >= at) }
}
/** 第一排从 x=300 的缝里等过去，再到核心正下方，四锁放一次、两锁再放一次。之前由零延迟代理清场。 */
export function rush(tuning: Partial<Tuning> = {}) {
  const pilot = makePilot({ style: 'snap', y: 600, speed: 5 })
  return run('ice', (t, s) => {
    const core = s.entities.find(e => e.kind === 'core' && e.h1)
    if (t < 9250 || !core) return pilot.act(s)
    const input = go(s, t < 9362 ? 300 : 240, 322)
    return s.player.lockTotal >= 4 || (core.locks > 0 && core.locks >= core.hp) ? lift(input) : input
  }, { tuning })
}
/** 旗舰消失后到停火前，没有目标的总拍数。 */
export const idle = (r: Run, from: number) => r.gaps.reduce((n, [a, b]) => n + Math.max(0, Math.min(b, STOP - 1) - Math.max(a, from) + 1), 0)
function flagships() {
  const r = rush(), f = flagship(r)!
  const rows = [...new Set(f.shots)]
  console.log(`破冰犁最快锁毁：t${f.kill} ${f.by}，击毁前开火 ${rows.join(' ')}，受击 ${r.hits.length}（默认参数）；到 t10560 之间无目标合计 ${idle(r, f.kill! + 1)}/${STOP - f.kill! - 1} 拍；三种口径最长 ${three(r, f.kill! + 1)}；其后空场 >180：${r.gaps.filter(g => g[0] > 9300 && len(g) > 180).map(g => `t${g[0]}–${g[1]}（${len(g)}）`).join('；') || '无'}`)
  for (const id of IDS) {
    const list = Array.from({ length: 53 }, (_, i) => (id === 'ice' ? 9474 : 9404) + i * 20).map(at => ({ at, ...removed(id, at) })).sort((a, b) => len(b.gap) - len(a.gap))
    console.log(`${id} 旗舰在 t${id === 'ice' ? 9474 : 9404}…+1040 每 20 拍一档被击毁：其后到 t${STOP} 的最长空场 ${len(list[0].gap)}（t${list[0].at} 击毁，t${list[0].gap[0]}–${list[0].gap[1]}），超过 300 拍的档 ${list.filter(x => len(x.gap) > 300).length}/53`)
    const from = id === 'ice' ? 9474 : 9404, early = removed(id, from)
    console.log(`    最早档到 t10560 之间无目标合计 ${idle(early.r, from + 1)}/${STOP - from - 1} 拍；空场 >180：${early.all.map(g => `t${g[0]}–${g[1]}（${len(g)}）`).join('；')}`)
  }
}

// ---------- 定点扫描 ----------

const text = (xs: number[], step = 1) => {
  const out: Array<[number, number]> = []
  for (const x of xs) { const l = out.at(-1); if (l && x === l[1] + step) l[1] = x; else out.push([x, x]) }
  return out.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(' ') || '无'
}
/** 从开场起停在 (x, y)，只有自动主炮和满锁自动齐射。返回不动也能活到终点的位置。 */
function camps(only?: StageId) {
  for (const id of only ? [only] : IDS) for (const y of [140, 160, 180, 240, 300, 380, 450, 520, 600, 640, 680]) {
    const alive: number[] = [], safe: number[] = []
    for (let x = 22; x <= 458; x += 4) { const r = run(id, still, { tuning: { spawnX: x, spawnY: y } }); if (r.sim.world.status === 'won') alive.push(x); if (!r.hits.length) safe.push(x) }
    console.log(`${id} 定点 y=${y}：110 个位置里活到终点 ${alive.length}（${text(alive, 4)}），全程无伤 ${safe.length}（${text(safe, 4)}）`)
  }
}

// ---------- 建模冻结参数 ----------

/** 从实跑里量出的炮口偏移（相对机体中心，y 向下）、判定半径和血量。 */
export function mounts() {
  const out = new Map<string, { hp: number; radius: number; muzzles: Set<string>; y: Set<number> }>()
  for (const id of IDS) {
    const at = new Map<EntityId, string>(), base = new Map<EntityId, [number, number]>()
    run(id, still, { invincible: true, tuning: { shotDamage: 0, ...NOLOCK }, watch(sim) {
      const all = sim.world.entities
      for (const e of all) if (e.h1) {
        const role = `${id} ${e.h1.role}${e.h1.role === 'socket' ? (e.h1.side < 0 ? ' 左' : e.h1.side ? ' 右' : ' 中') : ''}`
        at.set(e.id, role); base.set(e.id, [e.x, e.y])
        if (!out.has(role)) out.set(role, { hp: e.hpMax, radius: e.radius, muzzles: new Set(), y: new Set() })
        if (e.h1.role === 'socket') { const ship = sim.world.find(e.parent)!; out.get(role)!.y.add(Math.round(e.y - ship.y)) }
      }
      for (const b of all) {
        const from = base.get(b.owner), role = at.get(b.owner)
        // 直弹出生当拍已经走了一步，退回一步才是炮口。升弹在装置中心展开。
        if (b.kind === 'bullet' && b.age === 1 && from && role) out.get(role)!.muzzles.add(`${Math.round(b.x - b.vx - from[0])},${Math.round(b.y - b.vy - from[1])}`)
        if (b.kind === 'flak' && b.age <= 0 && from && role) out.get(role)!.muzzles.add(`${Math.round(b.x - from[0])},${Math.round(b.y - from[1])}`)
      }
    } })
  }
  return out
}
function mountTable() { for (const [k, v] of mounts()) console.log(`${k.padEnd(18)} 血 ${v.hp} 判定半径 ${v.radius} 炮口 ${[...v.muzzles].join(' ') || '无'}${v.y.size ? ` 相对舰心 y+${[...v.y].join('/')}` : ''}`) }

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
/** 序列化后重放、五处跳转、克隆分支，返回不一致的条目。 */
export function verify(r: Run, seed = 1): string[] {
  const bad: string[] = [], file = JSON.parse(JSON.stringify(r.replay)) as Replay, check = runReplay(file), last = r.sim.hash()
  if (!check.ok || !check.finalOk || check.warnings.length || check.mismatches.length) bad.push(`重放 ${check.errors.concat(check.warnings).join()}`)
  if (file.hashes.length !== Math.floor(file.ticks / 60)) bad.push(`哈希数 ${file.hashes.length}`)
  if (file.final.hash !== last) bad.push('终局哈希')
  const inputs = decodeInputs(file.inputs), n = inputs.length
  for (const k of [1, Math.floor(n * 0.37), Math.floor(n * 0.71), Math.min(n - 1, 9430), n - 1]) {
    const next = jumpTo(file, k)
    for (let i = k; i < n; i++) next.recorder.step(next.sim, inputs[i])
    if (JSON.stringify(next.recorder.finish(next.sim).final) !== JSON.stringify(file.final)) bad.push(`跳转 ${k}`)
  }
  const sim = createLevelSim(file.init, getLevel(r.id)), half = Math.min(n >> 1, 9430)
  for (let i = 0; i < half; i++) sim.step(inputs[i])
  const fork = sim.clone(), wild = sim.clone(), act = fuzz(seed + 1000)
  while (wild.snapshot.status === 'playing') wild.step(act(wild.snapshot.tick, wild.snapshot))
  for (let i = half; i < n; i++) { sim.step(inputs[i]); fork.step(inputs[i]) }
  if (sim.hash() !== last || fork.hash() !== last) bad.push('克隆')
  return bad
}
function replays(only?: StageId) {
  for (const id of only ? [only] : IDS) {
    const routes: Array<[string, () => Run]> = [
      ['锁定前瞻路线（默认参数）', () => cleanRun(id)], ['纯主炮前瞻路线', () => cleanRun(id, true)],
      ['原地不动（默认参数）', () => run(id, still)], [id === 'ice' ? '旗舰最早锁毁' : '零延迟代理', () => (id === 'ice' ? rush() : fly(id, 'snap', 1, HANDS[0][1]))],
      ...Array.from({ length: 6 }, (_, i): [string, () => Run] => [`随机输入 ${i + 1}`, () => run(id, fuzz(i + 1), { tuning: LONG })]),
      ...Array.from({ length: 4 }, (_, i): [string, () => Run] => [`手笨代理 ${i + 1}（默认机体）`, () => { const p = makePilot({ style: 'snap', seed: i + 1, speed: 3.5 }); return run(id, handicap((_t, s) => p.act(s), HANDS.at(-1)![1], i + 1)) }]),
    ]
    for (const [name, make] of routes) { const r = make(), bad = verify(r); console.log(`${id} ${name}：${r.sim.world.status} t${r.sim.world.tick}，每秒哈希 ${r.replay.hashes.length}，不一致 ${bad.length} ${bad.join('；')}`) }
  }
}

const COMMANDS: Record<string, (id?: StageId, style?: string) => void> = { budget, clean: cleans, hands, groups, chords, cores, breaker: flagships, camp: camps, upgrade: upgrades, mounts: mountTable, replay: replays }
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [name, id, style] = process.argv.slice(2)
  if (name === 'file') { for (const f of process.argv.slice(3)) human(f); process.exit(0) }
  if (!COMMANDS[name] || (id && !IDS.includes(id as StageId))) { console.error(`用法：npx tsx tools/sim/h2-review.ts <${Object.keys(COMMANDS).join('|')}> [ice|corona]`); process.exit(2) }
  const before = fingerprint()
  console.log(`源码指纹 ${before}`)
  COMMANDS[name](id as StageId | undefined, style)
  if (fingerprint() !== before) console.log('⚠ 运行期间源码有改动，这次结果作废')
}
