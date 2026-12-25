// M1 第六轮复核（Claude Opus 5.6）。只读回放与诊断摘要，对照只在本进程内存里，不写文件。
//   npx tsx tools/sim/m106-review.ts frames <回放…>              击毁当帧、窗口前两大间隔、净缺帧
//   npx tsx tools/sim/m106-review.ts tiers <回放…>               各档位净缺帧，并由升档时刻反推长帧何时停止
//   npx tsx tools/sim/m106-review.ts load <回放> <起> <止>       逐 tick 事件与场上负载
//   npx tsx tools/sim/m106-review.ts ships <回放…>               每次拆核的舰型、清弹与主爆、连锁时的负载
//   npx tsx tools/sim/m106-review.ts score <回放甲> <回放乙>     四锁清单与分项得分差
//   npx tsx tools/sim/m106-review.ts hold <回放> <取消> <齐射>   取消一次发射，扫描后一次齐射的有效区间
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { InputIntent, LevelId, Replay, SimEvent, SimSnapshot } from '../../src/contract'
import { createSim, decodeInputs } from '../../src/sim'
import { StepClock } from '../../src/engine/clock'
import { FrameMeter } from '../../src/engine/frames'
import { previewSettings, Quality, type Tier } from '../../src/engine/vfx'
import { lockHints } from '../../src/render/lockHints'
import { without } from './m11-review'

// ---------- 从摘要反推 ----------

export interface Sample { count: number; fps: number; p95Ms: number; slowFrames: number }
/** p95Ms 取排序后第 ceil(0.95n) 个。返回它是第几大，21–39 个样本时恒为第二大。 */
export const p95Rank = (count: number) => count - Math.ceil(count * 0.95) + 1
export const span = (s: Pick<Sample, 'count' | 'fps'>) => (1000 * s.count) / s.fps
/** 这段墙钟时间本可容纳的刷新次数减去实际回调次数。单次回调晚到、下一次早到会互相抵消。 */
export const missed = (s: Pick<Sample, 'count' | 'fps'>, refreshMs = 1000 / 60) => span(s) / refreshMs - s.count

// ---------- 按 main.ts 的顺序重放一串帧间隔 ----------

export interface Played { meter: FrameMeter; quality: Quality; shown: number[]; steps: number[] }
/**
 * intervals[i] 是第 i 次与第 i+1 次回调之间的毫秒数，允许依当前画面 tick 生成。
 * 顺序与 frame() 相同：先用上一帧画面的 tick 记录间隔，再推进模拟，再绘制。
 */
export function play(frames: number, interval: (tick: number, frame: number) => number, kills: number[] = [], fixed?: Tier): Played {
  const meter = new FrameMeter(), quality = new Quality(fixed), clock = new StepClock()
  const shown: number[] = [], steps: number[] = []
  let tick = 0, now = 1000, previous = 0
  for (let i = 0; i < frames; i++) {
    meter.record(now, tick, quality.tier)
    if (previous) quality.sample(now - previous, tick)
    previous = now
    const from = tick
    clock.advance(now, () => {
      tick++
      if (kills.includes(tick)) meter.observe([{ t: 'kill', tick, x: 0, y: 0, id: tick, kind: 'gunship', by: 'lock', score: 0, mult: 3 }])
    })
    if (meter.traceFrame(tick)) meter.submitted(tick, quality.tier, now, now, now, now)
    shown.push(tick)
    steps.push(tick - from)
    now += interval(tick, i)
  }
  return { meter, quality, shown, steps }
}

// ---------- 模拟侧 ----------

export interface Row { tick: number; load: Record<string, number>; events: SimEvent[] }
export function trace(level: LevelId, inputs: InputIntent[], visit: (row: Row, s: SimSnapshot) => void) {
  const sim = createSim({ seed: 1, levelId: level }), events: SimEvent[] = []
  for (const input of inputs) {
    if (sim.snapshot.status !== 'playing') break
    sim.step(input)
    events.length = 0
    sim.drainEvents(events)
    const load: Record<string, number> = {}
    for (const e of sim.snapshot.entities) load[e.kind] = (load[e.kind] ?? 0) + 1
    visit({ tick: sim.snapshot.tick, load, events }, sim.snapshot)
  }
  return sim.snapshot
}

export interface Tally { status: string; score: number; hits: number; parts: Record<string, number>; fours: Array<{ tick: number; cause: string; on: string; targets: number }> }
export function tally(level: LevelId, inputs: InputIntent[]): Tally {
  const out: Tally = { status: '', score: 0, hits: 0, parts: {}, fours: [] }
  const add = (key: string, n: number) => { out.parts[key] = (out.parts[key] ?? 0) + n }
  const end = trace(level, inputs, ({ events }) => {
    for (const e of events) {
      if (e.t === 'kill') add(e.kind, e.score)
      else if (e.t === 'cancel') add('清弹', e.score)
      else if (e.t === 'coreBreak') add('拆核', e.bonus)
      else if (e.t === 'playerHit') out.hits++
      else if (e.t === 'volley' && e.locks === 4) out.fours.push({ tick: e.tick, cause: e.cause, on: e.hits.map(h => h.kind + h.locks).join('+'), targets: e.hits.length })
    }
  })
  return Object.assign(out, { status: end.status, score: end.score })
}
/** 把 from 的抬指齐射挪到 to，其余输入不变。 */
export const moveFire = (inputs: InputIntent[], from: number, to: number) =>
  inputs.map((x, i) => (i + 1 === to ? { ...x, fire: 'lift' as const } : i + 1 === from ? { ...x, fire: null } : x))

