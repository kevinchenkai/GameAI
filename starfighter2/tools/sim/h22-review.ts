// H2.2 独立复核（Claude Opus 5.6，docs/design/review-h2-2-opus.md 的数据来源）。只读，结果只打印到终端。
// 冰锚归属、双核、合弦、无伤路线、回放等沿用 h2-review.ts，这里只补 H2.2 新增的问题。
//   npx tsx tools/sim/h22-review.ts idle 0/8      冰关松手站桩，逐像素 × 18 个高度，分 8 份并行
//   npx tsx tools/sim/h22-review.ts band 0/5      顶边下方 y=166–190 逐像素细扫
//   npx tsx tools/sim/h22-review.ts retreat       高位折刃：从顶边撤离的时机、深度与后续入场
//   npx tsx tools/sim/h22-review.ts corner        只躲四次高位折刃、其余时间待在顶边，能不能过关
//   npx tsx tools/sim/h22-review.ts armour        六架首发保护：开甲当拍、断补弹；其余 37 架能否抢杀
//   npx tsx tools/sim/h22-review.ts rates snap    教学机与普通机出手率
//   npx tsx tools/sim/h22-review.ts novice ice gun  延迟手抖代理，h2.1 与 h2.2 同种子对照；snap 锁定、gun 纯主炮
//   npx tsx tools/sim/h22-review.ts early         早拆后的最长与累计空档，含首轮折刃
//   npx tsx tools/sim/h22-review.ts alive ice     旗舰活到撤离时的受击压力
//   npx tsx tools/sim/h22-review.ts files <回放…> 原件：旧版复现与新版推演分开报告
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { DRAG_UNIT, IDLE_INPUT, type EntityId, type H1Role, type InputIntent, type Replay, type StageId, type Tuning } from '../../src/contract'
import { jumpTo, runReplay, STAGES } from '../../src/sim'
import { createLevelSim, getLevel, type SimImpl } from '../../src/sim/sim'
import { duals, END, fingerprint, flagship, go, handicap, HANDS, len, longest, LONG, median, NOLOCK, of, reach, run, rush, source, STOP, tally, type Act, type Hand, type Run } from './h2-review'
import { makePilot, type PilotOptions } from './m1-review'

export type Rev = 'h2.1' | 'h2.2' | 'h2.3'
/** 指定版本的开局参数。h2.3 是默认，不写版本字段。 */
export const initOf = (id: StageId, rev: Rev = 'h2.3', tuning?: Partial<Tuning>, invincible = false): Replay['init'] => ({
  levelId: id, seed: 1, ...(rev !== 'h2.3' ? { h2Revision: rev } : {}), ...(tuning ? { tuning } : {}), ...(invincible ? { mode: { volley: 'lift' as const, invincible: true } } : {}),
})
const SENS = createLevelSim(initOf('ice'), getLevel('ice')).tuning.dragSensitivity
const sum = (l: number[]) => l.reduce((a, b) => a + b, 0)
const mean = (l: number[]) => (sum(l) / Math.max(1, l.length)).toFixed(1)
const spans = (xs: number[], step = 1) => {
  const out: Array<[number, number]> = []
  for (const x of xs) { const l = out.at(-1); if (l && x === l[1] + step) l[1] = x; else out.push([x, x]) }
  return out.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(' ') || '无'
}

// ---------- 1 冰关站位 ----------

