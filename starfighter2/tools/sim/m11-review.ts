// M1.1 独立复核（Claude Opus 5.6）。只读正式关卡，对照只在本进程内存里，不写文件。
//   npx tsx tools/sim/m11-review.ts replay <回放.json>    A 校验；同一输入解码后在 B 重新录制；只删一次发射
//   npx tsx tools/sim/m11-review.ts flagship              B 旗舰的拆核组合、超时、主炮击毁、撤离
//   npx tsx tools/sim/m11-review.ts hints [回放…]         提示逐 tick 核对：关键 tick、合击可达性、撤离与击毁后的状态
//   npx tsx tools/sim/m11-review.ts hold <回放.json>      逐次齐射：现在放，还是沿原轨迹保锁
//   npx tsx tools/sim/m11-review.ts rules [--runs 24]     三种放锁规则在不同代理上的得分、受击、旗舰时长
//   npx tsx tools/sim/m11-review.ts upgrade [M0 或 M1 回放…] [--only now,kills,early,pace,soft] [--runs 12]
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { pathToFileURL } from 'node:url'
import { TICK_HZ, type EntityId, type InputIntent, type Replay, type SimEvent, type SimSnapshot } from '../../src/contract'
import { createRecorder, createSim, decodeInputs, DEFAULT_TUNING as T, runReplay, UPGRADES } from '../../src/sim'
import { clearance, CLUMSY, DELAYED, fingerprint, makePilot, type PilotOptions } from './m1-review'
import { previewSettings } from '../../src/engine/vfx'
import { lockHints } from '../../src/render/lockHints'
import { flagshipPrompt } from '../../src/ui/flagship'
import { parseArgs } from './common'

export const FLAGSHIP_ENTRY = 159 * TICK_HZ
const A = 'm1' as const, B = 'm1b' as const
type Level = typeof A | typeof B
type Act = (s: SimSnapshot) => InputIntent

// ---------- 录制与逐事件账本 ----------

export interface Shot {
  tick: number
  cause: string
  locks: number
  /** 各目标锁数，如 core3 mine1。 */
  on: string
  /** 本次齐射带来的得分、清弹、击毁（同 tick，且只算锁定造成的）。 */
  score: number
  cancels: number
  kills: number
  /** 齐射后旗舰核心血量；不是旗舰则为 null。 */
  core: number | null
}

export interface Run {
  replay: Replay
  shots: Shot[]
  hits: number[]
  minClear: number
  minTick: number
  upgrades: number[]
  /** 旗舰：各轮开火 tick、结束 tick 与原因。 */
  fans: number[]
  end: number
  by: 'lock' | 'shot' | 'escaped' | 'alive'
  kills: number
  score: number
}

/** 在指定关卡重新录制一局。输入可以是解码后的序列，也可以是代理。 */
export function record(level: Level, source: InputIntent[] | Act, hull?: number): Run {
  const init = { seed: 1, levelId: level, ...(hull ? { tuning: { hullMax: hull } } : {}) }
  const sim = createSim(init), rec = createRecorder(init, { pilot: 'review:m11' })
  const run: Run = { replay: null as never, shots: [], hits: [], minClear: Infinity, minTick: -1, upgrades: [], fans: [], end: -1, by: 'alive', kills: 0, score: 0 }
  const events: SimEvent[] = []
  let ship: EntityId = 0, core: EntityId = 0, rank = 1
  while (sim.snapshot.status === 'playing') {
    const i = sim.snapshot.tick
    if (typeof source !== 'function' && i >= source.length) break
    rec.step(sim, typeof source === 'function' ? source(sim.snapshot) : source[i])
    const s = sim.snapshot
    events.length = 0
    sim.drainEvents(events)
    if (s.tick === FLAGSHIP_ENTRY) {
      ship = [...s.entities].reverse().find(e => e.kind === 'gunship')?.id ?? 0
      core = s.entities.find(e => e.kind === 'core' && e.parent === ship)?.id ?? 0
    }
    const volley = events.find(e => e.t === 'volley')
    if (volley?.t === 'volley') {
      const shot: Shot = {
        tick: s.tick, cause: volley.cause, locks: volley.locks, on: volley.hits.map(h => h.kind + h.locks).join(' '),
        score: 0, cancels: 0, kills: 0, core: core && volley.hits.some(h => h.id === core) ? s.entities.find(e => e.id === core)?.hp ?? 0 : null,
      }
      for (const e of events) {
        if (e.t === 'kill' && e.by === 'lock') { shot.score += e.score; shot.kills++ }
        else if (e.t === 'coreBreak') shot.score += e.bonus
        else if (e.t === 'cancel') { shot.score += e.score; shot.cancels += e.shards }
      }
      run.shots.push(shot)
    }
    for (const e of events) {
      if (e.t === 'playerHit') run.hits.push(e.tick)
      else if (ship && e.t === 'enemyFire' && e.id === ship) run.fans.push(e.tick)
      else if (ship && e.t === 'kill' && e.id === ship) { run.end = e.tick; run.by = e.by }
      else if (ship && e.t === 'despawn' && e.id === ship && e.reason === 'offscreen') { run.end = e.tick; run.by = 'escaped' }
    }
    const gap = clearance(s)
    if (gap < run.minClear) { run.minClear = gap; run.minTick = s.tick }
    if ((s.player.weaponLevel ?? 1) !== rank) { rank = s.player.weaponLevel!; run.upgrades.push(s.tick) }
  }
  run.replay = rec.finish(sim)
  run.kills = sim.snapshot.player.defeated ?? 0
  run.score = sim.snapshot.score
  return run
}

