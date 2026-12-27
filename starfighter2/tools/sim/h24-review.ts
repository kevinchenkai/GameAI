// H2.4 独立复核（Claude Opus 5.6，docs/design/review-h2-4-opus.md 的数据来源）。只读，结果只打印到终端。
//   npx tsx tools/sim/h24-review.ts branch <冰关回放> <日冕回放>  第三轮报告的五组输入推演，独立复算
//   npx tsx tools/sim/h24-review.ts edge <回放…>        右缘提示：实际画出的拍、交接、旧版与其他折刃是否误亮
//   npx tsx tools/sim/h24-review.ts react 3810          右缘提示后的反应余量（另有 8730）
//   npx tsx tools/sim/h24-review.ts gap <冰关回放…>     缺锁箭头：显示区间、收起、与闸翼预告和倍率数字的重叠
//   npx tsx tools/sim/h24-review.ts rescue <冰关回放>   t7871 起按箭头回扫左锚，最晚什么时候动身还来得及
//   npx tsx tools/sim/h24-review.ts novice gun 8        代理：缺锁箭头出现多久、旗舰拆毁时刻、尾声能否放完
//   npx tsx tools/sim/h24-review.ts tail <回放…>        实玩早拆后的空档，与 324 拍尾声演出对照
//   npx tsx tools/sim/h24-page.ts                       尾声触发：真实页面里的跳转、接管、重开、切关
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { IDLE_INPUT, type InputIntent, type Replay, type SimEvent, type SimSnapshot, type StageId, type Tuning } from '../../src/contract'
import { enteringRight } from '../../src/h1/feedback'
import { signals } from '../../src/h1/signals'
import { sampleStage } from '../../src/h1/stage-sample'
import { createRecorder, createSim, runReplay } from '../../src/sim'
import { fingerprint, flagship, go, HANDS, lift, median, run, source, STOP } from './h2-review'
import { ambush, bare, FOLLOW, flyAs, HIGH, initOf, SEEDS48, spans, voids, type Rev } from './h23-review'

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as Replay
const tail3 = (p: string) => p.split('/').slice(-3).join('/')
/** 本轮改动的表现层源码指纹。模拟指纹不包含这些文件。 */
export function viewprint() {
  const h = createHash('sha256')
  for (const f of ['h1/feedback', 'h1/signals', 'h1/main', 'h1/scenery', 'h1/world', 'h1/trials', 'render/overlay', 'engine/session']) h.update(readFileSync(new URL(`../../src/${f}.ts`, import.meta.url)))
  return h.digest('hex').slice(0, 12)
}

// ---------- 录制画布：运行真实的 signals().paint，只记下描边 ----------

export interface Line { color: string; pts: Array<[number, number]> }
export function recorder() {
  const out: Line[] = []
  let pts: Line['pts'] = []
  const c = new Proxy({} as Record<string, unknown>, {
    get(o, k: string) {
      if (k === 'beginPath') return () => { pts = [] }
      if (k === 'moveTo' || k === 'lineTo') return (x: number, y: number) => pts.push([x, y])
      if (k === 'stroke') return () => out.push({ color: String(o.strokeStyle), pts: pts.slice() })
      return k in o ? o[k] : () => undefined
    },
    set(o, k: string, v) { o[k] = v; return true },
  })
  return { ctx: c as unknown as CanvasRenderingContext2D, take: () => out.splice(0) }
}
const box = (l: Array<[number, number]>) => [Math.min(...l.map(p => p[0])), Math.min(...l.map(p => p[1])), Math.max(...l.map(p => p[0])), Math.max(...l.map(p => p[1]))]
const meet = (a: number[], b: number[], pad = 2) => a[0] < b[2] + pad && b[0] < a[2] + pad && a[1] < b[3] + pad && b[1] < a[3] + pad
/** 右缘提前箭头：三点折线，尖端 y=351。 */
export const isEdge = (l: Line) => l.pts.length === 3 && l.pts[0][1] === 344 && l.pts[1][1] === 351 && l.pts[2][1] === 358
/** 缺锁箭头用的专色，其他描边都不用它。 */
export const isGap = (l: Line) => l.color === '#90eddd'
/** 折刃横切预告的双折线：高度等于机体，朝向与来向一致。 */
const isWind = (l: Line, x: number, y: number) => l.pts.length === 3 && Math.abs(l.pts[1][1] - y) < 0.01 && Math.abs(l.pts[0][1] - (y - 6)) < 0.01 && Math.abs(l.pts[1][0] - x) < 70

