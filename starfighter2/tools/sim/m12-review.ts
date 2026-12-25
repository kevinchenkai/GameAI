// M1.2 独立复核（Claude Opus 5.6）。只读正式关卡，对照只在本进程内存里，不写文件。
//   npx tsx tools/sim/m12-review.ts verify <回放…>       逐秒哈希、结算、升级时刻
//   npx tsx tools/sim/m12-review.ts cadence <回放…>      现版 / soft / soft 保留射击节奏，三格机体，伤害来源
//   npx tsx tools/sim/m12-review.ts phase <回放…> [--pace now|soft]    5 种射击相位 × 2 种炮管，看受击是不是相位巧合
//   npx tsx tools/sim/m12-review.ts pilots [--pace now,soft,keep] [--runs 24]    熟练到新手代理
//   npx tsx tools/sim/m12-review.ts near <回放…>         合击提示在近身威胁下的收起与误隐藏
//   npx tsx tools/sim/m12-review.ts skip <回放> <tick…>  只取消指定 tick 的发射
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { pathToFileURL } from 'node:url'
import { TICK_HZ, type EntityId, type EntityKind, type InputIntent, type LevelId, type Replay, type SimEvent, type SimInit, type SimSnapshot } from '../../src/contract'
import { createSim, decodeInputs, DEFAULT_TUNING as T, runReplay } from '../../src/sim'
import type { SimImpl } from '../../src/sim/sim'
import { previewSettings } from '../../src/engine/vfx'
import { lockHints } from '../../src/render/lockHints'
import { clearance, CLUMSY, DELAYED, fingerprint, makePilot, type PilotOptions } from './m1-review'
import { FLAGSHIP_ENTRY, withPace, without } from './m11-review'
import { parseArgs } from './common'

type Act = (s: SimSnapshot) => InputIntent
/** now 正式版；soft 提前升级，沿用正式的倒计时重置；keep 同 soft，但保留原有射击节奏。 */
export type Pace = 'now' | 'soft' | 'keep'
export const NOVICE = { delay: 32, speed: 3, noise: 60, every: 18 }

// ---------- 保留射击节奏 ----------

/**
 * 正式规则：升级在 tick T 的末尾结算，把倒计时写成 1、炮管写成 0，于是 T+1 必定首发。
 * 保留节奏：用 T-1 末的倒计时与炮管，按旧等级推算 T 这一 tick 主炮走完后的值，升级后写回去。
 * 于是首发 tick = T + 倒计时，炮管接着交替。只写 player 的两个字段，正式模拟的代码与其余状态不变。
 */
export function carried(timer: number, barrel: number, level: number) {
  const interval = level === 2 ? Math.max(1, T.shotInterval - 1) : T.shotInterval
  return timer - 1 <= 0 ? { timer: interval, barrel: barrel ^ 1 } : { timer: timer - 1, barrel }
}

export interface Damage { tick: number; kind: EntityKind; from: string; owner: string }
export interface Fighter { id: EntityId; kind: EntityKind; spawn: number; first: number; attacks: number; end: number; by: string }
export interface Flight {
  status: string
  tick: number
  score: number
  kills: number
  hits: Damage[]
  upgrades: Array<{ tick: number; kills: number; firstShot: number }>
  /** 升级之外的正常射击 tick，用来看相位。 */
  shots: number[]
  fighters: Fighter[]
  volleys: Array<{ tick: number; cause: string; locks: number; on: string }>
  flagship: { end: number; by: string; fans: number }
  minClear: number
  minTick: number
  hash: number
}

export interface FlyOptions { pace?: Pace; hull?: number; force?: { timer: number; barrel: number } }

