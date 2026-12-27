// H2.3 独立复核（Claude Opus 5.6，docs/design/review-h2-3-opus.md 的数据来源）。只读，结果只打印到终端。
// 所有命令都显式指定模拟版本：now 是当前默认版本，其余按旧版参数重建。每次运行先打印默认版本和源码指纹。
//   npx tsx tools/sim/h23-review.ts files <回放…>        原件：本版复现、跳转续录，再分版本推演
//   npx tsx tools/sim/h23-review.ts golden               固定输入在 h2.1、h2.2 下的哈希，对照切换前录下的值
//   npx tsx tools/sim/h23-review.ts diff                 h2.2 与当前版本：日冕逐拍相同，冰关从哪一拍开始不同
//   npx tsx tools/sim/h23-review.ts band 0/8 [版本]      冰关 y=140–200 全部像素松手，拖动与键盘两种到位
//   npx tsx tools/sim/h23-review.ts field 0/8 [版本]     冰关全场松手，每 4 px 一行、逐列，含两侧边缘
//   npx tsx tools/sim/h23-review.ts high 5540 [回放…]    一次高位折刃：预告前接触、反应余量、下移路线
//   npx tsx tools/sim/h23-review.ts turn                 普通折刃 t3810、t8730 从画外切入时，预告前的接触
//   npx tsx tools/sim/h23-review.ts novice ice gun 8     手笨代理，h2.2 与当前版本同种子对照；末位 3/6/7/8 选一档，8 为最慢
//   npx tsx tools/sim/h23-review.ts tail ice             旗舰早拆与不拆的空档和受击
//   npx tsx tools/sim/h23-review.ts deep 3680            高位折刃预告后下移过头，停在 y=200–480 的几何接触（另有 8610）
//   npx tsx tools/sim/h23-review.ts gap gun 8            冰关 t8500–9200 空档；snap 0 为零延迟锁定，gun 8 为慢速纯主炮
//   npx tsx tools/sim/h23-review.ts real <回放…>         实玩冰关在四次高位折刃、两次后续折刃和 t8500–9200 的站位
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { DRAG_UNIT, IDLE_INPUT, type InputIntent, type Replay, type StageId, type Tuning } from '../../src/contract'
import { sampleStage } from '../../src/h1/stage-sample'
import { createRecorder, jumpTo, runReplay } from '../../src/sim'
import { createLevelSim, getLevel, simulationVersion, type SimImpl } from '../../src/sim/sim'
import { duals, fingerprint, flagship, go, handicap, HANDS, len, longest, LONG, median, NOLOCK, of, run, source, STOP, tally, type Act, type Hand, type Run } from './h2-review'
import { makePilot, type PilotOptions } from './m1-review'

export type Rev = 'h2.1' | 'h2.2' | 'now'
export const CURRENT = simulationVersion('ice')
/** 指定版本的开局参数。旧版字段在契约里逐版放开，所以这里放宽类型，由模拟自己拒绝不认识的版本。 */
export const initOf = (id: StageId, rev: Rev = 'now', tuning?: Partial<Tuning>, invincible = false) => ({
  levelId: id, seed: 1, ...(rev === 'now' || rev === CURRENT ? {} : { h2Revision: rev }), ...(tuning ? { tuning } : {}), ...(invincible ? { mode: { volley: 'lift', invincible: true } } : {}),
}) as Replay['init']
const label = (rev: Rev) => (rev === 'now' ? `${CURRENT}（当前）` : rev)
const sum = (l: number[]) => l.reduce((a, b) => a + b, 0)
const mean = (l: number[]) => (sum(l) / Math.max(1, l.length)).toFixed(1)
export const spans = (xs: number[], step = 1) => {
  const out: Array<[number, number]> = []
  for (const x of [...new Set(xs)].sort((a, b) => a - b)) { const l = out.at(-1); if (l && x - l[1] <= step) l[1] = x; else out.push([x, x]) }
  return out.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(' ') || '无'
}