/** 重放一份输入，每拍运行真实绘制，回调拿到本拍快照、事件和画出的线。 */
export function painted(init: Replay['init'], inputs: InputIntent[], see: (s: SimSnapshot, lines: Line[], events: SimEvent[], tuning: Readonly<Tuning>) => void) {
  const sim = createSim(init), cues = signals(), rec = recorder(), events: SimEvent[] = []
  for (const input of inputs) {
    if (sim.snapshot.status !== 'playing') break
    events.length = 0
    sim.step(input); sim.drainEvents(events)
    cues.advance(events); cues.paint(rec.ctx, sim.snapshot, 1, sim.tuning)
    see(sim.snapshot, rec.take(), events, sim.tuning)
  }
  return sim
}

// ---------- 1 五组推演 ----------

type Patch = [from: number, to: number, patch: Partial<InputIntent>]
/** 不借用报告里的脚本：自己推进、自己数双装置四锁，并把改过的输入重新录成文件校验。 */
export function branch(file: Replay, patches: Patch[]) {
  const { inputs, ok, sim: played } = runReplay(file)
  if (!ok) throw Error('原件不一致')
  const init = played.init, sim = createSim(init), rec = createRecorder(init), events: SimEvent[] = []
  for (let t = 1; t <= inputs.length && sim.snapshot.status === 'playing'; t++) {
    const p = patches.find(([a, b]) => t >= a && t <= b)
    rec.step(sim, p ? { ...inputs[t - 1], ...p[2] } : inputs[t - 1])
    sim.drainEvents(events)
  }
  const s = sim.snapshot, kinds = new Map<number, number>()
  let twin = 0
  for (const e of events) if (e.t === 'volley') { if (e.locks === 4 && e.hits.length === 2 && e.hits.every(h => h.kind === 'turret' && h.locks === 2)) twin++; kinds.set(e.tick, e.locks) }
  const again = runReplay(JSON.parse(JSON.stringify(rec.finish(sim))) as Replay)
  return { status: s.status, tick: s.tick, score: s.score, cancels: s.cancels, twin, hits: events.filter(e => e.t === 'playerHit').map(e => e.tick), volleys: [...kinds], locks: events.filter(e => e.t === 'lockGained').map(e => [e.tick, e.total] as const), causes: events.flatMap(e => (e.t === 'volley' ? [[e.tick, e.cause] as const] : [])), kill: events.find(e => e.t === 'kill' && e.kind === 'gunship')?.tick, ok: again.ok && again.finalOk }
}
export const BRANCHES: Array<[string, StageId, Patch[], number]> = [
  ['原局', 'ice', [], 7896], ['取消 t7896 抬指', 'ice', [[7896, 7896, { fire: null }]], 7896],
  ['t7852–7860 不下拖', 'ice', [[7852, 7860, { dragDy: 0 }]], 7896], ['t7872–7880 向左回扫', 'ice', [[7872, 7880, { dragDx: -80 }]], 7896],
  ['t7918–7919 不右移', 'ice', [[7918, 7919, { dragDx: 0 }]], 7896], ['原局', 'corona', [], 4182], ['取消 t4182 抬指', 'corona', [[4182, 4182, { fire: null }]], 4182],
]
function branches(paths: string[]) {
  for (const [name, id, patches, at] of BRANCHES) {
    const file = read(paths.find(p => p.includes(id))!), r = branch(file, patches), near = (t: number) => t >= at - 80 && t <= at + 130
    console.log(`${id} ${name}：${r.status} ${r.score} 分，受击 ${r.hits.map(t => 't' + t).join(' ') || 0}，清弹 ${r.cancels}，双装置四锁 ${r.twin}，旗舰 t${r.kill}；附近锁定 ${r.locks.filter(l => near(l[0])).map(([t, n]) => `t${t}→${n}`).join(' ')}，齐射 ${r.causes.filter(c => near(c[0])).map(([t, c]) => `t${t} ${c} ${new Map(r.volleys).get(t)}锁`).join(' ')}；重录校验${r.ok ? '一致' : '不一致'}`)
  }
}

