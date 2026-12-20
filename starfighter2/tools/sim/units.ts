// 用法：npx tsx tools/sim/units.ts [回放.json ...] [--bots] [--json]
// 不给文件时默认跑 M0.5 评审集：八轮脱敏真人、round-08 三份模拟副本（含 hold8）、public 四份回放，以及机器人。
// 只读模拟：统计五类小型模型（drone、dart、turret、mine、core）的同屏数量、组合和三角面，
// 核对无人机和炮台的实际弹体生成点、两艘炮舰供能器的坐标和遮挡窗口，并按 GLB 包围盒检查视觉尺寸与判定半径。
// 不依赖 Three.js：GLB 只解析 JSON 块里访问器的 min/max 和索引数。
import { existsSync, readFileSync } from 'node:fs'
import { CATALOG, runReplay } from '../../src/sim'
import { FIELD_H, FIELD_W, type EntityView, type Replay, type SimEvent } from '../../src/contract'
import { BOTS } from './bots'
import { parseArgs, runBot } from './common'

export const UNIT_KINDS = ['drone', 'dart', 'turret', 'mine', 'core'] as const
export type UnitKind = (typeof UNIT_KINDS)[number]

/** 渲染端每类 InstancedMesh 的容量（src/render/units.ts 里的 16）。超过会丢实例。 */
export const INSTANCE_CAPACITY = 16
/** Codex 回归报告里的单价：炮台支座每座 128 面，炮舰按两种舰型中较高的 16,412 面。 */
export const SUPPORT_TRIANGLES = 128
export const GUNSHIP_TRIANGLES = 16412
/** 第八轮评审 D3 的中档整屏敌方预算。 */
export const MID_BUDGET = 10000
/** 遮挡判定：危险弹的圆（半径 + 暗边 2 px）与供能器判读圈（半径 16）相交即算遮挡。 */
const CORE_MARK_R = 16
const HAZARD_EDGE = 2

export interface GlbUnit { triangles: number; width: number; length: number; height: number }

/** 读取 units GLB：Blender −Y 前导出为 glTF +Z，所以屏幕宽 = x 跨度，屏幕纵向长度 = z 跨度。 */
export function readUnitsGlb(file = 'src/assets/units-v1.glb'): Record<UnitKind, GlbUnit> {
  const b = readFileSync(file)
  const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as {
    nodes: { name?: string; mesh?: number; translation?: number[]; rotation?: number[]; scale?: number[] }[]
    meshes: { primitives: { attributes: { POSITION: number }; indices?: number }[] }[]
    accessors: { count: number; min?: number[]; max?: number[] }[]
  }
  const names: Record<UnitKind, string> = { drone: 'Drone', dart: 'Dart', turret: 'Turret', mine: 'Mine', core: 'Core' }
  const out = {} as Record<UnitKind, GlbUnit>
  for (const kind of UNIT_KINDS) {
    const node = json.nodes.find(n => n.name === names[kind])
    if (!node || node.mesh === undefined) throw Error('GLB 缺少节点 ' + names[kind])
    if (node.translation || node.rotation || node.scale) throw Error('网格节点带变换，包围盒需要另算：' + names[kind])
    let triangles = 0
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
    for (const p of json.meshes[node.mesh].primitives) {
      const pos = json.accessors[p.attributes.POSITION]
      triangles += (p.indices !== undefined ? json.accessors[p.indices].count : pos.count) / 3
      for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], pos.min![i]); hi[i] = Math.max(hi[i], pos.max![i]) }
    }
    out[kind] = { triangles, width: hi[0] - lo[0], length: hi[2] - lo[2], height: hi[1] - lo[1] }
  }
  return out
}

type Counts = Record<UnitKind, number>
const zero = (): Counts => ({ drone: 0, dart: 0, turret: 0, mine: 0, core: 0 })
const combo = (c: Counts) => UNIT_KINDS.filter(k => c[k]).map(k => `${k}×${c[k]}`).join(' + ') || '无'