// ---------- 1 版本与回放 ----------

/** 不依赖局面的固定输入：拖动、方向键、按住和抬指齐射混合。旧版夹具都用它，关卡样例改了也不受影响。 */
export function script(seed: number): Act {
  let rnd = (seed * 104729) >>> 0, dx = 0, dy = 0, ax = 0, ay = 0
  const random = () => (rnd = (Math.imul(rnd, 1664525) + 1013904223) >>> 0) / 2 ** 32
  return t => {
    if (t % 23 === 1) { dx = Math.round((random() * 2 - 1) * 6 * DRAG_UNIT); dy = Math.round((random() * 2 - 1) * 4 * DRAG_UNIT); ax = random() < 0.2 ? (random() < 0.5 ? -1 : 1) : 0; ay = random() < 0.1 ? (random() < 0.5 ? -1 : 1) : 0 }
    return { dragDx: dx, dragDy: dy, axisX: ax, axisY: ay, pointerDown: t % 97 > 4, fire: t % 97 === 5 ? 'lift' : null } as InputIntent
  }
}
/** 录一局固定输入。返回文件与 t3600、t7200、终局三处哈希。 */
export function record(id: StageId, rev: Rev, seed: number) {
  const init = initOf(id, rev, { hullMax: 99 }), sim = createLevelSim(init, getLevel(id)), rec = createRecorder(init), act = script(seed)
  while (sim.snapshot.status === 'playing') rec.step(sim, act(sim.snapshot.tick + 1, sim.snapshot))
  const file = JSON.parse(JSON.stringify(rec.finish(sim))) as Replay
  return { file, key: `${file.final.tick} ${file.final.stats?.score} ${file.hashes[59]} ${file.hashes[119]} ${file.final.hash}` }
}
/** 在还原的 H2.2 源码副本（指纹 97d7aa1feecf）里录下的值：终局拍、得分、t3600、t7200、终局哈希。 */
export const GOLDEN: Record<string, string> = {
  'ice h2.1 1': '10800 2575 204695204 2809118329 1274005501',
  'ice h2.1 2': '10800 2910 2902573559 1849279421 3228373263',
  'ice h2.2 1': '10800 2950 1189425533 1635566501 2457100491',
  'ice h2.2 2': '10800 2810 1940754528 4234396905 1976348516',
  'corona h2.1 1': '10800 4000 3394175674 442820990 378565708',
  'corona h2.1 2': '10800 3625 597165215 2161882241 677545188',
  'corona h2.2 1': '10800 3825 256457652 442820990 1930604007',
  'corona h2.2 2': '10800 3500 3564442789 2161882241 1718163170',
}
function golden() {
  for (const id of ['ice', 'corona'] as const) for (const rev of ['h2.1', 'h2.2'] as const) for (const seed of [1, 2]) {
    const name = `${id} ${rev} ${seed}`, { file, key } = record(id, rev, seed), ok = runReplay(file).ok
    console.log(`${name}: '${key}' ${GOLDEN[name] ? (GOLDEN[name] === key ? '与切换前一致' : '⚠ 与切换前不同') : '（尚无对照）'}，文件 ${file.sim} 重放${ok ? '一致' : '不一致'}`)
  }
}
const ACTS: Array<[string, () => Act]> = [
  ['固定输入 1', () => script(1)], ['固定输入 2', () => script(2)], ['不动', () => () => IDLE_INPUT],
  ...([1, 2, 3] as const).map((seed): [string, () => Act] => [`代理 ${seed}`, () => { const p = makePilot({ style: seed === 3 ? 'gun' : 'snap', seed, y: 540, speed: 5 }); return (_t, s) => p.act(s) }]),
]
/** 同一输入同时推两个版本，返回第一处哈希不同的拍。0 表示全程相同。 */
export function firstDiff(id: StageId, act: Act, a: Rev = 'h2.2', b: Rev = 'now') {
  const [x, y] = [a, b].map(rev => createLevelSim(initOf(id, rev, LONG), getLevel(id)))
  while (x.snapshot.status === 'playing') {
    const input = act(x.snapshot.tick + 1, x.snapshot)
    x.step(input); y.step(input)
    if (x.hash() !== y.hash()) return x.snapshot.tick
  }
  return 0
}
function diffs() { for (const id of ['ice', 'corona'] as const) for (const [name, make] of ACTS) console.log(`${id} ${name}：h2.2 对 ${CURRENT}，${((d: number) => (d ? `t${d} 起不同` : '全程逐拍相同'))(firstDiff(id, make()))}`) }