export const HIGH = [3680, 5540, 7360, 8610]
export const HEIGHTS = [140, 145, 165, 168, 170, 172, 175, 180, 200, 220, 260, 330, 390, 456, 510, 540, 600, 640]
/** 从默认出生点用键盘速度飞到 (x, y) 后松手，与真实操作一致。满锁和超时仍会自动齐射。 */
export const park = (x: number, y: number, rev: Rev = 'h2.3') => {
  let there = false
  return run('ice', (_t, s) => {
    if (there) return IDLE_INPUT
    if (Math.abs(s.player.x - x) < 0.6 && Math.abs(s.player.y - y) < 0.6) { there = true; return IDLE_INPUT }
    return go(s, x, y)
  }, { replayInit: initOf('ice', rev) })
}
function idles(part = '0/1') {
  const [k, n] = part.split('/').map(Number), alive: string[] = [], late: Array<[number, string]> = []
  let count = 0
  HEIGHTS.forEach((y, i) => {
    for (let x = 22; x <= 458; x++) {
      if ((x + i * 3) % n !== k) continue
      count++
      const r = park(x, y)
      if (r.sim.world.status === 'won') alive.push(`(${x},${y}) 受击 ${r.hits.length}`)
      else late.push([r.sim.world.tick, `(${x},${y})`])
    }
  })
  late.sort((a, b) => b[0] - a[0])
  console.log(`冰关松手站桩 ${count} 个位置：活到终点 ${alive.length} ${alive.slice(0, 12).join(' ')}；最晚损毁 ${late.slice(0, 3).map(([t, p]) => `t${t} ${p}`).join(' ')}`)
}

/** 从默认出生点一拍拖到 (x, y)。字段写全，拼错时类型检查会报。 */
export const toss = (x: number, y: number): InputIntent => ({ ...IDLE_INPUT, dragDx: Math.round((x - 240) * DRAG_UNIT / SENS), dragDy: Math.round((y - 600) * DRAG_UNIT / SENS) })
/** y=166–190 逐像素细扫，换两种到达方式：键盘飞过去，和首拍一次拖过去。 */
function band(part = '0/1') {
  const [k, n] = part.split('/').map(Number)
  for (let y = 166; y <= 190; y++) if (y % n === k) {
    const fly: number[] = [], drag: number[] = [], why: string[] = [], score: number[] = []
    for (let x = 22; x <= 458; x++) {
      const r = park(x, y)
      if (r.sim.world.status === 'won') { fly.push(x); score.push(r.sim.world.score); why.push(...r.hits.map(h => `t${h.at} ${source(h)}`)) }
      const d = run('ice', t => (t === 1 ? toss(x, y) : IDLE_INPUT), { replayInit: initOf('ice') })
      if (d.sim.world.status === 'won') drag.push(x)
    }
    console.log(`y=${y}：键盘到位通关 ${fly.length}/437（${spans(fly)}），拖动到位通关 ${drag.length}/437；得分 ${score.length ? `${Math.min(...score)}–${Math.max(...score)}` : '—'}；受击 ${tally(why)}`)
  }
}