export interface PeakAt { value: number; tick: number }
export interface MuzzleRecord { tick: number; id: number; dx: number; dy: number; preDx: number; preDy: number; eventDy: number; renderErr: number }
export interface FlakRecord { tick: number; id: number; turret: number; spawnErr: number; hollowMaxErr: number }
export interface CoreRecord {
  ship: number
  core: number
  offset: { dx: number; dy: number; drift: number }
  onScreen: [number, number] | null
  targetable: [number, number] | null
  end: number
  coveredTicks: number
  longestCover: { ticks: number; from: number } | null
}
export interface UnitCensus {
  name: string
  ticks: number
  present: Record<UnitKind, PeakAt>
  visible: Record<UnitKind, PeakAt>
  /** 渲染端绘制快照里全部实体（不剔除屏幕外），所以批次和面数按"在场"算。 */
  presentTotal: PeakAt & { combo: string }
  visibleTotal: PeakAt & { combo: string }
  /** 在场的种类组合（只看有无）及其 tick 数。 */
  combos: { kinds: string; ticks: number; first: number }[]
  batchesPeak: PeakAt
  triangles: { unitsPeak: PeakAt & { combo: string; support: number }; withGunship: PeakAt & { gunships: number; combo: string }; overBudgetTicks: number }
  overCapacity: { kind: UnitKind; tick: number; count: number }[]
  offscreenPresentTicks: number
  muzzle: MuzzleRecord[]
  flak: FlakRecord[]
  cores: CoreRecord[]
}

function onScreen(e: EntityView) {
  const h = CATALOG.kinds[e.kind].visualSize / 2
  return e.x + h > 0 && e.x - h < FIELD_W && e.y + h > 0 && e.y - h < FIELD_H
}