export const JUMPS = [1, 1799, 2160, 3650, 4230, 5540, 7220, 8610, 9430, 9559, 10559, 10799]
/** 旧文件按自己的版本复现：逐秒哈希、结算、跳转续录，续录文件仍是同一版本。返回不符的条目。 */
export function reproduce(file: Replay) {
  const bad: string[] = [], check = runReplay(file)
  if (!check.ok || !check.finalOk || check.warnings.length || check.mismatches.length) bad.push(`重放 ${check.errors.concat(check.warnings).join('；')} 不同 ${check.mismatches.length}`)
  for (const k of JUMPS.filter(k => k < check.inputs.length)) {
    const next = jumpTo(file, k)
    for (const i of check.inputs.slice(k)) next.recorder.step(next.sim, i)
    const out = JSON.parse(JSON.stringify(next.recorder.finish(next.sim))) as Replay
    if (JSON.stringify(out.hashes) !== JSON.stringify(file.hashes) || JSON.stringify(out.final) !== JSON.stringify(file.final) || out.sim !== file.sim || !runReplay(out).ok) bad.push(`续录 t${k}`)
  }
  return { bad, inputs: check.inputs, version: simulationVersion(file.init.levelId, (check.sim.init as { h2Revision?: 'h2.1' }).h2Revision) }
}
export const voids = (r: Run, from: number, to = STOP) => { const g = longest(r.gaps, from, to - 1); return { max: Math.max(0, len(g)), at: g, total: sum(r.gaps.map(([a, b]) => Math.max(0, Math.min(b, to - 1) - Math.max(a, from) + 1))), span: to - from } }
const show = (v: ReturnType<typeof voids>) => `最长 ${v.max}${v.max ? `（t${v.at[0]}–${v.at[1]}）` : ''}，累计 ${v.total}/${v.span}`
function files(paths: string[]) {
  for (const path of paths) {
    const file = JSON.parse(readFileSync(path, 'utf8')) as Replay, id = file.init.levelId as StageId, r = reproduce(file)
    console.log(`${path}\n  【本版复现】文件 ${file.sim}，实际按 ${r.version} 重放：不符 ${r.bad.length} ${r.bad.join(' ')}，逐秒哈希 ${file.hashes.length}，跳转 ${JUMPS.length} 处，${file.final.stats?.score} 分，终局 ${file.final.hash}`)
    for (const rev of ['h2.1', 'h2.2', 'now'] as const) {
      const p = run(id, t => r.inputs[t - 1] ?? IDLE_INPUT, { replayInit: initOf(id, rev) }), w = p.sim.world, k = flagship(p)?.kill
      console.log(`  【${simulationVersion(id) !== file.sim && rev !== file.sim ? '推演' : rev === file.sim ? '原版' : '推演'} ${label(rev)}】${w.status} t${w.tick} ${w.score} 分，受击 ${p.hits.map(h => `t${h.at} ${source(h)}`).join(' ') || 0}，升级 t${p.ups.join('/')}，双装置四锁 ${duals(p.events).length}，旗舰 ${k ? `t${k}` : '—'}${k ? `，其后 ${show(voids(p, k + 1))}` : ''}，最后敌方开火 t${Math.max(...of(p.events, 'enemyFire').map(e => e.tick))}`)
    }
  }
}

