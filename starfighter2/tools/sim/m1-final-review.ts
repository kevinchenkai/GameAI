// M1 最终工程复核（Claude Opus 5.6）。只读，不写文件；对照只在本进程内存里。
//   npx tsx tools/sim/m1-final-review.ts compat [回放…]     全部回放逐秒哈希与结算，缺省检查仓库内与本机的所有回放
//   npx tsx tools/sim/m1-final-review.ts cadence <回放…>    帧节奏：基准周期、晚到次数、净缺帧
//   npx tsx tools/sim/m1-final-review.ts spikes <回放…>     击毁后 30 tick 的晚到间隔与补偿
//   npx tsx tools/sim/m1-final-review.ts quality            自动画质在稳定 30 FPS 与真实过载下的表现
//   npx tsx tools/sim/m1-final-review.ts cuts <回放>        逐次单独取消发射
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { LevelId, Replay } from '../../src/contract'
import { decodeInputs, runReplay } from '../../src/sim'
import { StepClock } from '../../src/engine/clock'
import { Quality, type Tier } from '../../src/engine/quality'
import { lockerBot, shooterBot } from './bots'
import { runBot } from './common'
import { tally } from './m106-review'
import { without } from './m11-review'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))

// ---------- 帧节奏 ----------

export interface Cadence { period: number; count: number; steady: number; late: number; missed: number }
/** 周期取中位数 ±10% 内的均值，因此 30 Hz 与 91 Hz 都用自己的节奏衡量，不套 60 Hz 的阈值。 */
export function cadence(intervals: number[]): Cadence {
  const sorted = [...intervals].sort((a, b) => a - b), mid = sorted[sorted.length >> 1]
  const near = intervals.filter(ms => Math.abs(ms - mid) <= mid * 0.1)
  const mean = near.reduce((a, b) => a + b, 0) / near.length
  // 计时只有 1 ms 精度，接近 60 Hz 整数倍时取整，避免误差累积成假的缺帧。
  const beats = Math.round(mean * 60 / 1000), snapped = beats * 1000 / 60
  const period = beats && Math.abs(mean - snapped) < snapped * 0.01 ? snapped : mean
  return {
    period, count: intervals.length,
    steady: intervals.filter(ms => Math.abs(ms - period) <= period * 0.2).length / intervals.length,
    late: intervals.filter(isLate(period)).length,
    missed: intervals.reduce((a, b) => a + b, 0) / period - intervals.length,
  }
}
export const isLate = (period: number) => (ms: number) => ms >= period * 1.4

/** 垂直同步下，每帧工作量 work 毫秒会占满整数个刷新周期。 */
export const vsync = (work: number, refresh = 1000 / 60) => Math.max(1, Math.ceil(work / refresh - 1e-9)) * refresh

// ---------- 固定输入 ----------

/** 机器人整局的最终哈希。M1 真机回放不入库，这组值让仓库自身也能发现规则漂移。 */
export const GOLDEN: Array<{ level: LevelId; bot: 'locker' | 'shooter'; score: number; hash: number }> = [
  { level: 'm0', bot: 'locker', score: 4370, hash: 2469502220 },
  { level: 'm0', bot: 'shooter', score: 1850, hash: 3551656941 },
  { level: 'm1', bot: 'locker', score: 20230, hash: 386898702 },
  { level: 'm1', bot: 'shooter', score: 14950, hash: 3587636522 },
  { level: 'm1b', bot: 'locker', score: 20300, hash: 2775396590 },
  { level: 'm1b', bot: 'shooter', score: 14950, hash: 3587636522 },
]
export const golden = (g: { level: LevelId; bot: 'locker' | 'shooter' }) =>
  runBot(g.bot === 'locker' ? lockerBot(true) : shooterBot(), { seed: 1, levelId: g.level }).replay

// ---------- 命令行 ----------

interface Detail { tick: number; tier: Tier; updateMs: number; drawMs: number; hudMs: number; intervalMs: number | null }
interface Diagnostics {
  frames: {
    details?: Detail[]
    transitions: Array<{ kind: string; tick: number; intervalMs: number | null }>
    all: { count: number; fps: number }
    tiers: { low: number; medium: number; high: number }
  }
}
const load = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Replay & { diagnostics?: Diagnostics }
const pct = (n: number) => (n * 100).toFixed(1) + '%'
function walk(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : name.endsWith('.json') ? [path] : []
  })
}