export function censusUnits(replay: Replay, name: string, glb = readUnitsGlb()): UnitCensus {
  const peak = (): Record<UnitKind, PeakAt> => Object.fromEntries(UNIT_KINDS.map(k => [k, { value: 0, tick: 0 }])) as Record<UnitKind, PeakAt>
  const present = peak(), visible = peak()
  const presentTotal = { value: 0, tick: 0, combo: '无' }, visibleTotal = { value: 0, tick: 0, combo: '无' }
  const comboTicks = new Map<string, { ticks: number; first: number }>()
  const batchesPeak = { value: 0, tick: 0 }
  const unitsPeak = { value: 0, tick: 0, combo: '无', support: 0 }
  const withGunship = { value: 0, tick: 0, gunships: 0, combo: '无' }
  let overBudgetTicks = 0, offscreenPresentTicks = 0
  const overCapacity: UnitCensus['overCapacity'] = []
  const muzzle: MuzzleRecord[] = [], flak: FlakRecord[] = []
  const hollow = new Map<number, FlakRecord>()
  const cores = new Map<number, CoreRecord & { ox?: number; oy?: number; run: number; runFrom: number }>()
  let prevIds = new Set<number>()
  const buf: SimEvent[] = []

  runReplay(replay, { onStep(sim) {
    buf.length = 0
    sim.drainEvents(buf)
    const s = sim.snapshot, t = s.tick
    const pc = zero(), vc = zero()
    let gunships = 0
    const byId = new Map<number, EntityView>()
    for (const e of s.entities) {
      byId.set(e.id, e)
      if (e.kind === 'gunship') gunships++
      if (!(UNIT_KINDS as readonly string[]).includes(e.kind)) continue
      const k = e.kind as UnitKind
      pc[k]++
      if (onScreen(e)) vc[k]++
    }
    let pt = 0, vt = 0, batches = 0, tri = 0
    for (const k of UNIT_KINDS) {
      if (pc[k] > present[k].value) present[k] = { value: pc[k], tick: t }
      if (vc[k] > visible[k].value) visible[k] = { value: vc[k], tick: t }
      if (pc[k] > INSTANCE_CAPACITY) overCapacity.push({ kind: k, tick: t, count: pc[k] })
      pt += pc[k]; vt += vc[k]
      if (pc[k]) batches++
      tri += pc[k] * glb[k].triangles
    }
    const support = pc.turret * SUPPORT_TRIANGLES
    if (pt > vt) offscreenPresentTicks++
    if (pt > presentTotal.value) Object.assign(presentTotal, { value: pt, tick: t, combo: combo(pc) })
    if (vt > visibleTotal.value) Object.assign(visibleTotal, { value: vt, tick: t, combo: combo(vc) })
    if (batches > batchesPeak.value) Object.assign(batchesPeak, { value: batches, tick: t })
    if (tri + support > unitsPeak.value) Object.assign(unitsPeak, { value: tri + support, tick: t, combo: combo(pc), support })
    const all = tri + support + gunships * GUNSHIP_TRIANGLES
    if (all > withGunship.value) Object.assign(withGunship, { value: all, tick: t, gunships, combo: combo(pc) })
    if (all > MID_BUDGET) overBudgetTicks++
    const key = UNIT_KINDS.filter(k => pc[k]).join('+') || '无'
    const ct = comboTicks.get(key)
    if (ct) ct.ticks++
    else comboTicks.set(key, { ticks: 1, first: t })

    for (const ev of buf) {
      if (ev.t !== 'enemyFire') continue
      const src = byId.get(ev.id)
      if (!src) continue
      const born = s.entities.filter(e => e.owner === ev.id && !prevIds.has(e.id) && (e.kind === 'bullet' || e.kind === 'flak'))
      if (ev.pattern === 'aimed' && (src.kind === 'drone' || src.kind === 'dart')) {
        for (const b of born) {
          // 渲染端在 alpha ∈ [0,1] 之间插值，弹体和机体各自用 px→x。取三档中最差的偏差。
          let renderErr = 0
          for (const a of [0, 0.5, 1]) {
            const mx = src.px + (src.x - src.px) * a, my = src.py + (src.y - src.py) * a + 10
            const bx = b.px + (b.x - b.px) * a, by = b.py + (b.y - b.py) * a
            renderErr = Math.max(renderErr, Math.hypot(bx - mx, by - my))
          }
          muzzle.push({ tick: t, id: ev.id, dx: b.px - src.x, dy: b.py - src.y, preDx: b.px - src.px, preDy: b.py - src.py, eventDy: b.py - ev.y, renderErr })
        }
      }
      if (ev.pattern === 'flak') {
        for (const f of born) {
          const r: FlakRecord = { tick: t, id: f.id, turret: ev.id, spawnErr: Math.hypot(f.x - src.x, f.y - src.y), hollowMaxErr: 0 }
          flak.push(r)
          hollow.set(f.id, r)
        }
      }
    }
    for (const [fid, r] of hollow) {
      const f = byId.get(fid), tur = byId.get(r.turret)
      if (!f || f.trans >= 1 || !tur) { hollow.delete(fid); continue }
      r.hollowMaxErr = Math.max(r.hollowMaxErr, Math.hypot(f.x - tur.x, f.y - tur.y))
    }

    for (const e of s.entities) {
      if (e.kind !== 'core') continue
      const ship = byId.get(e.parent)
      let c = cores.get(e.id)
      if (!c) {
        c = { ship: e.parent, core: e.id, offset: { dx: 0, dy: 0, drift: 0 }, onScreen: null, targetable: null, end: t, coveredTicks: 0, longestCover: null, run: 0, runFrom: 0 }
        cores.set(e.id, c)
      }
      c.end = t
      if (ship) {
        const dx = e.x - ship.x, dy = e.y - ship.y
        if (c.ox === undefined) { c.ox = dx; c.oy = dy; c.offset = { dx, dy, drift: 0 } }
        c.offset.drift = Math.max(c.offset.drift, Math.hypot(dx - c.ox, dy - c.oy!))
      }
      if (onScreen(e)) c.onScreen = c.onScreen ? [c.onScreen[0], t] : [t, t]
      if (e.targetable) c.targetable = c.targetable ? [c.targetable[0], t] : [t, t]
      const covered = s.entities.some(h => h.harmful && h.band === 'plane' && (h.kind === 'bullet' || h.kind === 'flak')
        && Math.hypot(h.x - e.x, h.y - e.y) < CORE_MARK_R + h.radius + HAZARD_EDGE)
      if (covered && onScreen(e)) {
        c.coveredTicks++
        if (c.run === 0) c.runFrom = t
        c.run++
        if (!c.longestCover || c.run > c.longestCover.ticks) c.longestCover = { ticks: c.run, from: c.runFrom }
      } else c.run = 0
    }
    prevIds = new Set(byId.keys())
  } })
  return {
    name,
    ticks: replay.ticks,
    present, visible, presentTotal, visibleTotal,
    combos: [...comboTicks].map(([kinds, v]) => ({ kinds, ...v })).sort((a, b) => b.ticks - a.ticks),
    batchesPeak,
    triangles: { unitsPeak, withGunship, overBudgetTicks },
    overCapacity, offscreenPresentTicks, muzzle, flak,
    cores: [...cores.values()].map(c => ({ ship: c.ship, core: c.core, offset: c.offset, onScreen: c.onScreen, targetable: c.targetable, end: c.end, coveredTicks: c.coveredTicks, longestCover: c.longestCover })),
  }
}