// ---------- 2 右缘提前提示 ----------

export function edgeTicks(init: Replay['init'], inputs: InputIntent[]) {
  const early: number[] = [], bad: string[] = [], hand: string[] = []
  painted(init, inputs, (s, lines) => {
    const drawn = lines.some(isEdge)
    if (drawn) early.push(s.tick)
    for (const e of s.entities) {
      const u = e.h1
      if (u?.role !== 'crook') continue
      const age = s.tick - u.born, follow = FOLLOW.includes(u.born)
      if (follow && s.levelId === 'ice' && (age === 59 || age === 60)) hand.push(`t${s.tick} 右缘${drawn ? '亮' : '灭'} 横切预告${lines.some(l => isWind(l, e.x, e.y)) ? '亮' : '灭'} 机体(${Math.round(e.x)},${Math.round(e.y)})`)
      if (HIGH.includes(u.born) && enteringRight(u, s.tick)) bad.push(`t${s.tick} 高位 ${u.born}`)
    }
    if (drawn && !s.entities.some(e => e.h1?.role === 'crook' && FOLLOW.includes(e.h1.born))) bad.push(`t${s.tick} 没有对应折刃`)
  })
  return { early, bad, hand }
}
const still = Array.from({ length: 10800 }, () => IDLE_INPUT)
function edge(paths: string[]) {
  const show = (name: string, init: Replay['init'], inputs: InputIntent[]) => { const r = edgeTicks(init, inputs); console.log(`${name}：右缘提示 ${spans(r.early)}（${r.early.length} 拍），误亮 ${r.bad.length}${r.bad.slice(0, 3).join('；')}${r.hand.length ? `\n    交接 ${r.hand.join('；')}` : ''}`) }
  const safe = { shotDamage: 0, lockTicks: 1e9 }
  for (const rev of ['h2.1', 'h2.2', 'now'] as Rev[]) show(`冰关全程不击毁 ${rev}`, initOf('ice', rev, safe, true), still)
  show('日冕全程不击毁 now', initOf('corona', 'now', safe, true), still)
  for (const id of ['h1-gates', 'h1-anchors', 'h1-breaker'] as const) show(`H1 ${id}`, { levelId: id, seed: 1, mode: { volley: 'lift', invincible: true } } as Replay['init'], still)
  for (const p of paths) { const c = runReplay(read(p)); show(tail3(p), c.sim.init, c.inputs) }
}
/** 右侧中段站位：提示亮起后 delay 拍才动，能否躲开这架折刃（含它随后的横切）。 */
export const ESCAPES: Array<[string, (x: number, y: number) => [number, number]]> = [['向左 120', (x, y) => [x - 120, y]], ['向上到 320', x => [x, 320]], ['向下到 500', x => [x, 500]]]
export function escape(born: number, x: number, y: number, way: (x: number, y: number) => [number, number], speed: number, delay: number, until = 200) {
  const sim = base(born).clone(), [gx, gy] = way(x, y)
  while (sim.snapshot.tick < born + until) {
    const late = sim.snapshot.tick + 1 >= born + 16 + delay
    sim.step(go(sim.snapshot, late ? gx : x, late ? gy : y, late ? speed : 5))
    const p = sim.world.player
    if (sim.world.entities.some(e => !e.dead && e.h1?.born === born && e.h1.role === 'crook' && e.harmful && e.trans >= 1 && Math.hypot(e.x - p.x, e.y - p.y) < e.radius + p.coreR)) return sim.snapshot.tick - born
  }
  return 0
}
const bases = new Map<number, ReturnType<typeof bare>>()
const base = (born: number) => { let b = bases.get(born); if (!b) bases.set(born, b = bare(born, 'now')); return b }
export function lastStart(born: number, x: number, y: number, way: (x: number, y: number) => [number, number], speed: number, until = 200) {
  let last = -1
  for (let d = 0; d <= 60; d++) { if (escape(born, x, y, way, speed, d, until)) break; last = d }
  return last
}
function react(born: number) {
  const { hits } = ambush(born, 'now'), dt = hits.map(h => h.dt)
  console.log(`t${born}：会在预告前被碰到的站位 ${hits.length}，最早 +${Math.min(...dt)}，即提示亮起后 ${Math.min(...dt) - 16} 拍`)
  for (const speed of [5, 3.5]) for (const [name, way] of ESCAPES) {
    const l = hits.map(h => lastStart(born, h.x, h.y, way, speed, 114)), swept = hits.filter(h => (escape(born, h.x, h.y, way, speed, 0)) >= 114).length, s = [...l].sort((a, b) => a - b)
    console.log(`    速度 ${speed} ${name}：提示后最晚动身 最差 ${s[0]}，中位 ${median(l)}；余量不足 15 拍的站位 ${l.filter(v => v < 15).length}/${l.length}；停在新位置会被 +114 起的横切扫到 ${swept}`)
  }
  for (const speed of [5, 3.5]) { const l = hits.map(h => Math.max(...ESCAPES.map(([, w]) => lastStart(born, h.x, h.y, w, speed)))); console.log(`    速度 ${speed} 选对方向：最差 ${Math.min(...l)}，中位 ${median(l)}`) }
}