/** 无敌、零伤害地把局面推到 from 拍，玩家停在 (x, y)。返回可克隆的局面。 */
function hover(x: number, y: number, from: number, id: StageId = 'ice') {
  const sim = createLevelSim(initOf(id, 'h2.3', { shotDamage: 0, ...NOLOCK }, true), getLevel(id))
  while (sim.snapshot.tick < from - 1) sim.step(go(sim.snapshot, x, y, 1e3))
  return sim
}
/** 机体每拍是否碰到危险物。无敌局不会记受击，这里自己量。 */
export const touching = (s: SimImpl) => s.world.entities.find(e => !e.dead && e.harmful && e.band === 'plane' && e.trans >= 1 && Math.hypot(e.x - s.world.player.x, e.y - s.world.player.y) < e.radius + s.world.player.coreR)
const cache = new Map<number, SimImpl>()
/** 从 (x, 140) 出发，预告亮起后 delay 拍开始下移到 depth，停在那里直到折刃离场后 after 拍。返回第一次相撞。 */
export function escape(born: number, x: number, delay: number, depth: number, speed = 5, after = 240) {
  const warn = born + 60, base = cache.get(born) ?? hover(240, 140, warn - 20), sim = base.clone()
  cache.set(born, base)
  sim.step(go(sim.snapshot, x, 140, 1e3))
  while (sim.snapshot.tick < warn + 54 + 140 + after) {
    const t = sim.snapshot.tick + 1
    sim.step(go(sim.snapshot, x, t >= warn + delay ? depth : 140, speed))
    const hit = touching(sim)
    if (hit) return { at: t, role: hit.h1?.role ?? (hit.gateGroup ? 'shutter弹' : '弹'), born: hit.h1?.born ?? 0, high: hit.h1?.born === born }
  }
  return null
}
function retreat() {
  const tail = (d: number[]) => (d.length ? `T+${d.at(-1)}` : '无')
  for (const born of HIGH) {
    // 只看折刃本身：下移到 y=190 就算让开，最晚什么时候动身。
    const edge = born === 5540 || born === 7360 ? 458 : 22
    const own = [5, 3.5].map(speed => { const d: number[] = []; for (let k = 0; k < 120; k++) if (!escape(born, edge, k, 190, speed, 0)?.high) d.push(k); else break; return `速度 ${speed} ${tail(d)}` })
    console.log(`t${born} 预告 t${born + 60}，横切 t${born + 114}：最先被扫到的一侧 x=${edge}，最晚动身 ${own.join('，')}`)
    // 热区：下移途中和停留到折刃离场为止，被别的东西撞到的横坐标。
    for (const depth of [185, 190, 210, 260, 320, 420, 600]) {
      const by = new Map<string, number[]>()
      let n = 0, bad = 0
      for (const delay of [8, 15, 24, 40]) for (let x = 22; x <= 458; x += 4) {
        n++
        const h = escape(born, x, delay, depth, 5, 0)
        if (!h || h.high) continue
        bad++
        const key = `${h.role}${h.born || ''}`
        by.set(key, [...(by.get(key) ?? []), x])
      }
      console.log(`    下移到 y=${depth}：${bad}/${n} 撞上别的目标${[...by].map(([k, xs]) => `；${k} x=${Math.min(...xs)}–${Math.max(...xs)} ${xs.length} 次`).join('')}`)
    }
    for (const x of [22, 458]) console.log(`    角落 x=${x}，预告后 8/15/24/40 拍：${[185, 190, 210, 260, 320, 420, 600].map(d => { const h = [8, 15, 24, 40].map(k => escape(born, x, k, d, 5, 0)).find(Boolean); return h ? `${d}✗ t${h.at} ${h.role}${h.born || ''}` : `${d}✓` }).join(' ')}`)
  }
  const swept = HIGH.map(b => { const l: number[] = []; for (let y = 140; y <= 200; y++) { const s = cache.get(b)!.clone(); let hit = false; while (s.snapshot.tick < b + 330) { s.step(go(s.snapshot, 240, y, 1e3)); hit ||= touching(s)?.h1?.born === b } if (hit) l.push(y) } return `t${b} y=${spans(l)}` })
  console.log(`高位折刃实际扫过的高度（x=240）：${swept.join('；')}`)
}
/** 待在 (x, 140)，只在高位折刃预告后下移，过去后再回顶边。其余时间不动。 */
export const dodger = (x: number, delay = 15, depth = 200): Act => (t, s) => {
  const on = HIGH.some(b => t >= b + 60 + delay && t < b + 114 + 145)
  return go(s, x, on ? depth : 140)
}
function corner() {
  for (const delay of [0, 15, 24, 40]) for (const depth of [180, 200, 260]) {
    const won: number[] = [], clean: number[] = []
    for (let x = 22; x <= 458; x += 2) { const r = run('ice', dodger(x, delay, depth), { replayInit: initOf('ice') }); if (r.sim.world.status === 'won') won.push(x); if (!r.hits.length && r.sim.world.status === 'won') clean.push(x) }
    console.log(`顶边只躲四次，预告后 ${delay} 拍下移到 y=${depth}：219 个横坐标里通关 ${won.length}，无伤 ${clean.length}（${spans(clean, 2)}）`)
  }
  for (const [name, hand] of [HANDS[0], HANDS[2], HANDS[7], HANDS.at(-1)!]) for (const y of [140, 160]) {
    const rs = SEEDS48.slice(0, 24).map(seed => { const pilot = makePilot({ style: 'gun', seed, y, speed: hand.speed ?? 5 }); return run('ice', handicap((_t, s) => pilot.act(s), hand, seed), { replayInit: initOf('ice', 'h2.2', { ...LONG, ...NOLOCK }) }) })
    console.log(`一直贴着 y=${y} 躲避的代理 ${name}：生还 ${rs.filter(r => r.hits.length < 3).length}/24 无伤 ${rs.filter(r => !r.hits.length).length}，受击 ${mean(rs.map(r => r.hits.length))}（${tally(rs.flatMap(r => r.hits.map(source)))}），敌方开火 ${mean(rs.map(r => of(r.events, 'enemyFire').length))} 次，得分 ${Math.round(sum(rs.map(r => r.sim.world.score)) / 24)}`)
  }
  const r = run('ice', dodger(22), { replayInit: initOf('ice') }), shots = of(r.events, 'enemyFire').length
  console.log(`例 x=22：${r.sim.world.status} t${r.sim.world.tick}，受击 ${r.hits.map(h => `t${h.at} ${source(h)}`).join(' ') || 0}，得分 ${r.sim.world.score}，击毁 ${r.sim.world.kills}，敌方开火 ${shots} 次`)
}