/** 视觉尺寸与判定半径。快机只有接触伤害，所以侧向半宽与"判定半径 + 机心半径"的差距按不公平空隙列出。 */
export function sizeReport(glb = readUnitsGlb()) {
  const core = 4 // DEFAULT_TUNING.coreRadius
  return UNIT_KINDS.map(k => {
    const { radius, visualSize, band } = CATALOG.kinds[k]
    const g = glb[k]
    return {
      kind: k, band, radius, visualSize, triangles: g.triangles,
      width: +g.width.toFixed(1), length: +g.length.toFixed(1),
      /** 判定直径 / 模型较短边：>1 表示判定圈比模型某一边更宽。 */
      hitOverShort: +((2 * radius) / Math.min(g.width, g.length)).toFixed(2),
      /** 只对快机有意义：接触判定外缘超出模型侧边的距离（逻辑像素）。 */
      lateralGap: k === 'dart' ? +(radius + core - g.width / 2 - core).toFixed(1) : null,
    }
  })
}

export const DEFAULT_SET = [
  ...['', '-2', '-3', '-4', '-5', '-6', '-7', '-8'].map(s => `tests/fixtures/replays/sf2-m0-3600${s}.json`),
  ...['simulated-hold', 'simulated-at-four', 'simulated-lift-2327'].map(n => `tests/fixtures/replays/round-08/${n}.json`),
  ...['pressure', 'i1', 'i2', 'locker'].map(n => `public/replays/${n}.json`),
]
export const BOT_SET = ['shooter', 'locker', 'locker-greedy'] as const