// ---------- 3 缺锁箭头 ----------

export interface Show { from: number; to: number; id: number; x: number; end: string }
/** 逐拍核对画出的箭头：三锁、左右锚归属、收起原因，以及和闸翼预告、倍率数字、实弹的重叠。 */
export function gaps(init: Replay['init'], inputs: InputIntent[]) {
  const shows: Show[] = [], wrong: string[] = [], over = { gate: 0, label: 0, bullet: 0, off: 0, all: 0 }, mult: Array<[number, number, boolean]> = []
  let open: Show | undefined
  painted(init, inputs, (s, lines, events, tuning) => {
    const l = lines.filter(isGap), p = s.player, three = s.entities.filter(e => e.locks > 0)
    if (s.levelId === 'ice' && p.lockTotal === 3) { const m = mult.at(-1); if (m && m[1] === s.tick - 1) m[1] = s.tick; else mult.push([s.tick, s.tick, l.length > 0]) }
    // H2.6 第六轮：按每拍的纵坐标独立检查，已经入圈时不假定累计了多少拍。
    const candidate = s.levelId === 'ice' && s.status === 'playing' && p.lockTotal === 3 && p.lockCap === 4
      ? s.entities.find(o => o.h1?.role === 'mooring' && o.targetable && o.locks === 1 && o.hp === 2)
      : undefined
    let possible = !!candidate
    if (candidate) {
      const r = p.reticle
      const inside = (candidate.x-r.x)**2 + (candidate.y-r.y)**2 <= r.r**2
      const needed = inside ? 1 : tuning.lockTicks
      if (p.autoFireIn > 0 && p.autoFireIn < needed) possible = false
      const limit = tuning.boundsBottom - tuning.reticleOffset + r.r
      for (let i = 0; possible && i < needed; i++)
        if (candidate.y + i * (candidate.y - candidate.py) > limit) possible = false
    }
    if (l.length && !possible) wrong.push(`t${s.tick} 不可补仍亮`)
    if (l.length > 1) wrong.push(`t${s.tick} 画了 ${l.length} 个`)
    const e = l.length ? s.entities.find(e => e.h1?.role === 'mooring' && Math.abs(e.x + 9 - l[0].pts[1][0]) < 0.01 && Math.abs(e.y - 36 - l[0].pts[1][1]) < 0.01) : undefined
    if (l.length) {
      // 独立口径：总锁数恰为 3，被指的锚再加一锁就满，其余两锁在另一座已满的装置上。
      if (!e) wrong.push(`t${s.tick} 找不到所指的锚`)
      else if (p.lockTotal !== 3 || e.hp - e.locks !== 1 || three.some(o => o.id !== e.id && o.locks < o.hp)) wrong.push(`t${s.tick} 总锁 ${p.lockTotal} 所指 ${e.locks}/${e.hp}`)
      const b = box(l[0].pts), lx = p.x > 480 - p.reticle.r - 44 ? p.x - p.reticle.r - 36 : p.x + p.reticle.r + 10, ly = Math.max(14, Math.min(706, p.reticle.y + 32))
      over.all++
      if (b[1] < 0) over.off++
      if (meet(b, [lx - 3, ly - 11, lx + 25, ly + 11])) over.label++
      if (s.entities.some(o => o.h1?.role === 'shutter' && !o.h1.stopped && s.tick >= o.h1.warnAt && s.tick < o.h1.fireAt && meet(b, [o.x - 49, 149, o.x + 49, 207]))) over.gate++
      if (s.entities.some(o => o.kind === 'bullet' && meet(b, [o.x - 5, o.y - 5, o.x + 5, o.y + 5]))) over.bullet++
    } else if (possible) wrong.push(`t${s.tick} 该亮未亮`)
    if (open && open.id !== e?.id) { const v = events.find(x => x.t === 'volley'), g = events.find(x => x.t === 'lockGained'); open.end = v?.t === 'volley' ? `${v.cause} ${v.locks}锁` : g ? '补上第四锁' : candidate && !possible ? '无补锁窗口' : '丢锁或飞过'; shows.push(open); open = undefined }
    if (e) { if (open) open.to = s.tick; else open = { from: s.tick, to: s.tick, id: e.id, x: e.x, end: '局终' } }
  })
  if (open) shows.push(open)
  return { shows, wrong, over, mult }
}
function gapList(paths: string[]) {
  const jobs: Array<[string, Replay['init'], InputIntent[]]> = paths.map(p => { const c = runReplay(read(p)); return [tail3(p), c.sim.init, c.inputs] })
  const s = runReplay(sampleStage('ice').replay)
  jobs.push(['内置扫锁样例', s.sim.init, s.inputs])
  for (const [name, init, inputs] of jobs) {
    const g = gaps(init, inputs)
    console.log(`${name}：显示 ${g.shows.length} 次，不符 ${g.wrong.length} ${g.wrong.slice(0, 3).join('；')}；重叠（共 ${g.over.all} 拍）闸翼预告 ${g.over.gate}，倍率数字 ${g.over.label}，实弹 ${g.over.bullet}，画面外 ${g.over.off}\n    ${g.shows.map(v => `t${v.from}–${v.to} x=${Math.round(v.x)} ${v.end}`).join('；')}\n    ×3 下移 ${g.mult.length} 段，拍数 ${g.mult.map(m => m[1] - m[0] + 1).join('/')}，其中没有缺锁箭头的 ${g.mult.filter(m => !m[2]).length} 段`)
  }
}
/** 看到箭头后 T 拍起把准星拖向左锚，拿到第四锁再抬指。 */
export function rescue(file: Replay, start: number, speed: number) {
  const { inputs, sim: played } = runReplay(file), sim = createSim(played.init), events: SimEvent[] = []
  let full = 0
  for (let t = 1; t <= 10800 && sim.snapshot.status === 'playing'; t++) {
    const s = sim.snapshot
    let input = inputs[t - 1]
    // 实玩 t7896 抬指。晚于它才动身的，中间改为按住不动。
    if (t >= 7896 && t < start) input = { ...IDLE_INPUT, pointerDown: true }
    if (t >= start && !full) { const a = s.entities.find(e => e.h1?.role === 'mooring' && e.x < 200 && e.targetable && e.locks === 1); input = a ? { ...go(s, a.x, a.y + 120, speed), pointerDown: true, fire: null } : { ...IDLE_INPUT, fire: 'lift' } }
    if (full && t === full + 1) input = { ...IDLE_INPUT, fire: 'lift' }
    if (full && t > full + 1) input = { ...IDLE_INPUT, pointerDown: true }
    sim.step(input); events.length = 0; sim.drainEvents(events)
    if (t > 7871 && !full && events.some(e => e.t === 'lockGained' && e.total === 4)) full = t
    if (t >= 8060) return { full, hit: sim.snapshot.player.hull < 3 }
  }
  return { full, hit: true }
}
function rescues(path: string) {
  const file = read(path), c = runReplay(file)
  let off = 0
  painted(c.sim.init, c.inputs, s => { if (s.tick > 7871 && !off && !s.entities.some(e => e.h1?.role === 'mooring' && e.x < 200 && e.targetable)) off = s.tick })
  console.log(`左锚从 t${off} 起不能再锁（实玩输入）`)
  for (const speed of [3.5, 5, 8]) {
    const l = Array.from({ length: 160 }, (_, i) => [7872 + i, rescue(file, 7872 + i, speed)] as const), ok = l.filter(v => v[1].full)
    console.log(`速度 ${speed}：动身拍 ${spans(ok.map(v => v[0]))} 能补上第四锁，用时 ${Math.min(...ok.map(v => v[1].full - v[0]))}–${Math.max(...ok.map(v => v[1].full - v[0]))} 拍；补锁后原地不动，到 t8060 无伤的动身拍 ${spans(ok.filter(v => !v[1].hit).map(v => v[0]))}`)
  }
}