// ---------- 2 日冕首发保护 ----------

export const LESSON: Record<'scribe' | 'chord', number[]> = { scribe: [330, 3600, 7220], chord: [2160, 3890, 7642] }
export const isLesson = (role: H1Role, born: number) => (role === 'scribe' || role === 'chord') && LESSON[role].includes(born)
const lead = { scribe: 114, chord: 120 } as const
/** 正对第 born 架炮位机开火，y 为停留高度。返回首次受伤、击毁、开火时刻（相对入场）。rank 为武器等级。 */
export function duel(role: 'scribe' | 'chord', born: number, y = 600, rank?: 1 | 2 | 3 | 4) {
  const x = STAGES.corona.h1.entries.find(e => e.role === role && e.at === born)!.x
  const sim = createLevelSim(initOf('corona', 'h2.2', NOLOCK, true), getLevel('corona'))
  let id: EntityId = 0
  const log = { hurt: 0, kill: 0, shots: [] as number[], rank: 0 }, ev: Parameters<SimImpl['drainEvents']>[0] = []
  while (sim.snapshot.tick < born + 160) {
    const t = sim.snapshot.tick + 1
    // 只改一次。早于保底时刻的等级会被升级表立刻拉高，所以只传真实可能的等级。
    if (rank && t === born - 1) sim.world.player.weaponLevel = rank
    sim.step(go(sim.snapshot, t >= born ? x : 22, y, 1e3))
    id ||= sim.world.entities.find(e => e.h1?.role === role && e.h1.born === born)?.id ?? 0
    ev.length = 0
    sim.drainEvents(ev)
    for (const e of ev) {
      if (e.t === 'damage' && e.id === id) log.hurt ||= t - born
      if (e.t === 'kill' && e.id === id) log.kill = t - born
      if (e.t === 'enemyFire' && e.id === id) log.shots.push(t - born)
    }
  }
  log.rank = sim.world.player.weaponLevel ?? 1
  return log
}
/** 这一时刻可能的武器等级：保底的下限到最早升级的上限。 */
export const ranks = (t: number) => { const lo = 1 + [2700, 5400, 8100].filter(x => t >= x).length, hi = 1 + [1800, 4500, 7200].filter(x => t >= x).length; return [...new Set([lo, hi])] as Array<1 | 2 | 3 | 4> }
function armour() {
  const all = STAGES.corona.h1.entries.filter(e => e.role === 'scribe' || e.role === 'chord') as Array<{ role: 'scribe' | 'chord'; at: number }>
  for (const { role, at } of all.filter(e => isLesson(e.role, e.at))) for (const rank of ranks(at)) {
    const d = duel(role, at, 600, rank)
    console.log(`教学 ${role} t${at} ${rank} 级主炮正对：首次受伤 +${d.hurt}（应为 +${lead[role]}），开火 ${d.shots.map(s => '+' + s).join(' ')}，击毁 ${d.kill ? '+' + d.kill : '未击毁'}`)
  }
  for (const { role, at } of all.filter(e => isLesson(e.role, e.at))) {
    const l: string[] = []
    for (let y = 140; y <= 340; y += 10) l.push(duel(role, at, y).shots.length ? '' : `${y}`)
    console.log(`教学 ${role} t${at}：正下方不开火的停留高度 ${l.filter(Boolean).join(' ') || '无'}`)
  }
  for (const y of [600, 335]) for (const pick of ['最低', '最高'] as const) {
    const l = all.filter(e => !isLesson(e.role, e.at)).map(e => ({ ...e, d: duel(e.role, e.at, y, pick === '最低' ? ranks(e.at)[0] : ranks(e.at).at(-1)) }))
    const by = (role: string) => { const m = l.filter(e => e.role === role); return `${m.filter(e => e.d.kill && !e.d.shots.length).length}/${m.length}` }
    console.log(`普通机，提前站到正下方 y=${y}，当时可能的${pick}等级：首发前击毁 录针 ${by('scribe')} 合弦 ${by('chord')}`)
  }
}
export const SEEDS48 = Array.from({ length: 48 }, (_, i) => i + 1)
export function fly22(id: StageId, style: PilotOptions['style'], seed: number, hand: Hand, rev: Rev = 'h2.3', y = 520 + (seed % 9) * 20) {
  const pilot = makePilot({ style, seed, y, speed: hand.speed ?? 5 })
  return run(id, handicap((_t, s) => pilot.act(s), hand, seed), { replayInit: initOf(id, rev, { ...LONG, ...(style === 'gun' ? NOLOCK : {}) }) })
}
/** 出手率，按教学机与普通机分开。aim 高于炮口而不能射击的不混进来，单列为 skip。 */
export function rate(rs: Run[], role: 'scribe' | 'chord', lesson: boolean) {
  const l = rs.flatMap(r => [...r.units.values()].filter(u => u.role === role && isLesson(role, u.born) === lesson && (r.sim.world.tick >= u.born + 132 || u.shots.length)))
  return { fired: l.filter(u => u.shots.length).length, full: l.filter(u => u.shots.length === 2).length, n: l.length }
}
const pct = (r: { fired: number; n: number }) => `${r.fired}/${r.n}（${Math.round(100 * r.fired / r.n)}%）`
/** 熟练玩家能看到的攻击间隔：相邻两次录针或合弦开火之间最长多少拍。 */
export const drought = (r: Run, a = 330, b = 9000) => {
  const t = [a, ...[...r.units.values()].filter(u => u.role === 'scribe' || u.role === 'chord').flatMap(u => u.shots).filter(x => x <= b).sort((x, y) => x - y), b]
  return Math.max(...t.slice(1).map((x, i) => x - t[i]))
}
const RATES: Array<[string, Hand]> = [HANDS[0], HANDS[2], HANDS[3], HANDS[7], HANDS.at(-1)!]
function rates(only?: string) {
  for (const style of ['snap', 'gun'] as const) if (!only || only === style) for (const [name, hand] of RATES) for (const y of [335, 600]) {
    const rs = SEEDS48.slice(0, 24).map(seed => fly22('corona', style, seed, hand, 'h2.2', y - 20 + (seed % 5) * 10))
    const all = (role: 'scribe' | 'chord') => { const a = rate(rs, role, true), b = rate(rs, role, false); return { fired: a.fired + b.fired, n: a.n + b.n } }
    console.log(`${style} ${name} 停留 y≈${y}：录针 教学 ${pct(rate(rs, 'scribe', true))} 普通 ${pct(rate(rs, 'scribe', false))} 合计 ${pct(all('scribe'))}；合弦 教学 ${pct(rate(rs, 'chord', true))} 普通 ${pct(rate(rs, 'chord', false))} 合计 ${pct(all('chord'))}；最长没有录点攻击 中位 ${median(rs.map(r => drought(r)))} 拍；受击 ${mean(rs.map(r => r.hits.length))}`)
  }
}