// ---------- 命令行 ----------

interface Burst { killTick: number; tick: number; peakTick: number; maxMs: number; sample: Sample }
interface Diagnostics {
  qualityChanges: Array<{ tick: number; from: number; to: number; slowFrames: number }>
  frames: {
    transitions: Array<{ kind: string; tick: number; intervalMs: number | null }>
    cadence: { from25to40: number; from40to50: number; atLeast50: number }
    tiers: { low: number; medium: number; high: number }
    gunshipBursts: Burst[]
    checkpoints: Array<Sample & { tick: number; maxMs: number; peakTick: number }>
    all: Sample
  }
}
const load = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Replay & { diagnostics?: Diagnostics }
const signed = (n: number) => (n > 0 ? '+' : '') + n
const describe = (row: Row) => Object.entries(row.load).map(([k, n]) => k + n).join(' ')

function frames(file: string) {
  const d = load(file).diagnostics
  if (!d) return console.log(`${basename(file)} 没有诊断数据`)
  const f = d.frames, refresh = f.all.fps > 75 ? 1000 / Math.max(...f.checkpoints.map(c => c.fps)) : 1000 / 60
  const over = f.cadence.from25to40 + f.cadence.from40to50 + f.cadence.atLeast50
  console.log(`\n${basename(file)} 刷新周期约 ${refresh.toFixed(2)} ms，全局 ≥25 ms ${over} 次 / ${f.all.count} 帧`)
  let inside = 0
  for (const b of f.gunshipBursts) {
    const own = f.transitions.find(t => t.kind === 'gunship' && t.tick === b.killTick)
    const now = own ? `${own.intervalMs} ms` : b.peakTick === b.killTick ? `${b.maxMs} ms（峰值恰在击毁帧）` : `未知，≤${b.maxMs} ms`
    const slow = Number(b.maxMs >= 25) + Number(b.sample.p95Ms >= 25)
    inside += slow
    console.log(`  T=${b.killTick} 当帧 ${now}；窗口最大 ${b.maxMs} @T${signed(b.peakTick - b.killTick)}，第 ${p95Rank(b.sample.count)} 大 ${b.sample.p95Ms}；${b.sample.count} 帧 ${span(b.sample).toFixed(0)} ms，净缺 ${missed(b.sample, refresh).toFixed(1)}；≥25 ms ${slow === 2 ? '至少 2' : slow} 次`)
  }
  const plain = f.checkpoints.filter(c => !f.gunshipBursts.some(b => Math.abs(b.tick - c.tick) <= 30))
  console.log(`  炮舰窗口内 ≥25 ms 至少 ${inside} 次；不含拆核的检查点有 ${plain.filter(c => c.maxMs >= 25).length}/${plain.length} 个出现 ≥25 ms：${plain.filter(c => c.maxMs >= 25).map(c => `t${c.peakTick} ${c.maxMs}（窗口 ${c.fps} FPS）`).join('，')}`)
}

function tiers(file: string) {
  const r = load(file), d = r.diagnostics
  if (!d) return console.log(`${basename(file)} 没有诊断数据`)
  const f = d.frames, down = d.qualityChanges.find(c => c.to === 0), up = d.qualityChanges.find(c => c.from === 0)
  console.log(`\n${basename(file)} ${r.ticks} tick，记录 ${f.all.count} 帧，净缺 ${r.ticks - f.all.count}`)
  if (!down || !up) return console.log('  没有完整的低档区间')
  // 换档在绘制前生效，transition 记的是低档首帧的画面 tick。升档那一帧的旧画面仍按低档计数。
  const first = f.transitions.find(t => t.kind === 'quality' && t.tick >= down.tick)!.tick, ticks = up.tick - first + 1
  console.log(`  t${down.tick} 触发降档，低档首帧画面 t${first}（一次推进 ${first - down.tick} tick）`)
  console.log(`  低档 t${first}–${up.tick}：${ticks} tick，${f.tiers.low} 帧，净缺 ${ticks - f.tiers.low}`)
  console.log(`  其余时间：净缺 ${r.ticks - f.all.count - (ticks - f.tiers.low) - (first - down.tick - 1)}，换档跳过 ${first - down.tick - 1}`)
  console.log(`  若降档后全程平稳，应在 t${recovery(down.tick, () => 1000 / 60)} 升档；实际 t${up.tick}，最近 120 帧里 ≥18.5 ms 的超过 6 次一直到约 t${up.tick - 600}`)
}