// ---------- 2 冰关站位 ----------

const SENS = createLevelSim(initOf('ice'), getLevel('ice')).tuning.dragSensitivity
export const toss = (x: number, y: number): InputIntent => ({ ...IDLE_INPUT, dragDx: Math.round((x - 240) * DRAG_UNIT / SENS), dragDy: Math.round((y - 600) * DRAG_UNIT / SENS) })
/** 到位后松手，直到结算。drag 首拍拖过去，keys 用方向键速度飞过去。只推进模拟，不记录，便于全量扫描。 */
export function idle(x: number, y: number, how: 'drag' | 'keys' = 'drag', rev: Rev = 'now') {
  const sim = createLevelSim(initOf('ice', rev), getLevel('ice'))
  let there = false
  if (how === 'drag') sim.step(toss(x, y))
  while (sim.snapshot.status === 'playing') {
    const p = sim.snapshot.player
    if (how === 'keys' && !there && Math.abs(p.x - x) < 0.6 && Math.abs(p.y - y) < 0.6) there = true
    sim.step(how === 'drag' || there ? IDLE_INPUT : go(sim.snapshot, x, y))
  }
  const w = sim.world
  return { won: w.status === 'won', tick: w.tick, hull: w.player.hull, score: w.score, at: [w.player.x, w.player.y] as const }
}
const part = (s = '0/1') => s.split('/').map(Number) as [number, number]
function scan(ys: number[], shard: string, rev: Rev, hows: Array<'drag' | 'keys'>) {
  const [k, n] = part(shard)
  for (const how of hows) {
    let count = 0, late = 0, off = 0
    const alive = new Map<number, number[]>()
    ys.forEach((y, i) => { for (let x = 22; x <= 458; x++) if ((x + i * 5) % n === k) {
      const r = idle(x, y, how, rev)
      count++
      if (Math.abs(r.at[0] - x) > 1 || Math.abs(r.at[1] - y) > 1) off++
      if (r.won) alive.set(y, [...(alive.get(y) ?? []), x]); else late = Math.max(late, r.tick)
    } })
    console.log(`${label(rev)} ${how} ${count} 点，没到位 ${off}，通关 ${sum([...alive.values()].map(l => l.length))}，最晚损毁 t${late}${[...alive].map(([y, xs]) => `；y=${y}: ${xs.join(' ')}`).join('')}`)
  }
}

// ---------- 3 高位折刃 ----------