export const without = (inputs: InputIntent[], ticks: number[]) =>
  inputs.map((x, i) => (ticks.includes(i + 1) ? { ...x, fire: null } : x))

/** 两局逐秒哈希第一次不同的 tick，-1 表示公共部分完全一致。 */
export function firstSplit(a: Replay, b: Replay): number {
  const n = Math.min(a.hashes.length, b.hashes.length)
  for (let i = 0; i < n; i++) if (a.hashes[i] !== b.hashes[i]) return (i + 1) * TICK_HZ
  return -1
}

// ---------- 旗舰脚本 ----------

export interface Step {
  /** 核心上叠到几锁。 */
  locks: number
  /** lift 立即放；wait 移开准星，等满锁或超时自动放。 */
  how?: 'lift' | 'wait'
  /** 从这个 tick 起才去扫核心；在这个 tick 放（恰好该 tick 结算）。 */
  from?: number
  at?: number
}

/** 前 159 秒用熟练代理，之后按 steps 对旗舰核心放锁；全部放完后绕开供能器和舰体，只躲弹。 */
export function flagshipPilot(steps: Step[], opts: { aside?: boolean } = {}): Act {
  const before = makePilot({ style: 'hold' })
  const dodge = makePilot({ style: 'gun' }), pilot = makePilot({ style: 'hold' })
  let next = 0, coreHp = -1
  const steerTo = (s: SimSnapshot, x: number, y: number): InputIntent => {
    // 借用熟练代理的躲避：给它一份只剩危险物的快照，目标换成想去的点。
    const ghost = { ...s.entities[0], id: -1, kind: 'mine' as const, band: 'below' as const, harmful: false, targetable: true, locks: 0, hp: 1, trans: 1, x, y: y - 120, px: x, py: y - 120 }
    return pilot.act({ ...s, entities: [...s.entities.filter(e => e.band === 'plane'), ghost] })
  }
  return s => {
    if (s.tick < FLAGSHIP_ENTRY) return before.act(s)
    const ship = s.entities.find(e => e.kind === 'gunship' && e.hpMax === 288)
    const core = ship && s.entities.find(e => e.kind === 'core' && e.parent === ship.id)
    if (!core) return dodge.act(s)
    if (coreHp >= 0 && core.hp < coreHp) next++
    coreHp = core.hp
    const step = steps[next]
    if (!step) return opts.aside ? steerTo(s, 436, 640) : dodge.act(s)
    const loaded = core.locks >= Math.min(step.locks, core.hp)
    if (loaded && step.how !== 'wait' && s.tick + 1 >= (step.at ?? 0)) {
      return { ...steerTo(s, core.x, core.y + 120), pointerDown: false, fire: 'lift' }
    }
    // 已叠够或还没到开始时刻：准星离开供能器，但人留在附近。
    if (loaded || s.tick < (step.from ?? 0)) return steerTo(s, core.x < 240 ? core.x + 110 : core.x - 110, core.y + 160)
    return steerTo(s, core.x, core.y + 120)
  }
}