// ---------- 2b 新手风险 ----------

function novice(id: StageId = 'ice', only?: string) {
  for (const style of ['snap', 'hold', 'gun'] as const) if (!only || only === style) for (const [name, hand] of HANDS.filter(([, h]) => !h.blind && (h.lag >= 15 || h.shake >= 16))) for (const rev of ['h2.1', 'h2.2'] as const) {
    const rs = SEEDS48.map(seed => fly22(id, style, seed, hand, rev)), dead = rs.map(r => r.hits[2]?.at ?? 0).filter(Boolean)
    console.log(`${id} ${style === 'gun' ? '纯主炮' : style === 'snap' ? '锁定' : '只等自动齐射'} ${name} ${rev}：生还 ${rs.filter(r => r.hits.length < 3).length}/48 无伤 ${rs.filter(r => !r.hits.length).length} 受击 ${mean(rs.map(r => r.hits.length))}（${tally(rs.flatMap(r => r.hits.map(source)))}）；损毁时刻中位 ${dead.length ? 't' + median(dead) : '—'}；升级中位 ${[0, 1, 2].map(i => 't' + median(rs.map(r => r.ups[i]))).join('/')}`)
  }
}

// ---------- 1b 尾声 ----------

/** 两种口径都给：最长一段，以及合计。from 含，to 不含。 */
export const voids = (r: Run, from: number, to = STOP) => { const g = longest(r.gaps, from, to - 1); return { max: Math.max(0, len(g)), at: g, total: sum(r.gaps.map(([a, b]) => Math.max(0, Math.min(b, to - 1) - Math.max(a, from) + 1))), span: to - from } }
const show = (v: ReturnType<typeof voids>) => `最长 ${v.max}（t${v.at[0]}–${v.at[1]}），累计 ${v.total}/${v.span}`
function early() {
  for (const rev of ['h2.1', 'h2.2'] as const) for (const id of ['ice', 'corona'] as const) {
    const rs = SEEDS48.slice(0, 24).map(seed => fly22(id, 'snap', seed, HANDS[0][1], rev)), v = rs.map(r => voids(r, flagship(r)!.kill! + 1)).sort((a, b) => a.max - b.max)
    console.log(`${id} ${rev} 早拆（零延迟 24 局，中位 t${median(rs.map(r => flagship(r)!.kill!))}）：击毁后到停火 最差 ${show(v.at(-1)!)}；累计占比中位 ${Math.round(100 * median(v.map(x => x.total / x.span)))}%`)
    const early = rs.map(r => voids(r, 1800, 3600)).sort((a, b) => a.max - b.max).at(-1)!, body = rs.map(r => voids(r, 1, 9240)).sort((a, b) => a.max - b.max).at(-1)!
    console.log(`    t1800–3599 最差 ${show(early)}；t1–9239 最差 ${show(body)}`)
  }
  const fast = rush()
  console.log(`冰关最快锁毁 t${flagship(fast)!.kill}，受击 ${fast.hits.length}：${show(voids(fast, flagship(fast)!.kill! + 1))}；到结算 ${show(voids(fast, flagship(fast)!.kill! + 1, END + 1))}`)
}
function alive(only?: StageId) {
  // 不拆：不锁、主炮零伤害，旗舰一定活到撤离，只看躲避压力。
  for (const id of only ? [only] : (['ice', 'corona'] as const)) for (const rev of ['h2.1', 'h2.2'] as const) for (const [name, hand] of [HANDS[0], HANDS[2], HANDS[7], HANDS.at(-1)!]) {
    const rs = SEEDS48.slice(0, 24).map(seed => { const pilot = makePilot({ style: 'gun', seed, y: 520 + (seed % 9) * 20, speed: hand.speed ?? 5 }); return run(id, handicap((_t, s) => pilot.act(s), hand, seed), { replayInit: initOf(id, rev, { ...LONG, ...NOLOCK, shotDamage: 0 }) }) })
    const h = rs.map(r => r.hits.filter(x => x.at >= 9240))
    console.log(`${id} ${rev} 不拆不打 ${name}：t9240 起受击 ${mean(h.map(l => l.length))}（${tally(h.flat().map(source))}），这一段受击 ≥3 的 ${h.filter(l => l.length >= 3).length}/24；${show(voids(rs[0], 9312))}`)
  }
}