export const HIGH = [3680, 5540, 7360, 8610]
export const DEPTHS = [185, 190, 210, 320], DELAYS = [8, 15, 24, 40]
const contacts = (s: SimImpl) => s.world.entities.filter(e => !e.dead && e.harmful && e.band === 'plane' && e.trans >= 1 && Math.hypot(e.x - s.world.player.x, e.y - s.world.player.y) < e.radius + s.world.player.coreR)
export type Touch = { at: number; who: string; high: boolean }
/** 无敌、主炮零伤害的几何局面，玩家先停在下方。 */
export function bare(born: number, rev: Rev) {
  const sim = createLevelSim(initOf('ice', rev, { shotDamage: 0, ...NOLOCK }, true), getLevel('ice'))
  while (sim.snapshot.tick < born - 100) sim.step(go(sim.snapshot, 240, 600))
  return sim
}
/** 正式规则局面：沿用一份输入到入场前 100 拍，主炮、锁定、机体都按正式规则。 */
export function live(born: number, rev: Rev, inputs: InputIntent[]) {
  const sim = createLevelSim(initOf('ice', rev), getLevel('ice'))
  while (sim.snapshot.tick < born - 100) sim.step(inputs[sim.snapshot.tick] ?? IDLE_INPUT)
  return sim
}
/** 从 base 起飞到 (x, 140)，预告后 delay 拍下移到 depth 停住，到折刃离场。real 记正式受击，否则记几何接触。 */
export function pass(base: SimImpl, born: number, x: number, delay: number, depth: number, real: boolean, speed = 5): Touch[] {
  const sim = base.clone(), out: Touch[] = [], seen = new Set<string>(), ev: Parameters<SimImpl['drainEvents']>[0] = []
  sim.drainEvents([])
  const roles = new Map<number, string>()
  while (sim.snapshot.tick < born + 114 + 162 && sim.snapshot.status === 'playing') {
    const t = sim.snapshot.tick + 1, near = real ? contacts(sim).concat(sim.world.entities.filter(e => e.harmful)) : []
    for (const e of near) roles.set(e.id, e.h1 ? `${e.h1.role}${e.h1.born}` : '弹')
    sim.step(go(sim.snapshot, x, t >= born + 60 + delay ? depth : 140, speed))
    if (real) {
      ev.length = 0; sim.drainEvents(ev)
      for (const e of ev) if (e.t === 'playerHit') {
        const c = sim.world.entities.filter(o => o.harmful && o.band === 'plane').sort((a, b) => Math.hypot(a.x - sim.world.player.x, a.y - sim.world.player.y) - Math.hypot(b.x - sim.world.player.x, b.y - sim.world.player.y))[0]
        const who = c?.h1 && Math.hypot(c.x - sim.world.player.x, c.y - sim.world.player.y) < c.radius + 12 ? `${c.h1.role}${c.h1.born}` : '弹'
        out.push({ at: t, who, high: who === `crook${born}` })
      }
    } else for (const e of contacts(sim)) {
      const who = e.h1 ? `${e.h1.role}${e.h1.born}` : '弹'
      if (!seen.has(who)) { seen.add(who); out.push({ at: t, who, high: who === `crook${born}` }) }
    }
  }
  return out
}
/** 各横坐标最晚在预告后多少拍动身，还碰不到这架折刃。-1 表示怎样都碰到。 */
export function margin(base: SimImpl, born: number, x: number, depth: number, speed: number) {
  for (let d = 0; d <= 200; d++) if (pass(base, born, x, d, depth, false, speed).some(c => c.high)) return d - 1
  return 200
}
const COLS = Array.from({ length: 110 }, (_, i) => Math.min(458, 22 + i * 4))
export const originals = (paths: string[]): Array<[string, InputIntent[]]> => paths.map(p => [p.split('/').slice(-3).join('/'), runReplay(JSON.parse(readFileSync(p, 'utf8')) as Replay).inputs])
function high(born: number, paths: string[]) {
  const bases: Array<[string, boolean, (rev: Rev) => SimImpl]> = [['无敌几何', false, rev => bare(born, rev)],
    ...[['扫锁样例', runReplay(sampleStage('ice').replay).inputs], ['纯主炮样例', runReplay(sampleStage('ice', true).replay).inputs], ...originals(paths)].map(([n, i]): [string, boolean, (rev: Rev) => SimImpl] => [`实伤 ${n as string}`, true, rev => live(born, rev, i as InputIntent[])])]
  for (const rev of ['h2.2', 'now'] as const) {
    const g = bare(born, rev), early = COLS.filter(x => pass(g, born, x, 300, 140, false).some(c => c.high && c.at < born + 60))
    const stay = COLS.filter(x => pass(g, born, x, 300, 140, false).some(c => c.high))
    const swept = Array.from({ length: 61 }, (_, i) => 140 + i).filter(y => { const s = g.clone(); while (s.snapshot.tick < born + 276) { s.step(go(s.snapshot, 240, y)); if (contacts(s).some(e => e.h1?.born === born)) return true } return false })
    console.log(`t${born} ${label(rev)}：扫过 y=${spans(swept)}，预告 t${born + 60} 前被它碰到的列 ${early.length}（${spans(early, 4)}），停在 y=140 被扫到 ${stay.length}/110 列`)
    for (const speed of [5, 3.5]) { const l = [22, 90, 240, 390, 458].map(x => `x=${x} ${margin(g, born, x, 190, speed)}`); console.log(`    撤到 y=190，速度 ${speed}，最晚动身（预告后拍数）：${l.join('，')}`) }
    for (const [name, real, make] of bases) {
      const base = make(rev), free = new Set<number>()
      const pre0 = new Map<string, number[]>()
      console.log(`  ${name}（出发时机体 ${base.snapshot.player.hull}）`)
      for (const depth of DEPTHS) {
        const by = new Map<string, number[]>()
        let bad = 0, before = 0
        for (const x of COLS) for (const delay of DELAYS) {
          const l = pass(base, born, x, delay, depth, real), pre = l.filter(c => c.at < born + 60), post = l.filter(c => c.at >= born + 60)
          if (pre.length) before++
          for (const c of pre) pre0.set(c.who, [...(pre0.get(c.who) ?? []), x])
          if (post.length) bad++; else free.add(x)
          for (const c of post) by.set(c.who, [...(by.get(c.who) ?? []), x])
        }
        console.log(`    下移到 ${depth}：预告后受碰 ${bad}/440${[...by].map(([k, xs]) => `；${k} x=${spans(xs, 4)}（${xs.length} 次）`).join('')}${before ? `；预告前另有 ${before} 次` : ''}`)
      }
      if (pre0.size) console.log(`    预告前在顶边或上移途中碰到：${[...pre0].map(([k, xs]) => `${k} x=${spans(xs, 4)}`).join("；")}`)
      console.log(`    四种深度、四种时机都躲不开的列：${spans(COLS.filter(x => !free.has(x)), 4)}`)
    }
  }
}