export const SCRIPTS: Record<string, { steps: Step[]; aside?: boolean }> = {
  '4+4 立即放': { steps: [{ locks: 4 }, { locks: 4 }] },
  '4+4 满锁超时': { steps: [{ locks: 4, how: 'wait' }, { locks: 4, how: 'wait' }] },
  '3+4+1': { steps: [{ locks: 3 }, { locks: 4 }, { locks: 1 }] },
  '4+3+1': { steps: [{ locks: 4 }, { locks: 3 }, { locks: 1 }] },
  '3+3+2': { steps: [{ locks: 3 }, { locks: 3 }, { locks: 2 }] },
  '2+2+2+2': { steps: [{ locks: 2 }, { locks: 2 }, { locks: 2 }, { locks: 2 }] },
  '1×8': { steps: Array.from({ length: 8 }, () => ({ locks: 1 })) },
  '3 锁超时 + 4': { steps: [{ locks: 3, how: 'wait' }, { locks: 4 }, { locks: 1 }] },
  '首轮 4 锁恰在开火 tick': { steps: [{ locks: 4, from: 9640, at: 9689 }, { locks: 4 }] },
  '次轮 4 锁恰在开火 tick': { steps: [{ locks: 4, from: 9650 }, { locks: 4, from: 9740, at: 9803 }] },
  '只放 3 锁，之后主炮': { steps: [{ locks: 3 }] },
  '只放 3 锁，然后绕开': { steps: [{ locks: 3 }], aside: true },
}

const near = (run: Run) => `净距 ${run.minClear.toFixed(1)} @t${run.minTick}`
export function summary(run: Run) {
  const f = run.replay.final
  return `${f.status} t${f.tick} 得分 ${f.stats?.score} 受击 ${run.hits.length}${run.hits.length ? '（t' + run.hits.join('、') + '）' : ''} ${near(run)}`
}
const flag = (run: Run) => run.shots.filter(x => x.core !== null).map(x => `t${x.tick} ${x.cause} ${x.on} → 剩 ${x.core}，+${x.score}，清弹 ${x.cancels}`).join('；')

// ---------- 提示 ----------

export interface Hint {
  tick: number
  locks: number
  gain: number
  clearNow: boolean
  guide: EntityId
  /** 引导目标还差几锁；准星是否还来得及（限位内、滚出可锁区之前）把它补满。 */
  need: number
  reachable: boolean
  /** 旗舰专属提示，没有旗舰时为 null；核心是否还在准星能碰到的范围内。 */
  prompt: string | null
  coreReachable: boolean
  core: string
}

/** 准星圆心受限位约束，圆半径 40：目标离这个矩形超过 40 px 就不可能再锁。 */
function inReach(e: { x: number; y: number }) {
  const cx = Math.max(T.boundsLeft, Math.min(T.boundsRight, e.x))
  const cy = Math.max(T.boundsTop - T.reticleOffset, Math.min(T.boundsBottom - T.reticleOffset, e.y))
  return Math.hypot(e.x - cx, e.y - cy) <= T.reticleRadius
}

export function hintOf(s: SimSnapshot, hints: ReturnType<typeof lockHints>): Hint {
  const target = s.entities.find(e => e.id === hints.guide), core = s.entities.find(e => e.flagship)
  const need = target ? target.hp - target.locks : 0
  const drift = target && !target.parent ? T.scrollBelow * need * T.lockTicks : 0
  return {
    tick: s.tick, locks: s.player.lockTotal, gain: hints.box?.gain ?? 0, clearNow: hints.clearNow, guide: hints.guide, need,
    reachable: !target || inReach({ x: target.x, y: target.y + drift }),
    prompt: core ? flagshipPrompt(s, core, true) : null, coreReachable: !core || inReach(core),
    core: core ? `${core.hp}/${core.lockHp} 锁${core.locks} x${core.x.toFixed(0)}` : '',
  }
}

export function traceHints(replay: Replay): Hint[] {
  const hints = lockHints(previewSettings('')), out: Hint[] = []
  runReplay(replay, { onStep(sim) { hints.advance(sim.snapshot); out.push(hintOf(sim.snapshot, hints)) } })
  return out
}