const label = (f: string) => f.replace(/^.*\//, '').replace(/\.json$/, '').replace('round-08/simulated-hold', 'hold8')
  .replace(/^sf2-m0-3600$/, 'r1').replace(/^sf2-m0-3600-(\d)$/, 'r$1').replace(/^simulated-hold$/, 'hold8')

function format(c: UnitCensus) {
  const p = (r: Record<UnitKind, PeakAt>) => UNIT_KINDS.map(k => `${k} ${r[k].value}@${r[k].tick}`).join('，')
  const lines = [
    `### ${c.name}`,
    `  在场峰值：${p(c.present)}`,
    `  可见峰值：${p(c.visible)}`,
    `  合计：在场 ${c.presentTotal.value}@${c.presentTotal.tick}（${c.presentTotal.combo}），可见 ${c.visibleTotal.value}@${c.visibleTotal.tick}（${c.visibleTotal.combo}）；有屏外实例的 tick ${c.offscreenPresentTicks}`,
    `  批次峰值 ${c.batchesPeak.value}@${c.batchesPeak.tick}；本批面数峰值 ${c.triangles.unitsPeak.value}@${c.triangles.unitsPeak.tick}（含支座 ${c.triangles.unitsPeak.support}；${c.triangles.unitsPeak.combo}）`,
    `  含炮舰峰值 ${c.triangles.withGunship.value}@${c.triangles.withGunship.tick}（炮舰 ${c.triangles.withGunship.gunships}；${c.triangles.withGunship.combo}）；超过 ${MID_BUDGET} 面的 tick ${c.triangles.overBudgetTicks}`,
    `  组合（前 5）：${c.combos.slice(0, 5).map(x => `${x.kinds} ${x.ticks}`).join('；')}`,
  ]
  if (c.overCapacity.length) lines.push(`  ⚠ 超出实例容量 ${INSTANCE_CAPACITY}：${c.overCapacity.slice(0, 5).map(o => `${o.kind}×${o.count}@${o.tick}`).join(' ')}`)
  if (c.muzzle.length) {
    const worst = c.muzzle.reduce((a, b) => (b.renderErr > a.renderErr ? b : a))
    const pre = c.muzzle.every(m => Math.abs(m.preDx) < 1e-9 && Math.abs(m.preDy - 10) < 1e-9)
    lines.push(`  无人机开火 ${c.muzzle.length} 发：弹体生成点${pre ? '全部' : '并非全部'}等于开火前机体位置 +(0,10)；相对快照机体位置 dx ${minmax(c.muzzle.map(m => m.dx))}、dy ${minmax(c.muzzle.map(m => m.dy))}；enemyFire 坐标比弹体高 ${minmax(c.muzzle.map(m => m.eventDy))}；渲染插值下最差偏差 ${worst.renderErr.toFixed(2)} px @t${worst.tick}#${worst.id}`)
  }
  if (c.flak.length) {
    lines.push(`  浮升弹 ${c.flak.length} 发：生成点离炮台中心最大 ${Math.max(...c.flak.map(f => f.spawnErr)).toFixed(2)} px，空心期最大 ${Math.max(...c.flak.map(f => f.hollowMaxErr)).toFixed(2)} px`)
  }
  for (const k of c.cores) {
    lines.push(`  供能器#${k.core}（炮舰#${k.ship}）：相对舰体 (${k.offset.dx.toFixed(1)}, ${k.offset.dy.toFixed(1)})，漂移 ${k.offset.drift.toFixed(2)}；屏内 ${k.onScreen?.join('–') ?? '—'}，可锁 ${k.targetable?.join('–') ?? '—'}，结束 ${k.end}；危险弹压住判读圈 ${k.coveredTicks} tick，最长连续 ${k.longestCover ? `${k.longestCover.ticks}@${k.longestCover.from}` : '—'}`)
  }
  return lines.join('\n')
}
const minmax = (xs: number[]) => `${Math.min(...xs).toFixed(2)}…${Math.max(...xs).toFixed(2)}`

if (process.argv[1]?.endsWith('units.ts')) {
  const { flags, positional } = parseArgs(process.argv.slice(2))
  const files = positional.length ? positional : DEFAULT_SET.filter(f => existsSync(f))
  const glb = readUnitsGlb()
  const out: UnitCensus[] = files.map(f => censusUnits(JSON.parse(readFileSync(f, 'utf8')) as Replay, label(f), glb))
  if (flags.bots || !positional.length)
    for (const b of BOT_SET) out.push(censusUnits(runBot(BOTS[b](), { seed: 1, levelId: 'm0' }).replay, 'bot:' + b, glb))
  const sizes = sizeReport(glb)
  if (flags.json) {
    console.log(JSON.stringify({ sizes, census: out.map(c => ({ ...c, muzzle: c.muzzle.length, flak: c.flak.length })) }, null, 2))
  } else {
    console.log('## 尺寸与判定（GLB 包围盒，逻辑像素）')
    for (const s of sizes) console.log(`  ${s.kind}（${s.band}）：${s.triangles} 面，宽 ${s.width} × 长 ${s.length}，视觉 ${s.visualSize}，判定半径 ${s.radius}，判定直径/短边 ${s.hitOverShort}${s.lateralGap !== null ? `，接触判定超出侧边 ${s.lateralGap}` : ''}`)
    for (const c of out) console.log('\n' + format(c))
    const all = (f: (c: UnitCensus) => PeakAt) => out.reduce((a, c) => (f(c).value > a.v ? { v: f(c).value, t: f(c).tick, n: c.name } : a), { v: 0, t: 0, n: '' })
    console.log('\n## 汇总')
    for (const k of UNIT_KINDS) {
      const p = all(c => c.present[k]), v = all(c => c.visible[k])
      console.log(`  ${k}：在场最多 ${p.v}（${p.n} t${p.t}），可见最多 ${v.v}（${v.n} t${v.t}）`)
    }
    const u = all(c => c.triangles.unitsPeak), g = all(c => c.triangles.withGunship), b = all(c => c.batchesPeak)
    console.log(`  本批面数最高 ${u.v}（${u.n} t${u.t}）；含炮舰最高 ${g.v}（${g.n} t${g.t}）；批次最多 ${b.v}（${b.n} t${b.t}）`)
    console.log(`  实例容量 ${INSTANCE_CAPACITY}：${out.some(c => c.overCapacity.length) ? '有超出' : '全部未超出'}`)
  }
}