// ---------- 4 新手与尾声 ----------

/** 录一局。act 可以看上一拍的事件，用来在拆掉一侧后停手。 */
export function tape(init: Replay['init'], act: (t: number, seen: SimEvent[], s: SimSnapshot) => InputIntent) {
  const sim = createSim(init), rec = createRecorder(init), seen: SimEvent[] = []
  while (sim.snapshot.status === 'playing') { const i = act(sim.snapshot.tick + 1, seen, sim.snapshot); rec.step(sim, i); sim.drainEvents(seen) }
  const kill = seen.find(e => e.t === 'kill' && e.kind === 'gunship'), cores = seen.filter(e => e.t === 'coreBreak').map(e => e.tick)
  return { file: JSON.parse(JSON.stringify(rec.finish(sim))) as Replay, kill: kill?.tick, by: kill?.t === 'kill' ? kill.by : undefined, cores, status: sim.snapshot.status, end: sim.snapshot.tick }
}
export function tapes(id: StageId) {
  const lock = runReplay(sampleStage(id).replay), idle = runReplay(sampleStage(id, true).replay), gun = runReplay(flyAs(id, 'gun', 1, HANDS[0][1], 'now').replay)
  const same = (r: typeof lock) => tape(r.sim.init, t => r.inputs[t - 1] ?? IDLE_INPUT)
  const list: Array<[string, ReturnType<typeof tape>]> = [
    ['锁定击毁', same(lock)], ['主炮击毁', same(gun)], ['内置主炮样例，未拆停火', same(idle)], ['战机先损毁', tape(lock.sim.init, () => IDLE_INPUT)],
  ]
  // 冕蚀：前段用样例，t9280 起停到一侧核心下方，拆掉它就飞到角落，另一侧留到停火。
  if (id === 'corona') for (const side of [-1, 1]) list.push([side < 0 ? '只拆左侧' : '只拆右侧', tape({ ...lock.sim.init, tuning: { hullMax: 99 } } as Replay['init'], (t, seen, s) => {
    if (seen.some(e => e.t === 'coreBreak')) return go(s, 22, 680)
    if (t < 9280) return lock.inputs[t - 1]
    const i = go(s, 240 + side * 60, 310)
    return t === 9396 ? lift(i) : { ...i, pointerDown: true }
  })])
  return list
}