function hintsCommand(files: string[]) {
  const phases = (list: Hint[], from: number) => {
    let last: string | null | undefined
    for (const h of list) if (h.tick >= from && h.prompt !== last) { last = h.prompt; console.log(`    t${h.tick} ${h.core.padEnd(16)} ${h.prompt === null ? '（无旗舰）' : h.prompt || '（交还默认提示）'}${h.coreReachable ? '' : '  ← 核心已锁不到'}`) }
  }
  for (const file of files) {
    const run = record(B, decodeInputs(load(file).inputs), 99), list = traceHints(run.replay)
    const shown = list.filter(h => h.gain > 0), bad = shown.filter(h => !h.reachable)
    console.log(`\n${basename(file)} 合击提示 ${shown.length} tick，其中目标已来不及锁满 ${bad.length}${bad.length ? `（t${bad[0].tick}–t${bad[bad.length - 1].tick}）` : ''}`)
    for (const shot of run.shots) {
      const i = shot.tick - 2
      if (i < 0 || !(list[i].gain > 0 || list[i].clearNow || list[i].guide >= 0)) continue
      let gained = 0, clear = 0
      while (list[i - gained]?.gain > 0) gained++
      while (list[i - clear]?.clearNow) clear++
      console.log(`  t${shot.tick} ${shot.cause} ${shot.on}：前一 tick 合击 +${list[i].gain}（已持续 ${gained}） 清弹优先 ${list[i].clearNow ? `是（${clear}）` : '否'} 引导 ${list[i].guide >= 0 ? '有' : '无'}`)
    }
    if (run.replay.ticks > FLAGSHIP_ENTRY) phases(list, FLAGSHIP_ENTRY)
  }
  for (const [name, { steps, aside }] of Object.entries(SCRIPTS).filter(([n]) => n.startsWith('只放') || n === '3+4+1')) {
    const run = record(B, flagshipPilot(steps, { aside })), list = traceHints(run.replay)
    const lost = list.filter(h => h.prompt && !h.coreReachable)
    console.log(`\n[${name}] 旗舰 ${run.by} t${run.end}；核心已锁不到却仍有提示 ${lost.length} tick${lost.length ? `（t${lost[0].tick}–t${lost[lost.length - 1].tick}）` : ''}`)
    phases(list, 9600)
  }
}

// ---------- 放锁规则 ----------

/** now：能击毁就放。full：只在四锁时放，否则等超时。read：能清弹、或附近没有下一个目标就放，否则凑四锁。 */
export type Rule = 'now' | 'full' | 'read'
export function shouldFire(rule: Rule, s: SimSnapshot, reach = 200): boolean {
  const p = s.player
  if (!p.lockTotal) return false
  if (p.lockTotal >= p.lockCap) return true
  if (rule === 'full') return false
  const lethal = s.entities.filter(e => e.locks > 0 && e.locks >= e.hp)
  if (!lethal.length || rule === 'now') return lethal.length > 0
  for (const e of lethal) {
    if (e.kind !== 'core') continue
    const ship = s.entities.find(o => o.id === e.parent)
    if (s.entities.some(o => o.kind === 'bullet' && o.owner === e.parent) || (ship && ship.fireIn >= 0 && ship.fireIn <= 30)) return true
  }
  return !s.entities.some(e => e.targetable && e.locks < e.hp && e.y > 20 && e.y < 540 && Math.hypot(e.x - p.reticle.x, e.y - p.reticle.y) < reach)
}

export function rulePilot(rule: Rule, limits: Partial<PilotOptions> = {}): Act {
  const pilot = makePilot({ style: 'hold', ...limits })
  return s => {
    const input = pilot.act(s)
    return shouldFire(rule, s) ? { ...input, pointerDown: false, fire: 'lift' } : input
  }
}

// ---------- 升级节奏 ----------