export function fly(level: LevelId, source: InputIntent[] | Act, o: FlyOptions = {}): Flight {
  const pace = o.pace ?? 'now'
  return withPace(pace === 'now' ? 'now' : 'soft', () => {
    const init: SimInit = { seed: 1, levelId: level, ...(o.hull ? { tuning: { hullMax: o.hull } } : {}) }
    const sim = createSim(init) as SimImpl, p = sim.world.player
    const out: Flight = {
      status: 'playing', tick: 0, score: 0, kills: 0, hits: [], upgrades: [], shots: [], fighters: [], volleys: [],
      flagship: { end: -1, by: 'alive', fans: 0 }, minClear: Infinity, minTick: -1, hash: 0,
    }
    const seen = new Map<EntityId, { kind: EntityKind; spawn: number; owner: EntityId }>(), fighters = new Map<EntityId, Fighter>()
    const events: SimEvent[] = []
    let ship: EntityId = 0, waiting = false
    const name = (id: EntityId) => { const e = seen.get(id); return e ? `${e.kind}@t${e.spawn}` : '?' }
    while (sim.snapshot.status === 'playing') {
      const i = sim.snapshot.tick
      if (typeof source !== 'function' && i >= source.length) break
      const rank = p.weaponLevel ?? 1, before = carried(p.shotTimer, p.barrel, rank)
      sim.step(typeof source === 'function' ? source(sim.snapshot) : source[i])
      const s = sim.snapshot
      if ((p.weaponLevel ?? 1) !== rank) {
        out.upgrades.push({ tick: s.tick, kills: p.defeated ?? 0, firstShot: -1 })
        waiting = true
        if (pace === 'keep') { p.shotTimer = before.timer; p.barrel = before.barrel }
        if (o.force) { p.shotTimer = o.force.timer; p.barrel = o.force.barrel }
      }
      events.length = 0
      sim.drainEvents(events)
      let fired = false
      for (const e of events) {
        if (e.t === 'spawn') {
          seen.set(e.id, { kind: e.kind, spawn: e.tick, owner: 0 })
          if (e.kind === 'shot') fired = true
          if (['manta', 'pike', 'bastion', 'drone', 'dart'].includes(e.kind)) fighters.set(e.id, { id: e.id, kind: e.kind, spawn: e.tick, first: -1, attacks: 0, end: -1, by: 'alive' })
        }
      }
      for (const e of s.entities) {
        const known = seen.get(e.id)
        if (known) known.owner = e.owner
        const f = fighters.get(e.id)
        if (f && f.first < 0 && e.dash?.inTicks === 0) { f.first = s.tick; f.attacks = 1 }
      }
      if (s.tick === FLAGSHIP_ENTRY) ship = [...s.entities].reverse().find(e => e.kind === 'gunship')?.id ?? 0
      if (fired) {
        out.shots.push(s.tick)
        if (waiting && s.tick > out.upgrades[out.upgrades.length - 1].tick) { out.upgrades[out.upgrades.length - 1].firstShot = s.tick; waiting = false }
      }
      for (const e of events) {
        if (e.t === 'playerHit') out.hits.push({ tick: e.tick, kind: seen.get(e.by)!.kind, from: name(e.by), owner: seen.get(e.by)!.owner ? name(seen.get(e.by)!.owner) : '' })
        else if (e.t === 'volley') out.volleys.push({ tick: e.tick, cause: e.cause, locks: e.locks, on: e.hits.map(h => h.kind + h.locks).join(' ') })
        else if (e.t === 'enemyFire') {
          const f = fighters.get(e.id)
          if (f) { f.attacks++; if (f.first < 0) f.first = e.tick }
          if (ship && e.id === ship) out.flagship.fans++
        } else if (e.t === 'kill' || (e.t === 'despawn' && e.reason === 'offscreen')) {
          const by = e.t === 'kill' ? e.by : 'escaped', f = fighters.get(e.id)
          if (f) { f.end = e.tick; f.by = by }
          if (ship && e.id === ship) { out.flagship.end = e.tick; out.flagship.by = by }
        }
      }
      const gap = clearance(s)
      if (gap < out.minClear) { out.minClear = gap; out.minTick = s.tick }
    }
    const s = sim.snapshot
    out.fighters = [...fighters.values()]
    return Object.assign(out, { status: s.status, tick: s.tick, score: s.score, kills: sim.world.kills, hash: sim.hash() })
  })
}

// ---------- 近身提示 ----------

export interface Near {
  tick: number
  /** 去掉场上危险物后，合击提示本应显示的收益。 */
  base: number
  gain: number
  guide: EntityId
  clearNow: boolean
  locks: number
  /** 玩家原地不动，未来 45 tick 内实弹或敌机离机心最近的净距。 */
  forecast: number
  /** 回放实际走位下，未来 45 tick 的最近净距。 */
  actual: number
}

/** 假设玩家不动、危险物匀速，未来 n tick 的最近净距。空心弹与未激活敌机不算。 */
export function forecast(s: SimSnapshot, n = 45): number {
  const { x, y, coreR } = s.player
  let best = Infinity
  for (const e of s.entities) {
    if (!e.harmful || e.band !== 'plane') continue
    const vx = e.x - e.px, vy = e.y - e.py
    for (let k = 0; k <= n; k++) best = Math.min(best, Math.hypot(e.x + vx * k - x, e.y + vy * k - y) - e.radius - coreR)
  }
  return best
}