export const RELEASE = 324
function novice(style: 'snap' | 'gun', hand: number) {
  for (const id of ['ice', 'corona'] as const) {
    const rs = SEEDS48.map(seed => flyAs(id, style, seed, HANDS[hand][1], 'now')), alive = rs.filter(r => r.hits.length < 3), k = alive.map(r => flagship(r)?.kill).filter((v): v is number => !!v).sort((a, b) => a - b)
    const hit = new Map<string, number>()
    for (const r of rs) for (const h of r.hits) hit.set(source(h), (hit.get(source(h)) ?? 0) + 1)
    console.log(`${id} ${style === 'gun' ? '纯主炮' : '锁定'} ${HANDS[hand][0]}：生还 ${alive.length}/48，受击 ${[...hit].sort((a, b) => b[1] - a[1]).map(v => v.join(' ')).join('，') || 0}；生还局拆旗舰 ${k.length}/${alive.length}${k.length ? `，t${k[0]}–${k.at(-1)}，中位 t${median(k)}，尾声来不及放完（晚于 t${10800 - RELEASE}）${k.filter(v => v > 10800 - RELEASE).length}` : ''}`)
    if (id === 'ice' && style !== 'gun') {
      const g = rs.slice(0, 16).map(r => { const c = runReplay(r.replay); return gaps(c.sim.init, c.inputs) }), d = g.flatMap(v => v.shows.map(s => s.to - s.from + 1))
      const ends = new Map<string, number>(); for (const v of g) for (const s of v.shows) ends.set(s.end, (ends.get(s.end) ?? 0) + 1)
      console.log(`    缺锁箭头 16 局 ${d.length} 次，不符 ${g.reduce((a, v) => a + v.wrong.length, 0)}，显示拍数 中位 ${median(d)}，最短 ${Math.min(...d)}，不足 15 拍 ${d.filter(v => v < 15).length}；收起原因 ${[...ends].map(v => v.join(' ')).join('，')}；与闸翼预告重叠 ${g.reduce((a, v) => a + v.over.gate, 0)}/${g.reduce((a, v) => a + v.over.all, 0)} 拍`)
    }
  }
}
function tails(paths: string[]) {
  for (const p of paths) {
    const c = runReplay(read(p)), id = c.sim.init.levelId as StageId, r = run(id, t => c.inputs[t - 1], { replayInit: c.sim.init }), k = flagship(r)!.kill!, all = voids(r, k + 1), inside = voids(r, k + 1, k + 1 + RELEASE), later = voids(r, k + 1 + RELEASE)
    const f = (v: typeof all) => `${v.total}/${v.span}（${Math.round(100 * v.total / v.span)}%），最长 ${v.max}${v.max ? ` t${v.at.join('–')}` : ''}`
    console.log(`${tail3(p)}：旗舰 t${k}；到 t${STOP - 1} 空档 ${f(all)}\n    演出 ${RELEASE} 拍内 ${f(inside)}；演出之后 ${f(later)}`)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [name, ...rest] = process.argv.slice(2), table: Record<string, () => void> = {
    branch: () => branches(rest), edge: () => edge(rest), react: () => react(Number(rest[0])), gap: () => gapList(rest), rescue: () => rescues(rest[0]), novice: () => novice(rest[0] as 'gun', Number(rest[1])), tail: () => tails(rest),
  }
  if (!table[name]) { console.error(`用法：npx tsx tools/sim/h24-review.ts <${Object.keys(table).join('|')}>`); process.exit(2) }
  const mark = `${fingerprint()} 表现层 ${viewprint()}`
  console.log(`模拟指纹 ${mark}`)
  table[name]()
  if (`${fingerprint()} 表现层 ${viewprint()}` !== mark) console.log('⚠ 运行期间源码有改动，这次结果作废')
}