function compat(files: string[]) {
  const list = files.length ? files : ['docs/replay', 'public/replays', 'tests/fixtures/replays'].flatMap(d => walk(join(ROOT, d)))
  const groups = new Map<string, { n: number; ok: number; hashes: number }>()
  for (const file of list) {
    const r = load(file)
    if (r.format !== 'sf2-replay') continue
    const check = runReplay(r), good = check.ok && check.finalOk && !check.mismatches.length && !check.warnings.length
    const key = `${relative(ROOT, file).split('/').slice(0, 2).join('/')} ${r.init.levelId} 模拟 ${r.sim} 接口 ${r.contract}`
    const g = groups.get(key) ?? { n: 0, ok: 0, hashes: 0 }
    g.n++
    g.ok += Number(good)
    g.hashes += r.hashes.length
    groups.set(key, g)
    if (!good) console.log(`不一致：${relative(ROOT, file)} ${[...check.errors, ...check.warnings].join('；')}`)
  }
  for (const [key, g] of groups) console.log(`${key}：${g.ok}/${g.n} 份一致，${g.hashes} 个逐秒哈希`)
  for (const g of GOLDEN) {
    const r = golden(g)
    console.log(`机器人 ${g.level} ${g.bot}：${r.final.status} ${r.final.stats!.score} 分，哈希 ${r.final.hash} ${r.final.hash === g.hash ? '与基准一致' : '与基准不同！'}`)
  }
}

function spikes(file: string) {
  const r = load(file), f = r.diagnostics?.frames, details = f?.details
  if (!f || !details) return console.log(`${file} 没有逐帧明细`)
  const known = details.filter(d => d.intervalMs !== null), c = cadence(known.map(d => d.intervalMs!)), late = isLate(c.period)
  console.log(`\n${relative(ROOT, file)} 周期 ${c.period.toFixed(2)} ms，明细 ${details.length} 条，空值 ${details.length - known.length}`)
  let hits = 0, total = 0
  for (const t of f.transitions.filter(x => x.kind === 'gunship')) {
    const rows = details.filter(d => d.tick >= t.tick && d.tick <= t.tick + 30 && d.intervalMs !== null), own = rows.map(d => d.intervalMs!)
    const marks = rows.filter(d => late(d.intervalMs!)).map(d => {
      const i = details.indexOf(d), next = details.slice(i + 1, i + 4).map(x => x.intervalMs ?? 0)
      // 晚到量之后几拍补回多少：为 0 表示完全补上。
      const left = [d.intervalMs!, ...next].reduce((a, b) => a + b, 0) - 4 * c.period
      return `T+${d.tick - t.tick} ${d.intervalMs} ms（晚 ${(d.intervalMs! - c.period).toFixed(0)}，CPU ${(d.updateMs + d.drawMs + d.hudMs).toFixed(0)}，后三拍 ${next.join('/')}，余 ${left.toFixed(0)}）`
    })
    hits += marks.length
    total += rows.length
    console.log(`  T=${t.tick} 首帧 t${rows[0].tick} ${own[0]} ms（transition ${t.intervalMs}）；${own.length} 帧，净缺 ${(own.reduce((a, b) => a + b, 0) / c.period - own.length).toFixed(2)}；${marks.join('；') || '无晚到'}`)
  }
  const cpu = known.map(d => d.updateMs + d.drawMs + d.hudMs).sort((a, b) => a - b)
  console.log(`  晚到 ${hits}/${total}；CPU 合计中位 ${cpu[cpu.length >> 1]} 最大 ${cpu.at(-1)} ms`)
}

/**
 * 每帧耗时按当前画质给出：ms 为显示间隔，submit 为主线程提交耗时。
 * GPU 过载时主线程不等 GPU，所以 submit 仍然很小。
 */