/** 普通折刃从画外切入：站着不动的玩家在它的预告亮起前就被碰到的站位。 */
export const FOLLOW = [3810, 8730]
export function ambush(born: number, rev: Rev, step = 4) {
  const base = bare(born, rev), hits: Array<{ x: number; y: number; dt: number }> = []
  let seen = 0
  for (let x = 22; x <= 458; x += step) for (let y = 140; y <= 680; y += step * 2) {
    const sim = base.clone()
    while (sim.snapshot.tick < born + 60) {
      sim.step(go(sim.snapshot, x, y))
      const u = sim.world.entities.find(e => e.h1?.born === born)
      if (u && !seen && u.y > 0 && u.x - u.radius < 480) seen = sim.snapshot.tick - born
      if (sim.snapshot.tick < born + 60 && contacts(sim).some(e => e.h1?.born === born)) { hits.push({ x, y, dt: sim.snapshot.tick - born }); break }
    }
  }
  return { hits, seen }
}
function turn() {
  for (const rev of ['h2.2', 'now'] as const) for (const born of FOLLOW) {
    const { hits, seen } = ambush(born, rev), dt = hits.map(h => h.dt)
    console.log(`t${born} ${label(rev)}：机体 +${seen} 起露出画面，预告 +60 前碰到的站位 ${hits.length}${hits.length ? `，x=${spans(hits.map(h => h.x), 4)}，y=${spans(hits.map(h => h.y), 8)}，最早 +${Math.min(...dt)}` : ''}`)
  }
}

// ---------- 4 难度 ----------