/** 从 down 之后开始低档，返回真实 Quality 升回中档的 tick。 */
export function recovery(down: number, interval: (tick: number) => number) {
  const q = new Quality()
  for (let t = down - 119; t <= down; t++) q.sample(t > down - 7 ? 30 : 1000 / 60, t)
  if (q.tier !== 0) throw Error('前置条件没有触发降档')
  for (let t = down + 1; t < down + 20000; t++) {
    q.sample(interval(t), t)
    if (q.tier !== 0) return t
  }
  return -1
}

function ships(file: string) {
  const r = load(file), rows = new Map<number, string>(), kills: Array<{ tick: number; id: number; variant: string; bullets: number }> = []
  let variant = ''
  trace(r.init.levelId, decodeInputs(r.inputs), (row, s) => {
    rows.set(row.tick, describe(row))
    const ship = s.entities.find(e => e.kind === 'gunship'), core = s.entities.find(e => e.kind === 'core')
    if (ship && core) variant = Math.abs(core.x - ship.x) > 48 ? 'B' : 'A'
    for (const e of row.events) if (e.t === 'kill' && e.kind === 'gunship') {
      const cancel = row.events.find(x => x.t === 'cancel')
      kills.push({ tick: e.tick, id: e.id, variant, bullets: cancel?.t === 'cancel' ? cancel.shards : 0 })
    }
  })
  console.log(`\n${basename(file)}`)
  for (const k of kills) console.log(`  T=${k.tick} ${k.variant} 型 清弹 ${k.bullets}；T+8 ${rows.get(k.tick + 8)}；T+14 ${rows.get(k.tick + 14)}；T+22 ${rows.get(k.tick + 22)}`)
}

function main() {
  const [command, ...rest] = process.argv.slice(2)
  if (command === 'frames') rest.forEach(frames)
  else if (command === 'tiers') rest.forEach(tiers)
  else if (command === 'ships') rest.forEach(ships)
  else if (command === 'load') {
    const [file, from, to] = rest, r = load(file)
    trace(r.init.levelId, decodeInputs(r.inputs), row => {
      if (row.tick < Number(from) || row.tick > Number(to)) return
      const shown = row.events.filter(e => !('kind' in e && e.kind === 'shot')).map(e => e.t + ('kind' in e ? ':' + e.kind : ''))
      console.log(`t${row.tick} ${describe(row)}  ${shown.join(' ')}`)
    })
  } else if (command === 'score') {
    const [a, b] = rest.map(file => { const r = load(file); return tally(r.init.levelId, decodeInputs(r.inputs)) })
    for (const [i, x] of [a, b].entries()) console.log(`${basename(rest[i])} ${x.status} ${x.score} 分，四锁 ${x.fours.length}（多目标 ${x.fours.filter(v => v.targets > 1).length}）：${x.fours.map(v => `t${v.tick} ${v.cause} ${v.on}`).join('；')}`)
    const keys = [...new Set([...Object.keys(a.parts), ...Object.keys(b.parts)])]
    console.log(`差 ${signed(b.score - a.score)}：${keys.map(k => [k, (b.parts[k] ?? 0) - (a.parts[k] ?? 0)] as const).filter(x => x[1]).map(([k, n]) => k + signed(n)).join('，')}`)
  } else if (command === 'hold') {
    const [file, cutText, fireText] = rest, r = load(file), cut = Number(cutText), fire = Number(fireText)
    const inputs = decodeInputs(r.inputs), base = tally(r.init.levelId, inputs), kept = without(inputs, [cut])
    const hints = lockHints(previewSettings('')), shown: string[] = []
    trace(r.init.levelId, inputs, ({ tick }, s) => {
      hints.advance(s)
      if (tick >= cut - 30 && tick < cut && hints.box?.gain) shown.push('t' + tick)
    })
    console.log(`原局 ${base.score} 分；取消前 30 tick 内合击收益提示 ${shown.length} tick${shown.length ? `（${shown[0]}–${shown.at(-1)}）` : ''}`)
    const good: number[] = []
    for (let t = cut + 1; t <= fire + 90; t++) {
      const x = tally(r.init.levelId, moveFire(kept, fire, t))
      if (x.fours.some(v => v.tick === t && v.targets > 1)) good.push(t)
      if (t === fire) console.log(`取消 t${cut}、t${fire} 齐射：${x.status} ${x.score} 分（${signed(x.score - base.score)}），受击 ${x.hits}，四锁 ${x.fours.length}`)
    }
    console.log(`能形成双目标四锁的抬指 tick：${good.length ? `t${good[0]}–${good.at(-1)}（${good.length} 个）` : '无'}`)
  } else {
    console.error('用法：npx tsx tools/sim/m106-review.ts <frames|tiers|ships|load|score|hold>，参数见文件头')
    process.exit(2)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