export type Load = (tier: Tier, tick: number) => { ms: number; submit: number }
export const LOADS: Record<string, Load> = {
  '系统限 30，负载很轻': () => ({ ms: 1000 / 30, submit: 2 }),
  'GPU 过载，低档可到 60': tier => ({ ms: vsync(tier ? 25 : 12), submit: 2 }),
  'CPU 过载，低档可到 60': tier => ({ ms: vsync(tier ? 25 : 12), submit: tier ? 25 : 12 }),
  '前 30 秒限 30，之后恢复 60': (_, tick) => ({ ms: tick < 1800 ? 1000 / 30 : 1000 / 60, submit: 2 }),
  '限 30，第 30 秒起过载到 20 FPS': (_, tick) => ({ ms: tick < 1800 ? 1000 / 30 : 50, submit: 2 }),
  '第 30 秒才开启限 30': (_, tick) => ({ ms: tick < 1800 ? 1000 / 60 : 1000 / 30, submit: 2 }),
  '高刷屏被限到 60': () => ({ ms: 1000 / 60, submit: 2 }),
}
/** 按 main.ts 的顺序驱动真实的 Quality 与 StepClock。withSubmit 为 false 时等同没有 30 FPS 识别的旧规则。 */
export function simulate(load: Load, seconds = 180, withSubmit = true) {
  const quality = new Quality(), clock = new StepClock(), gaps: number[] = []
  let tick = 0, now = 0, last: ReturnType<Load> | undefined
  while (tick < seconds * 60) {
    if (last) {
      now += last.ms
      gaps.push(last.ms)
      quality.sample(last.ms, tick, withSubmit ? last.submit : undefined)
    }
    clock.advance(now, () => { tick++ })
    last = load(quality.tier, tick)
  }
  return { changes: quality.changes, pacing: quality.pacing, gaps, tier: quality.tier, fps: (1000 * gaps.length) / now }
}

function cuts(file: string) {
  const r = load(file), inputs = decodeInputs(r.inputs), base = tally(r.init.levelId, inputs)
  const fires = inputs.flatMap((x, i) => (x.fire ? [i + 1] : []))
  console.log(`${relative(ROOT, file)} 原局 ${base.score} 分，抬指 ${fires.length} 次，四锁 ${base.fours.length}（多目标 ${base.fours.filter(v => v.targets > 1).length}）`)
  for (const t of fires) {
    const x = tally(r.init.levelId, without(inputs, [t]))
    if (x.score !== base.score || x.hits !== base.hits) console.log(`  取消 t${t}：${x.status} ${x.score} 分（${x.score - base.score > 0 ? '+' : ''}${x.score - base.score}），受击 ${x.hits}，四锁 ${x.fours.length}`)
  }
}

function main() {
  const [command, ...rest] = process.argv.slice(2)
  if (command === 'compat') compat(rest)
  else if (command === 'cadence') for (const file of rest) {
    const r = load(file), f = r.diagnostics?.frames
    const list = f?.details?.flatMap(d => (d.intervalMs === null ? [] : [d.intervalMs]))
    if (!f || !list?.length) { console.log(`${relative(ROOT, file)} 没有逐帧明细`); continue }
    const c = cadence(list)
    console.log(`${relative(ROOT, file)} 周期 ${c.period.toFixed(2)} ms，${pct(c.steady)} 落在 ±20%，晚到 ${c.late}/${c.count}；全局 ${f.all.fps} FPS、${f.all.count} 帧，按该周期净缺 ${(r.ticks * 1000 / 60 / c.period - f.all.count).toFixed(1)}；低/中/高 ${f.tiers.low}/${f.tiers.medium}/${f.tiers.high}`)
  }
  else if (command === 'spikes') rest.forEach(spikes)
  else if (command === 'quality') for (const [name, load] of Object.entries(LOADS)) {
    for (const now of [false, true]) {
      const r = simulate(load, 180, now)
      console.log(`${name} [${now ? '新规则' : '旧规则'}] 平均 ${r.fps.toFixed(1)} FPS，结束档位 ${r.tier}；${r.pacing.detectedAt ? `t${r.pacing.detectedAt} 认定限帧${r.pacing.endedAt ? `，t${r.pacing.endedAt} 解除` : ''}；` : ''}换档 ${r.changes.map(c => `t${c.tick} ${c.from}→${c.to}`).join('，') || '无'}`)
    }
  }
  else if (command === 'cuts') rest.forEach(cuts)
  else {
    console.error('用法：npx tsx tools/sim/m1-final-review.ts <compat|cadence|spikes|quality|cuts>，参数见文件头')
    process.exit(2)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