export const SEEDS48 = Array.from({ length: 48 }, (_, i) => i + 1)
export function flyAs(id: StageId, style: PilotOptions['style'], seed: number, hand: Hand, rev: Rev, extra: Partial<Tuning> = {}) {
  const pilot = makePilot({ style, seed, y: 520 + (seed % 9) * 20, speed: hand.speed ?? 5 })
  return run(id, handicap((_t, s) => pilot.act(s), hand, seed), { replayInit: initOf(id, rev, { ...LONG, ...(style === 'gun' ? NOLOCK : {}), ...extra }) })
}
function novice(id: StageId = 'ice', style: 'snap' | 'gun' = 'gun', only?: string) {
  for (const [name, hand] of only ? [HANDS[Number(only)]] : [HANDS[3], HANDS[6], HANDS[7], HANDS[8]]) for (const rev of ['h2.2', 'now'] as const) {
    const rs = SEEDS48.map(seed => flyAs(id, style, seed, hand, rev)), dead = rs.map(r => r.hits[2]?.at ?? 0).filter(Boolean)
    console.log(`${id} ${style === 'gun' ? '纯主炮' : '锁定'} ${name} ${label(rev)}：生还 ${48 - dead.length}/48，无伤 ${rs.filter(r => !r.hits.length).length}，受击 ${mean(rs.map(r => r.hits.length))}（${tally(rs.flatMap(r => r.hits.map(source)))}），损毁时刻中位 ${dead.length ? 't' + median(dead) : '—'}`)
  }
}
function tail(id: StageId = 'ice') {
  for (const rev of ['h2.2', 'now'] as const) {
    const rs = SEEDS48.slice(0, 24).map(seed => flyAs(id, 'snap', seed, HANDS[0][1], rev)), v = rs.map(r => voids(r, flagship(r)!.kill! + 1)).sort((a, b) => a.max - b.max), body = rs.map(r => voids(r, 1, 9240)).sort((a, b) => a.max - b.max)
    console.log(`${id} ${label(rev)} 零延迟 24 局，拆旗舰中位 t${median(rs.map(r => flagship(r)!.kill!))}，受击 ${sum(rs.map(r => r.hits.length))}：其后最差 ${show(v.at(-1)!)}，累计占比中位 ${Math.round(100 * median(v.map(x => x.total / x.span)))}%；t1–9239 最差 ${show(body.at(-1)!)}`)
    for (const [name, hand] of [HANDS[7], HANDS[8]]) {
      const h = SEEDS48.slice(0, 24).map(seed => flyAs(id, 'gun', seed, hand, rev, { shotDamage: 0 }).hits.filter(x => x.at >= 9240))
      console.log(`    不拆 ${name}：t9240 起受击 ${mean(h.map(l => l.length))}（${tally(h.flat().map(source))}），≥3 次 ${h.filter(l => l.length >= 3).length}/24`)
    }
  }
}

// ---------- 5 最终增量 ----------