export function traceNear(level: LevelId, inputs: InputIntent[]): Near[] {
  const sim = createSim({ seed: 1, levelId: level }), live = lockHints(previewSettings('')), bare = lockHints(previewSettings(''))
  const out: Near[] = [], gaps: number[] = []
  for (const input of inputs) {
    if (sim.snapshot.status !== 'playing') break
    sim.step(input)
    const s = sim.snapshot
    live.advance(s)
    bare.advance({ ...s, entities: s.entities.filter(e => !(e.harmful && e.band === 'plane')) })
    gaps.push(clearance(s))
    out.push({ tick: s.tick, base: bare.box?.gain ?? 0, gain: live.box?.gain ?? 0, guide: live.guide, clearNow: live.clearNow, locks: s.player.lockTotal, forecast: forecast(s), actual: Infinity })
  }
  out.forEach((x, i) => { x.actual = Math.min(...gaps.slice(i, i + 45)) })
  return out
}

// ---------- 命令行 ----------

const load = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Replay
const sec = (t: number) => (t / TICK_HZ).toFixed(2)
const mid = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1]
const line = (f: Flight) => `${f.status} t${f.tick} 得分 ${f.score} 击毁 ${f.kills} 受击 ${f.hits.length} 四锁 ${f.volleys.filter(v => v.locks === 4).length} 旗舰 ${f.flagship.by}${f.flagship.end > 0 ? ' t' + f.flagship.end : ''} 开火 ${f.flagship.fans} 轮 最近净距 ${f.minClear.toFixed(2)} @t${f.minTick}`