type Gate = { earliest: number; guaranteed: number; kills: number }
export const PACES: Record<string, Gate[]> = {
  now: [{ earliest: 30, guaranteed: 45, kills: 12 }, { earliest: 75, guaranteed: 90, kills: 28 }, { earliest: 120, guaranteed: 135, kills: 55 }],
  kills: [{ earliest: 30, guaranteed: 45, kills: 24 }, { earliest: 75, guaranteed: 90, kills: 50 }, { earliest: 120, guaranteed: 135, kills: 84 }],
  early: [{ earliest: 20, guaranteed: 45, kills: 12 }, { earliest: 60, guaranteed: 90, kills: 28 }, { earliest: 100, guaranteed: 135, kills: 55 }],
  pace: [{ earliest: 20, guaranteed: 45, kills: 20 }, { earliest: 60, guaranteed: 90, kills: 42 }, { earliest: 100, guaranteed: 135, kills: 76 }],
  soft: [{ earliest: 20, guaranteed: 35, kills: 20 }, { earliest: 60, guaranteed: 80, kills: 42 }, { earliest: 100, guaranteed: 125, kills: 76 }],
}

/** 在 fn 执行期间替换升级表，之后一定还原。 */
export function withPace<R>(name: string, fn: () => R): R {
  const table = UPGRADES as unknown as Gate[], saved = table.map(x => ({ ...x }))
  PACES[name].forEach((g, i) => Object.assign(table[i], g))
  try { return fn() } finally { saved.forEach((g, i) => Object.assign(table[i], g)) }
}

// ---------- 命令行 ----------

const load = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Replay
const mid = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1]
const sec = (t: number) => (t / TICK_HZ).toFixed(0)

function replayCommand(file: string) {
  const replay = load(file), check = runReplay(replay)
  console.log(`A 原回放 ${check.ok ? '一致' : '不一致'}：哈希 ${replay.hashes.length - check.mismatches.length}/${replay.hashes.length}，警告 ${check.warnings.length}`)
  const forged = runReplay({ ...replay, init: { ...replay.init, levelId: B } })
  console.log(`直接改标成 B：${forged.ok ? '竟然通过' : '被拒绝'}，首个不同哈希 t${forged.mismatches[0]?.tick}，警告 ${forged.warnings.join('；')}`)
  const inputs = check.inputs
  const show = (name: string, run: Run) => {
    const again = runReplay(run.replay)
    console.log(`\n[${name}] ${summary(run)}  四锁 ${run.shots.filter(x => x.locks === 4).length}  自校验 ${again.ok ? '通过' : '失败'}`)
    console.log(`  旗舰 ${run.by} t${run.end}，开火 ${run.fans.map(t => 't' + t).join('、')}\n  ${flag(run)}`)
    return run
  }
  const a = show('A 重新录制', record(A, inputs)), b = show('B 同一输入', record(B, inputs))
  console.log(`  A、B 逐秒哈希首次不同：t${firstSplit(a.replay, b.replay)}`)
  show('B 只删 t9651 发射', record(B, without(inputs, [9651])))
}

function holdCommand(file: string) {
  const inputs = decodeInputs(load(file).inputs)
  for (const level of [A, B]) {
    const base = record(level, inputs, 99)
    console.log(`\n${level} 基线（99 格机体，保证飞完）${summary(base)}`)
    for (const shot of base.shots.filter(x => x.cause === 'lift')) {
      const kept = record(level, without(inputs, [shot.tick]), 99)
      const next = kept.shots.find(x => x.tick > shot.tick)
      const local = (r: Run) => r.hits.filter(t => t >= shot.tick && t < shot.tick + 600).length
      console.log(`  t${shot.tick} 现在放 ${shot.on} +${shot.score} 清${shot.cancels}${shot.core === null ? '' : ` 剩${shot.core}`} | 保锁 → t${next?.tick}（+${next ? next.tick - shot.tick : '—'}）${next?.cause} ${next?.on} +${next?.score} 清${next?.cancels}${next?.core == null ? '' : ` 剩${next.core}`} | 全局 ${(kept.replay.final.stats!.score - base.replay.final.stats!.score)} 分，10 秒内受击 ${local(base)}→${local(kept)}，全局最近 ${base.minClear.toFixed(1)}→${kept.minClear.toFixed(1)} @t${kept.minTick}`)
    }
  }
}