// ---------- 3 原件 ----------

export function original(path: string) {
  const file = JSON.parse(readFileSync(path, 'utf8')) as Replay, id = file.init.levelId as StageId, check = runReplay(file), inputs = check.inputs, bad: string[] = []
  for (const k of [1, 1799, 2160, 3650, 4230, 7220, 9430, 9559, 10559, inputs.length - 1]) {
    const next = jumpTo(file, k)
    for (const i of inputs.slice(k)) next.recorder.step(next.sim, i)
    const out = next.recorder.finish(next.sim)
    if (JSON.stringify(out.hashes) !== JSON.stringify(file.hashes) || JSON.stringify(out.final) !== JSON.stringify(file.final) || out.sim !== file.sim || !runReplay(JSON.parse(JSON.stringify(out)) as Replay).ok) bad.push(`t${k}`)
  }
  console.log(`${path}\n  【旧版复现】${file.sim} 契约 ${file.contract}：${check.ok && check.finalOk && !check.warnings.length ? '一致' : '不一致'}，逐秒哈希 ${file.hashes.length}，终局 ${file.final.hash}；10 处跳转续录不一致 ${bad.length} ${bad.join(' ')}`)
  const act: Act = t => inputs[t - 1] ?? IDLE_INPUT
  const old = run(id, act, { replayInit: check.sim.init }), now = run(id, act, { replayInit: initOf(id) })
  for (const [name, r] of [['原件 ' + file.sim, old], ['新版 h2.3 推演', now]] as const) {
    const w = r.sim.world, k = flagship(r)?.kill
    console.log(`  【${name}】${w.status} t${w.tick} ${w.score} 分，受击 ${r.hits.map(h => `t${h.at} ${source(h)}`).join(' ') || 0}，击毁 ${w.kills}，升级 t${r.ups.join('/')}，双目标四锁 ${duals(r.events).length}，旗舰 ${k ? `t${k}` : '未击毁'}，最后敌方开火 t${Math.max(...of(r.events, 'enemyFire').map(e => e.tick))}`)
    const g = reach(r)
    console.log(`      全程到停火：${Object.entries(g).map(([n, l]) => { const v = voids({ ...r, gaps: l }, 1); return `${n} ${show(v)}` }).join('；')}${k ? `；击毁后 ${show(voids(r, k + 1))}` : ''}`)
    if (id === 'corona') console.log(`      录针 教学 ${pct(rate([r], 'scribe', true))} 普通 ${pct(rate([r], 'scribe', false))}；合弦 教学 ${pct(rate([r], 'chord', true))} 普通 ${pct(rate([r], 'chord', false))}；录点攻击开火 ${[...new Set([...r.units.values()].filter(u => u.role === 'scribe' || u.role === 'chord').flatMap(u => u.shots))].sort((a, b) => a - b).map(t => 't' + t).join(' ')}，最长间隔 ${drought(r)} 拍`)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [name, ...rest] = process.argv.slice(2), table: Record<string, () => void> = {
    idle: () => idles(rest[0]), band: () => band(rest[0]), retreat, corner, armour, early, rates: () => rates(rest[0]), alive: () => alive(rest[0] as StageId | undefined),
    novice: () => novice(rest[0] as StageId | undefined, rest[1]), files: () => rest.forEach(original),
  }
  if (!table[name]) { console.error(`用法：npx tsx tools/sim/h22-review.ts <${Object.keys(table).join('|')}>`); process.exit(2) }
  const before = fingerprint()
  console.log(`源码指纹 ${before}`)
  table[name]()
  if (fingerprint() !== before) console.log('⚠ 运行期间源码有改动，这次结果作废')
}