/** 从顶边下移时没停在提示收起处，而是继续往下。只看预告之后的几何接触。 */
function deep(born: number) {
  for (const rev of ['h2.2', 'now'] as const) {
    const base = bare(born, rev), rows: string[] = []
    for (let depth = 200; depth <= 480; depth += 20) {
      const by = new Map<string, number[]>()
      let bad = 0, blind = 0, n = 0
      for (let x = 22; x <= 458; x += 8) for (const delay of DELAYS) {
        const l = pass(base, born, x, delay, depth, false).filter(c => c.at >= born + 60)
        n++; if (l.length) bad++
        if (l.some(c => c.at < Number(c.who.match(/\d+$/)?.[0] ?? 0) + (c.who.startsWith('crook') ? 60 : 0))) blind++
        for (const c of l) by.set(c.who, [...(by.get(c.who) ?? []), x])
      }
      rows.push(`    y=${depth}：${bad}/${n}，其中折刃自己的预告亮起前 ${blind}${[...by].map(([k, xs]) => `；${k} x=${spans(xs, 8)}（${xs.length}）`).join('')}`)
    }
    console.log(`t${born} ${label(rev)}：\n${rows.join('\n')}`)
  }
}
function gap(style: 'snap' | 'gun', hand: number) {
  for (const rev of ['h2.2', 'now'] as const) {
    const v = SEEDS48.slice(0, 24).map(seed => voids(flyAs('ice', style, seed, HANDS[hand][1], rev), 8500, 9200)).sort((a, b) => b.max - a.max)
    console.log(`ice ${style === 'gun' ? '纯主炮' : '锁定'} ${HANDS[hand][0]} ${label(rev)}：t8500–9199 最差 ${show(v[0])}，中位 ${median(v.map(x => x.max))}，超过 300 的 ${v.filter(x => x.max > 300).length}/24`)
  }
}
function real(paths: string[]) {
  for (const [name, inputs] of originals(paths)) {
    const file = JSON.parse(readFileSync(paths.find(p => p.endsWith(name))!, 'utf8')) as Replay, sim = createLevelSim(file.init, getLevel('ice')), at: Array<{ t: number; x: number; y: number; hull: number }> = [], near = new Map<string, { d: number; t: number }>()
    for (const i of inputs) {
      sim.step(i)
      const p = sim.world.player
      at.push({ t: sim.snapshot.tick, x: Math.round(p.x), y: Math.round(p.y), hull: p.hull })
      for (const e of sim.world.entities) if (!e.dead && e.h1?.role === 'crook') { const d = Math.hypot(e.x - p.x, e.y - p.y) - e.radius - p.coreR, k = `${e.h1.born}`; if (d < (near.get(k)?.d ?? 1e9)) near.set(k, { d: Math.round(d), t: sim.snapshot.tick }) }
    }
    const range = (a: number, b: number) => { const l = at.filter(p => p.t >= a && p.t <= b); return `x ${Math.min(...l.map(p => p.x))}–${Math.max(...l.map(p => p.x))}，y ${Math.min(...l.map(p => p.y))}–${Math.max(...l.map(p => p.y))}` }
    const r = run('ice', t => inputs[t - 1] ?? IDLE_INPUT, { replayInit: file.init })
    console.log(`${name}（${file.sim}）：全程 y 中位 ${median(at.map(p => p.y))}，y<200 共 ${at.filter(p => p.y < 200).length} 拍，t8500–9199 ${show(voids(r, 8500, 9200))}`)
    for (const b of [...HIGH, ...FOLLOW]) console.log(`    t${b} 入场到 +200：${range(b, b + 200)}，离这架最近 ${near.get(`${b}`)?.d ?? '—'} px（t${near.get(`${b}`)?.t ?? '—'}）`)
    for (const [i, p] of at.entries()) if (i && p.hull < at[i - 1].hull) console.log(`    受击 t${p.t} (${p.x},${p.y})，此前 30 拍 ${range(p.t - 30, p.t)}；${r.hits.filter(h => h.at === p.t).map(source).join(' ')}`)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [name, ...rest] = process.argv.slice(2), rev = (rest[1] ?? 'now') as Rev, table: Record<string, () => void> = {
    files: () => files(rest), golden, diff: diffs,
    band: () => scan(Array.from({ length: 61 }, (_, i) => 140 + i), rest[0], rev, ['drag', 'keys']),
    field: () => scan(Array.from({ length: 136 }, (_, i) => 140 + i * 4), rest[0], rev, ['drag']),
    high: () => high(Number(rest[0]), rest.slice(1)),
    novice: () => novice(rest[0] as StageId | undefined, rest[1] as 'snap' | 'gun' | undefined, rest[2]), turn, deep: () => deep(Number(rest[0])), gap: () => gap(rest[0] as 'snap' | 'gun', Number(rest[1])), real: () => real(rest), tail: () => tail(rest[0] as StageId | undefined),
  }
  if (!table[name]) { console.error(`用法：npx tsx tools/sim/h23-review.ts <${Object.keys(table).join('|')}>`); process.exit(2) }
  const before = fingerprint()
  console.log(`默认版本 ${CURRENT}，源码指纹 ${before}`)
  table[name]()
  if (fingerprint() !== before) console.log('⚠ 运行期间源码有改动，这次结果作废')
}