function rulesCommand(runs: number) {
  for (const [name, limits, n] of [['正常', {}, 1], ['延迟', DELAYED, runs], ['吃力', CLUMSY, runs]] as const) for (const rule of ['now', 'full', 'read'] as const) {
    const all = Array.from({ length: n }, (_, i) => record(B, rulePilot(rule, { ...limits, seed: i + 1 }), 99))
    const mean = (f: (r: Run) => number) => all.reduce((a, r) => a + f(r), 0) / n
    console.log(`${name} ${rule.padEnd(4)} 得分 ${mean(r => r.replay.final.stats!.score).toFixed(0)} 四锁 ${mean(r => r.shots.filter(x => x.locks === 4).length).toFixed(1)} 受击 ${mean(r => r.hits.length).toFixed(2)} 清弹 ${mean(r => r.replay.final.stats!.cancels).toFixed(0)} 旗舰 ${(mid(all.map(r => (r.end < 0 ? 10800 : r.end) - FLAGSHIP_ENTRY)) / TICK_HZ).toFixed(1)}s 开火 ${mean(r => r.fans.length).toFixed(1)} 轮`)
  }
}

function upgradeCommand(files: string[], names: string[], runs: number) {
  const humans = files.map(f => ({ name: basename(f, '.json').replace(/^sf2-/, ''), inputs: decodeInputs(load(f).inputs) }))
  for (const name of names) withPace(name, () => {
    console.log(`\n== ${name} == ${PACES[name].map(g => `${g.earliest}/${g.guaranteed}s ${g.kills}杀`).join('  ')}  指纹 ${fingerprint(B)}`)
    const row = (label: string, all: Run[]) => {
      const at = [0, 1, 2].map(i => all.map(r => r.upgrades[i]).filter(t => t !== undefined))
      console.log(`  ${label.padEnd(12)} ${at.map(list => (list.length ? `${sec(mid(list))}（${sec(Math.min(...list))}–${sec(Math.max(...list))}）` : '—').padEnd(16)).join('')} 受击 ${(all.reduce((n, r) => n + r.hits.length, 0) / all.length).toFixed(2)} 击毁 ${(all.reduce((n, r) => n + r.kills, 0) / all.length).toFixed(0)} 得分 ${(all.reduce((n, r) => n + r.score, 0) / all.length).toFixed(0)}`)
    }
    for (const h of humans) row('真人 ' + h.name, [record(B, h.inputs, 99)])
    for (const [label, limits, n] of [['正常', {}, 1], ['延迟', DELAYED, runs], ['吃力', CLUMSY, runs]] as const) for (const style of ['gun', 'snap', 'hold'] as const) {
      row(`${label} ${style}`, Array.from({ length: n }, (_, i) => {
        // gun 从不瞄准地面目标，也不抬指；路过碰巧叠上的锁交给超时。
        return record(B, makePilot({ ...limits, style, seed: i + 1 }).act, 99)
      }))
    }
  })
}

function main() {
  const { flags, positional } = parseArgs(process.argv.slice(2))
  const runs = typeof flags.runs === 'string' ? Number(flags.runs) : 0
  const began = Date.now(), [command, ...files] = positional
  console.log(`指纹 ${A} ${fingerprint(A)}  ${B} ${fingerprint(B)}`)
  switch (command) {
    case 'replay': replayCommand(files[0]); break
    case 'flagship':
      for (const [name, { steps, aside }] of Object.entries(SCRIPTS)) {
        const run = record(B, flagshipPilot(steps, { aside }))
        console.log(`\n[${name}] ${summary(run)}\n  旗舰 ${run.by} t${run.end}（入场后 ${((run.end - FLAGSHIP_ENTRY) / TICK_HZ).toFixed(1)}s），开火 ${run.fans.length} 轮\n  ${flag(run)}`)
      }
      break
    case 'hints': hintsCommand(files); break
    case 'hold': holdCommand(files[0]); break
    case 'rules': rulesCommand(runs || 24); break
    case 'upgrade': upgradeCommand(files, typeof flags.only === 'string' ? flags.only.split(',') : Object.keys(PACES), runs || 12); break
    default:
      console.error('用法：npx tsx tools/sim/m11-review.ts <replay|flagship|hints|hold|rules|upgrade>，参数见文件头')
      process.exit(2)
  }
  console.log(`\n耗时 ${((Date.now() - began) / 1000).toFixed(1)}s`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