function main() {
  const { flags, positional } = parseArgs(process.argv.slice(2))
  const [command, ...files] = positional, began = Date.now()
  const runs = typeof flags.runs === 'string' ? Number(flags.runs) : 24
  console.log(`指纹 m1 ${fingerprint('m1')}  m1b ${fingerprint('m1b')}`)
  switch (command) {
    case 'verify':
      for (const file of files) {
        const r = load(file), check = runReplay(r), f = fly(r.init.levelId, check.inputs)
        console.log(`${basename(file)} ${r.init.levelId} 模拟 ${r.sim} 接口 ${r.contract}：哈希 ${r.hashes.length - check.mismatches.length}/${r.hashes.length} 结算${check.finalOk ? '一致' : '不一致'} 警告 ${check.warnings.length} 最终哈希 ${r.final.hash}${f.hash === r.final.hash ? '（本工具复现相同）' : '（本工具不同！）'}`)
        console.log(`  ${line(f)}  升级 ${f.upgrades.map(u => `t${u.tick}=${sec(u.tick)}s（击毁 ${u.kills}，首发 t${u.firstShot}）`).join(' ')}`)
      }
      break
    case 'cadence':
      for (const file of files) {
        const r = load(file), inputs = decodeInputs(r.inputs)
        console.log(`\n${basename(file)}（固定输入，三格机体）`)
        const all = (['now', 'soft', 'keep'] as const).map(pace => ({ pace, f: fly(r.init.levelId, inputs, { pace }) }))
        for (const { pace, f } of all) {
          console.log(`  [${pace}] ${line(f)}`)
          console.log(`    升级 ${f.upgrades.map(u => `t${u.tick}（${sec(u.tick)}s，击毁 ${u.kills}）→首发 t${u.firstShot}`).join('  ')}`)
          for (const h of f.hits) console.log(`    受击 t${h.tick} 来自 ${h.from}${h.owner ? ' ← ' + h.owner : ''}`)
        }
        // 任一版本里打中过玩家的敌机，看它在三个版本里何时出手、何时被击毁。
        const culprits = new Set(all.flatMap(({ f }) => f.hits.map(h => h.owner || h.from)))
        for (const key of culprits) {
          const row = all.map(({ pace, f }) => {
            const e = f.fighters.find(x => `${x.kind}@t${x.spawn}` === key)
            return e && `${pace} 出手 ${e.first < 0 ? '无' : 't' + e.first} 结束 t${e.end} ${e.by}`
          }).filter(Boolean)
          if (row.length) console.log(`    ${key}：${row.join(' | ')}`)
        }
      }
      break
    case 'phase': {
      const pace = (typeof flags.pace === 'string' ? flags.pace : 'soft') as Pace
      for (const file of files) {
        const r = load(file), inputs = decodeInputs(r.inputs)
        console.log(`\n${basename(file)}：${pace} 升级表，每次升级后把倒计时、炮管强制成给定值`)
        for (const barrel of [0, 1]) for (let timer = 1; timer <= 5; timer++) {
          const f = fly(r.init.levelId, inputs, { pace, force: { timer, barrel } })
          console.log(`  倒计时 ${timer} 炮管 ${barrel}：${f.status} t${f.tick} 受击 ${f.hits.map(h => `t${h.tick} ${h.from}${h.owner ? '←' + h.owner : ''}`).join('，') || '无'} 得分 ${f.score}`)
        }
      }
      break
    }
    case 'pilots':
      for (const pace of (typeof flags.pace === 'string' ? flags.pace.split(',') : ['now', 'soft', 'keep']) as Pace[]) {
        console.log(`\n== ${pace} ==`)
        for (const [label, limits, n] of [['熟练', {}, 1], ['延迟', DELAYED, runs], ['吃力', CLUMSY, runs], ['新手', NOVICE, runs]] as Array<[string, Partial<PilotOptions>, number]>) {
          for (const style of ['gun', 'snap', 'hold'] as const) {
            const all = Array.from({ length: n }, (_, i) => fly('m1b', makePilot({ style, ...limits, seed: i + 1 }).act, { pace }))
            const mean = (f: (x: Flight) => number) => all.reduce((a, x) => a + f(x), 0) / n
            const wins = all.filter(x => x.status === 'won')
            console.log(`  ${label} ${style.padEnd(4)} 升级 ${[0, 1, 2].map(k => { const t = all.map(x => x.upgrades[k]?.tick).filter((v): v is number => v !== undefined); return t.length ? sec(mid(t)) : '—' }).join('/')} 通关 ${wins.length}/${n} 受击 ${mean(x => x.hits.length).toFixed(2)} 得分 ${mean(x => x.score).toFixed(0)} 击毁 ${mean(x => x.kills).toFixed(0)} 四锁 ${mean(x => x.volleys.filter(v => v.locks === 4).length).toFixed(1)} 旗舰 ${wins.length ? sec(mid(wins.map(x => (x.flagship.end < 0 ? 10800 : x.flagship.end) - FLAGSHIP_ENTRY))) + 's 开火 ' + (wins.reduce((a, x) => a + x.flagship.fans, 0) / wins.length).toFixed(1) : '—'}`)
          }
        }
      }
      break
    case 'near':
      for (const file of files) {
        const r = load(file), list = traceNear(r.init.levelId, decodeInputs(r.inputs))
        const hidden = list.filter(x => x.base > 0 && !x.gain && !x.clearNow)
        console.log(`\n${basename(file)} 合击条件成立 ${list.filter(x => x.base > 0 && !x.clearNow).length} tick，显示 ${list.filter(x => x.gain > 0).length}，收起 ${hidden.length}`)
        console.log(`  收起时：静止推演净距 <24 px ${hidden.filter(x => x.forecast < 24).length}，≥24 px ${hidden.filter(x => x.forecast >= 24).length}；其中实际走位也 ≥24 px ${hidden.filter(x => x.forecast >= 24 && x.actual >= 24).length}`)
        const risky = list.filter(x => x.gain > 0 && x.forecast < 12)
        console.log(`  仍显示但静止推演净距 <12 px：${risky.length} tick`)
        for (const [name, set] of [['收起', hidden], ['漏收', risky]] as const) {
          let from = -9, last = -9, low = Infinity, act = Infinity
          const flush = () => { if (from > 0) console.log(`    ${name} t${from}–${last}（${last - from + 1} tick） 静止推演最近 ${low.toFixed(1)} 实际最近 ${act.toFixed(1)}`) }
          for (const x of set) { if (x.tick > last + 1) { flush(); from = x.tick; low = act = Infinity } last = x.tick; low = Math.min(low, x.forecast); act = Math.min(act, x.actual) }
          flush()
        }
      }
      break
    case 'skip': {
      const [file, ...ticks] = files, r = load(file), inputs = decodeInputs(r.inputs), cut = without(inputs, ticks.map(Number))
      for (const [name, list] of [['原输入', inputs], [`取消 ${ticks.map(t => 't' + t).join('、')}`, cut]] as const) {
        const f = fly(r.init.levelId, list)
        console.log(`[${name}] ${line(f)}`)
        for (const h of f.hits) console.log(`  受击 t${h.tick} 来自 ${h.from} ← ${h.owner}`)
        console.log(`  首个取消点前后的齐射 ${f.volleys.filter(v => v.tick > Number(ticks[0]) - 60 && v.tick < Number(ticks[0]) + 200).map(v => `t${v.tick} ${v.cause} ${v.on}`).join('；')}`)
      }
      break
    }
    default:
      console.error('用法：npx tsx tools/sim/m12-review.ts <verify|cadence|phase|pilots|near|skip>，参数见文件头')
      process.exit(2)
  }
  console.log(`\n耗时 ${((Date.now() - began) / 1000).toFixed(1)}s`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
