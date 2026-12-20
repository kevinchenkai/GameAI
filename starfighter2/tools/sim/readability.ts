// 战斗可读性分析（只读）：逐帧重放回放，统计近身、浮升弹空心期与准星、爆炸附近实弹、
// 齐射是否致死（未致死时再等几 tick 可击毁）、弹群粘连、机位与密度，以及锁定玩法（lockplay.ts：
// 四锁与倍率、持锁期间炮舰开火、候选到松手、出圈持锁、超时齐射、蓄能期间拆核）。不修改模拟，也不写回放。
//
// 用法：npx tsx tools/sim/readability.ts <回放.json> [更多回放…] [--detail] [--json] [--near 12]
//   多份回放批量分析，末尾输出汇总表。--detail 列出每发浮升弹和每次齐射；--json 输出机器可读结果。
// 口径说明见 docs/design/art-readability.md 附录。
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { EntityKind, InputIntent, Replay, RunStats, SimEvent } from '../../src/contract'
import { createSim, decodeInputs, runReplay } from '../../src/sim'
import { parseArgs } from './common'
import { createLockPlayCollector, type LockPlayReport } from './lockplay'

export interface ReadabilityOptions {
  /** 近身阈值：净距小于它记为一次近身片段（逻辑像素）。 */
  nearPx?: number
  /** 未致死齐射的反事实探测：最多把这次发射后移多少 tick。 */
  probeTicks?: number
  /** 爆炸覆盖估算用的渲染常量（逻辑像素 / tick），只影响 explosions 统计。 */
  explosion?: { gunship: number; other: number; ticks: number }
}

export interface NearMiss { start: number; end: number; at: number; kind: EntityKind; id: number; clearance: number }

export interface FlakRecord {
  id: number
  turret: number
  launchTick: number
  solidTick: number | null
  fizzleTick: number | null
  /** 转实时弹心到机心的距离。 */
  solidDist: number | null
  /** 转实后到消失前与机心的最小净距。 */
  minClearance: number | null
  /** 空心期帧数，以及其中弹心落在准星圈内（距离 ≤ 准星半径）的帧数。 */
  hollowTicks: number
  hollowInReticleTicks: number
  /** 空心期曾进入准星（至少一帧）。 */
  everInReticle: boolean
  /** 空心期全程位于准星内（每一帧都在圈内）。 */
  allInReticle: boolean
  turretKilledTick: number | null
  /** 炮台在转实或消散之前已被击毁。 */
  orphan: boolean
  /** 炮台被毁到转实的间隔 tick（仅 orphan 且转实时）。 */
  orphanGap: number | null
}

export interface VolleySurvivor {
  id: number
  kind: EntityKind
  hpLeft: number
  /** 抬指距该目标上一次获得锁定的 tick 数。 */
  sinceLastLock: number | null
  /** 只把这次发射后移 k tick、其余输入不变时，最小的可击毁 k；探测范围内不可击毁为 null。 */
  ticksShort: number | null
}

export interface VolleyRecord {
  tick: number
  cause: string
  locks: number
  hits: { id: number; kind: EntityKind; locks: number }[]
  survivors: VolleySurvivor[]
  /** 全部目标都被击毁时，最后一个目标变为致死到发射的 tick 数（0 = 致死与发射同 tick）。 */
  lethalHold: number | null
}

export interface GunshipRecord {
  id: number
  hpMax: number
  spawnTick: number
  /** 入场结束、可伤害的第一帧。 */
  armedTick: number | null
  /** 装甲降到 2/3、1/3 及以下的第一帧（损伤分档）。 */
  tier2Tick: number | null
  tier3Tick: number | null
  /** 开始撤离（停火、匀速横移）的第一帧。 */
  retreatTick: number | null
  endTick: number
  end: 'coreBreak' | 'shot' | 'offscreen' | 'levelEnd'
  hpAtEnd: number
}

export interface ReadabilityReport {
  file: string
  pilot: string | null
  device: string | null
  ok: boolean
  stats: RunStats | null
  minClearance: { value: number; tick: number; kind: EntityKind; id: number } | null
  nearMisses: NearMiss[]
  hits: { tick: number; by: number; ticksSinceRelease: number; x: number; y: number }[]
  reticle: { bulletTicks: number; bulletWithTargetTicks: number }
  explosions: { tick: number; what: string; extent: number; hazards: number; minClearanceAfter: number }[]
  flak: FlakRecord[]
  flakSummary: { total: number; solid: number; fizzled: number; orphan: number; everInReticle: number; allInReticle: number }
  volleys: VolleyRecord[]
  volleySummary: { total: number; byCause: Record<string, number>; maxLocks: number; nonLethal: number; lethalHold: number[] }
  manualSignals: { total: number; withoutLocks: number }
  fusion: { fanFrames: number; fanMinClearance: number | null; mixedFrames: number; mixedMinClearance: number | null; mixedAt: number | null }
  density: { peak: number; peakTick: number }
  gunships: GunshipRecord[]
  position: { xShare: Record<string, number>; yP10: number; yMedian: number; yP90: number; maxBank: { value: number; tick: number } }
  /** 锁定玩法统计（combat-vfx-v2.md C6）。 */
  lockPlay: LockPlayReport
  /** 炮台先毁后转实的浮升弹，以及它们之后的近身与受击。 */
  orphanFollowUp: { solid: number; minClearance: number | null; nearMisses: number; hits: number }
}

const DEFAULTS = { nearPx: 12, probeTicks: 12, explosion: { gunship: 95, other: 36, ticks: 36 } }
const X_BINS = [0, 70, 140, 200, 280, 340, 410, 480]

interface Hazard { id: number; kind: EntityKind; x: number; y: number; r: number; owner: number }
interface Frame {
  tick: number; px: number; py: number; coreR: number; rx: number; ry: number; rr: number
  hazards: Hazard[]; targets: { x: number; y: number }[]
}

const isProjectile = (k: EntityKind) => k === 'bullet' || k === 'flak'
const manual = (i: InputIntent) => i.fire !== null

export function analyzeReadability(replay: Replay, file = '', options: ReadabilityOptions = {}): ReadabilityReport {
  // 显式传入 undefined 的选项按默认值处理
  const opt = {
    nearPx: options.nearPx ?? DEFAULTS.nearPx,
    probeTicks: options.probeTicks ?? DEFAULTS.probeTicks,
    explosion: { ...DEFAULTS.explosion, ...options.explosion },
  }
  const frames: Frame[] = []
  const events: SimEvent[] = []
  const buf: SimEvent[] = []
  const owners = new Map<number, number>()
  const born = new Map<number, number>()
  const flak = new Map<number, FlakRecord>()
  let maxBank = { value: 0, tick: 0 }
  const ships = new Map<number, GunshipRecord & { run: number; lastDx: number }>()
  const lockPlay = createLockPlayCollector()

  const result = runReplay(replay, {
    onStep(sim) {
      buf.length = 0
      sim.drainEvents(buf)
      events.push(...buf)
      const s = sim.snapshot, p = s.player
      lockPlay.onTick(s, buf)
      const f: Frame = {
        tick: s.tick, px: p.x, py: p.y, coreR: p.coreR, rx: p.reticle.x, ry: p.reticle.y, rr: p.reticle.r,
        hazards: [], targets: [],
      }
      if (Math.abs(p.bank) > Math.abs(maxBank.value)) maxBank = { value: p.bank, tick: s.tick }
      for (const e of s.entities) {
        if (!owners.has(e.id)) owners.set(e.id, e.owner)
        if (e.harmful && e.band === 'plane') {
          f.hazards.push({ id: e.id, kind: e.kind, x: e.x, y: e.y, r: e.radius, owner: e.owner })
          if (isProjectile(e.kind) && !born.has(e.id)) born.set(e.id, s.tick)
        }
        if (e.targetable) f.targets.push({ x: e.x, y: e.y })
        if (e.kind === 'gunship') trackShip(ships, e, s.tick)
        if (e.kind === 'flak' && !e.harmful) {
          let rec = flak.get(e.id)
          if (!rec) {
            rec = {
              id: e.id, turret: e.owner, launchTick: s.tick, solidTick: null, fizzleTick: null, solidDist: null,
              minClearance: null, hollowTicks: 0, hollowInReticleTicks: 0, everInReticle: false, allInReticle: false,
              turretKilledTick: null, orphan: false, orphanGap: null,
            }
            flak.set(e.id, rec)
          }
          rec.hollowTicks++
          if (Math.hypot(e.x - f.rx, e.y - f.ry) <= f.rr) rec.hollowInReticleTicks++
        }
      }
      frames.push(f)
    },
  })

  const byTick = new Map(frames.map(f => [f.tick, f]))
  const gunships: GunshipRecord[] = []
  for (const g of ships.values()) {
    const killed = events.find((e): e is Extract<SimEvent, { t: 'kill' }> => e.t === 'kill' && e.id === g.id)
    const broken = events.some(e => e.t === 'coreBreak' && e.ship === g.id)
    const gone = events.find((e): e is Extract<SimEvent, { t: 'despawn' }> => e.t === 'despawn' && e.id === g.id)
    gunships.push({
      id: g.id, hpMax: g.hpMax, spawnTick: g.spawnTick, armedTick: g.armedTick, tier2Tick: g.tier2Tick,
      tier3Tick: g.tier3Tick, retreatTick: g.retreatTick, endTick: gone?.tick ?? g.endTick, hpAtEnd: g.hpAtEnd,
      end: broken ? 'coreBreak' : killed ? 'shot' : gone?.reason === 'offscreen' ? 'offscreen' : 'levelEnd',
    })
  }
  const clearance = (f: Frame, h: { x: number; y: number; r: number }) => Math.hypot(h.x - f.px, h.y - f.py) - h.r - f.coreR

  // 近身与最近净距
  const nearMisses: NearMiss[] = []
  let minClearance: ReadabilityReport['minClearance'] = null
  let open: NearMiss | null = null
  for (const f of frames) {
    let best: { c: number; h: Hazard } | null = null
    for (const h of f.hazards) {
      const c = clearance(f, h)
      if (!best || c < best.c) best = { c, h }
    }
    if (best && (!minClearance || best.c < minClearance.value)) minClearance = { value: best.c, tick: f.tick, kind: best.h.kind, id: best.h.id }
    if (best && best.c < opt.nearPx) {
      if (!open) open = { start: f.tick, end: f.tick, at: f.tick, kind: best.h.kind, id: best.h.id, clearance: best.c }
      open.end = f.tick
      if (best.c < open.clearance) Object.assign(open, { at: f.tick, kind: best.h.kind, id: best.h.id, clearance: best.c })
    } else if (open) {
      nearMisses.push(open)
      open = null
    }
  }
  if (open) nearMisses.push(open)

  // 准星内实弹
  let bulletTicks = 0, bulletWithTargetTicks = 0
  for (const f of frames) {
    const inside = f.hazards.some(h => isProjectile(h.kind) && Math.hypot(h.x - f.rx, h.y - f.ry) < f.rr + h.r)
    if (!inside) continue
    bulletTicks++
    if (f.targets.some(t => Math.hypot(t.x - f.rx, t.y - f.ry) <= f.rr)) bulletWithTargetTicks++
  }

  // 浮升弹：转实、消散、炮台先毁
  const kills = new Map<number, number>()
  for (const e of events) if (e.t === 'kill') kills.set(e.id, e.tick)
  for (const e of events) {
    if (e.t === 'flakSolid') {
      const rec = flak.get(e.id)
      const f = byTick.get(e.tick)
      if (rec && f) { rec.solidTick = e.tick; rec.solidDist = Math.hypot(e.x - f.px, e.y - f.py) }
    } else if (e.t === 'despawn' && e.reason === 'fizzle') {
      const rec = flak.get(e.id)
      if (rec) rec.fizzleTick = e.tick
    }
  }
  for (const f of frames) for (const h of f.hazards) {
    const rec = h.kind === 'flak' ? flak.get(h.id) : undefined
    if (rec) { const c = clearance(f, h); if (rec.minClearance === null || c < rec.minClearance) rec.minClearance = c }
  }
  for (const rec of flak.values()) {
    rec.everInReticle = rec.hollowInReticleTicks > 0
    rec.allInReticle = rec.hollowTicks > 0 && rec.hollowInReticleTicks === rec.hollowTicks
    rec.turretKilledTick = kills.get(rec.turret) ?? null
    const end = rec.solidTick ?? rec.fizzleTick
    rec.orphan = rec.turretKilledTick !== null && end !== null && rec.turretKilledTick < end
    if (rec.orphan && rec.solidTick !== null) rec.orphanGap = rec.solidTick - rec.turretKilledTick!
  }
  const flakList = [...flak.values()].sort((a, b) => a.launchTick - b.launchTick)
  const orphanSolid = flakList.filter(r => r.orphan && r.solidTick !== null)
  const orphanIds = new Set(orphanSolid.map(r => r.id))
  const orphanFollowUp = {
    solid: orphanSolid.length,
    minClearance: orphanSolid.reduce<number | null>((m, r) => (r.minClearance === null ? m : m === null ? r.minClearance : Math.min(m, r.minClearance)), null),
    nearMisses: orphanSolid.filter(r => r.minClearance !== null && r.minClearance < opt.nearPx).length,
    hits: events.filter(e => e.t === 'playerHit' && orphanIds.has(e.by)).length,
  }

  // 爆炸附近的实弹
  const explosions: ReadabilityReport['explosions'] = []
  for (const e of events) {
    if (e.t !== 'kill' && e.t !== 'coreBreak') continue
    const extent = e.t === 'kill' && e.kind === 'gunship' ? opt.explosion.gunship : opt.explosion.other
    const ids = new Set<number>()
    for (let k = 0; k < opt.explosion.ticks; k++) {
      const f = byTick.get(e.tick + k)
      if (!f) break
      for (const h of f.hazards) if (isProjectile(h.kind) && Math.hypot(h.x - e.x, h.y - e.y) < extent + h.r) ids.add(h.id)
    }
    if (!ids.size) continue
    let after = Infinity
    for (let k = 0; k < 90; k++) {
      const f = byTick.get(e.tick + k)
      if (!f) break
      for (const h of f.hazards) if (ids.has(h.id)) after = Math.min(after, clearance(f, h))
    }
    explosions.push({ tick: e.tick, what: e.t === 'kill' ? `${e.kind}/${e.by}` : 'coreBreak', extent, hazards: ids.size, minClearanceAfter: after })
  }

  // 齐射
  const inputs = decodeInputs(replay.inputs, replay.ticks)
  const lastLock = new Map<number, number>()
  const volleys: VolleyRecord[] = []
  for (const e of events) {
    if (e.t === 'lockGained') { lastLock.set(e.target, e.tick); continue }
    if (e.t !== 'volley') continue
    const dmg = events.filter((d): d is Extract<SimEvent, { t: 'damage' }> => d.t === 'damage' && d.tick === e.tick && d.by === 'lock')
    const survivors: VolleySurvivor[] = []
    for (const d of dmg) {
      if (d.hp <= 0) continue
      const hit = e.hits.find(h => h.id === d.id)!
      const since = lastLock.has(d.id) ? e.tick - lastLock.get(d.id)! : null
      const short = e.cause === 'lift' || e.cause === 'mouse' || e.cause === 'key'
        ? probeTicksShort(replay, inputs, e.tick, d.id, opt.probeTicks) : null
      survivors.push({ id: d.id, kind: hit.kind, hpLeft: d.hp, sinceLastLock: since, ticksShort: short })
    }
    let lethalHold: number | null = null
    if (!survivors.length && e.hits.length) lethalHold = e.tick - Math.max(...e.hits.map(h => lastLock.get(h.id) ?? e.tick))
    volleys.push({ tick: e.tick, cause: e.cause, locks: e.locks, hits: e.hits.map(h => ({ id: h.id, kind: h.kind, locks: h.locks })), survivors, lethalHold })
  }
  const byCause: Record<string, number> = {}
  for (const v of volleys) byCause[v.cause] = (byCause[v.cause] ?? 0) + 1

  // 主动发射信号（抬指、松开左键、空格），以及当时没有任何锁的空发射
  let manualTotal = 0, withoutLocks = 0
  for (let i = 0; i < inputs.length; i++) {
    if (!manual(inputs[i])) continue
    manualTotal++
    // 第 i 个输入在模拟 tick i+1 生效；该 tick 没有齐射，说明发射时一锁都没有
    const fired = volleys.some(v => v.tick === i + 1)
    if (!fired) withoutLocks++
  }

  // 弹群粘连：同一次齐射（同发射者、同生效 tick）与不同来源
  let fanFrames = 0, mixedFrames = 0
  let fanMin: number | null = null, mixedMin: number | null = null, mixedAt: number | null = null
  for (const f of frames) {
    const shots = f.hazards.filter(h => isProjectile(h.kind))
    let fan = false, mixed = false
    for (let i = 0; i < shots.length; i++) for (let j = i + 1; j < shots.length; j++) {
      const a = shots[i], b = shots[j]
      if (Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r + 2) continue
      const c = Math.min(clearance(f, a), clearance(f, b))
      if (a.owner === b.owner && born.get(a.id) === born.get(b.id)) {
        fan = true
        if (fanMin === null || c < fanMin) fanMin = c
      } else {
        mixed = true
        if (mixedMin === null || c < mixedMin) { mixedMin = c; mixedAt = f.tick }
      }
    }
    if (fan) fanFrames++
    if (mixed) mixedFrames++
  }

  // 密度与机位
  let peak = 0, peakTick = 0
  const xCount = new Array(X_BINS.length - 1).fill(0)
  for (const f of frames) {
    const n = f.hazards.filter(h => isProjectile(h.kind)).length
    if (n > peak) { peak = n; peakTick = f.tick }
    for (let i = 0; i < X_BINS.length - 1; i++) if (f.px >= X_BINS[i] && f.px < X_BINS[i + 1]) xCount[i]++
  }
  const xShare: Record<string, number> = {}
  xCount.forEach((c, i) => { xShare[`${X_BINS[i]}-${X_BINS[i + 1]}`] = frames.length ? c / frames.length : 0 })
  const ys = frames.map(f => f.py).sort((a, b) => a - b)
  const q = (p: number) => ys.length ? ys[Math.min(ys.length - 1, Math.floor(ys.length * p))] : 0

  return {
    file,
    pilot: replay.meta.pilot ?? null,
    device: replay.meta.device ?? null,
    ok: result.ok,
    stats: result.sim.snapshot.result,
    minClearance,
    nearMisses,
    hits: events.filter((e): e is Extract<SimEvent, { t: 'playerHit' }> => e.t === 'playerHit')
      .map(e => ({ tick: e.tick, by: e.by, ticksSinceRelease: e.ticksSinceRelease, x: e.x, y: e.y })),
    reticle: { bulletTicks, bulletWithTargetTicks },
    explosions,
    flak: flakList,
    flakSummary: {
      total: flakList.length,
      solid: flakList.filter(r => r.solidTick !== null).length,
      fizzled: flakList.filter(r => r.fizzleTick !== null).length,
      orphan: flakList.filter(r => r.orphan).length,
      everInReticle: flakList.filter(r => r.everInReticle).length,
      allInReticle: flakList.filter(r => r.allInReticle).length,
    },
    volleys,
    volleySummary: {
      total: volleys.length,
      byCause,
      maxLocks: volleys.reduce((m, v) => Math.max(m, v.locks), 0),
      nonLethal: volleys.filter(v => v.survivors.length).length,
      lethalHold: volleys.flatMap(v => (v.lethalHold === null ? [] : [v.lethalHold])),
    },
    manualSignals: { total: manualTotal, withoutLocks },
    fusion: { fanFrames, fanMinClearance: fanMin, mixedFrames, mixedMinClearance: mixedMin, mixedAt },
    density: { peak, peakTick },
    gunships,
    position: { xShare, yP10: q(0.1), yMedian: q(0.5), yP90: q(0.9), maxBank },
    lockPlay: lockPlay.finish(),
    orphanFollowUp,
  }
}

/** 炮舰生命周期：入场、损伤分档、撤离（连续 10 tick 只做同速横移即视为撤离，取第一帧）。hpAtEnd 是消失前一帧的装甲。 */
function trackShip(
  ships: Map<number, GunshipRecord & { run: number; lastDx: number }>,
  e: { id: number; x: number; y: number; px: number; py: number; hp: number; hpMax: number; harmful: boolean },
  tick: number,
) {
  let g = ships.get(e.id)
  if (!g) {
    g = { id: e.id, hpMax: e.hpMax, spawnTick: tick, armedTick: null, tier2Tick: null, tier3Tick: null, retreatTick: null, endTick: tick, end: 'levelEnd', hpAtEnd: e.hp, run: 0, lastDx: 0 }
    ships.set(e.id, g)
  }
  if (e.harmful && g.armedTick === null) g.armedTick = tick
  if (e.hp * 3 <= e.hpMax * 2 && g.tier2Tick === null) g.tier2Tick = tick
  if (e.hp * 3 <= e.hpMax && g.tier3Tick === null) g.tier3Tick = tick
  const dx = e.x - e.px, dy = e.y - e.py
  if (g.armedTick !== null && g.retreatTick === null) {
    g.run = Math.abs(dx) > 0.5 && dy === 0 && Math.abs(dx - g.lastDx) < 1e-9 ? g.run + 1 : 0
    if (g.run >= 9) g.retreatTick = tick - g.run
  }
  g.lastDx = dx
  g.endTick = tick
  g.hpAtEnd = e.hp
}

/**
 * 反事实：清除第 tick 的主动发射，只在 tick+k 写入同一来源的发射，其余输入（含走位、按下状态）不变，
 * 从种子重跑到 tick+k，看目标是否在那次齐射中被击毁。返回最小的 k。
 * 输入数组下标从 0 开始，对应模拟 tick 1。解码后的相邻 tick 可能共用对象，所以逐个复制。
 */
function probeTicksShort(replay: Replay, inputs: InputIntent[], tick: number, target: number, maxK: number): number | null {
  const src = tick - 1
  const fire = inputs[src].fire
  for (let k = 1; k <= maxK && src + k < inputs.length; k++) {
    const sim = createSim(replay.init)
    const out: SimEvent[] = []
    let killed = false
    for (let i = 0; i <= src + k; i++) {
      let input = inputs[i]
      if (i === src) input = { ...input, fire: null }
      else if (i === src + k) input = { ...input, fire }
      sim.step(input)
      if (i === src + k) {
        out.length = 0
        sim.drainEvents(out)
        killed = out.some(e => (e.t === 'kill' && e.id === target) || (e.t === 'coreBreak' && e.core === target))
      } else {
        sim.drainEvents(out)
        out.length = 0
      }
    }
    if (killed) return k
  }
  return null
}

// ---------- 文本输出 ----------

const sec = (t: number) => (t / 60).toFixed(2)
const px = (v: number | null) => (v === null || !Number.isFinite(v) ? '—' : v.toFixed(1))

export function formatReport(r: ReadabilityReport, detail = false): string {
  const L: string[] = []
  const st = r.stats
  L.push(`### ${r.file}${r.ok ? '' : '  ✗ 复现失败'}`)
  if (st) L.push(`  ${st.result}  得分 ${st.score}  击毁 ${st.kills}  受击 ${st.hitsTaken}  拆核 ${st.coresBroken}  清弹 ${st.cancels}`)
  if (r.minClearance) L.push(`  最近净距 ${px(r.minClearance.value)} px @t${r.minClearance.tick}（${sec(r.minClearance.tick)}s ${r.minClearance.kind}#${r.minClearance.id}）`)
  for (const n of r.nearMisses) L.push(`  近身 t${n.start}–${n.end}，最近 t${n.at} ${n.kind}#${n.id} ${px(n.clearance)} px`)
  for (const h of r.hits) L.push(`  受击 t${h.tick}（${sec(h.tick)}s）by #${h.by} @(${h.x.toFixed(0)},${h.y.toFixed(0)}) 距上次抬指 ${h.ticksSinceRelease} tick`)
  const fs = r.flakSummary
  L.push(`  浮升弹 ${fs.total}：转实 ${fs.solid}、消散 ${fs.fizzled}、炮台先毁 ${fs.orphan}；空心期曾进准星 ${fs.everInReticle}、全程在圈 ${fs.allInReticle}`)
  for (const f of r.flak.filter(f => f.orphan)) L.push(`    炮台先毁：#${f.id} 炮台 t${f.turretKilledTick} → ${f.solidTick !== null ? `转实 t${f.solidTick}（间隔 ${f.orphanGap}）` : `消散 t${f.fizzleTick}`}${f.allInReticle ? '，空心期全程在圈' : f.everInReticle ? '，空心期曾进圈' : ''}`)
  const vs = r.volleySummary
  L.push(`  齐射 ${vs.total}（${Object.entries(vs.byCause).map(([k, v]) => `${k} ${v}`).join('，')}），最多 ${vs.maxLocks} 锁，未致死 ${vs.nonLethal}；主动发射信号 ${r.manualSignals.total}，其中无锁 ${r.manualSignals.withoutLocks}`)
  for (const v of r.volleys) for (const s of v.survivors)
    L.push(`    未致死 t${v.tick}（${sec(v.tick)}s ${v.cause}）${s.kind}#${s.id} 剩 ${s.hpLeft}，距上一锁 ${s.sinceLastLock ?? '—'} tick，${s.ticksShort === null ? '探测范围内无法击毁' : `再等 ${s.ticksShort} tick 可击毁`}`)
  if (vs.lethalHold.length) {
    const sorted = [...vs.lethalHold].sort((a, b) => a - b)
    L.push(`  致死到发射的等待（tick）：中位 ${sorted[sorted.length >> 1]}，≤2 tick 的 ${sorted.filter(v => v <= 2).length}/${sorted.length}`)
  }
  L.push(`  准星内有实弹 ${r.reticle.bulletTicks} tick（其中同时有可锁目标 ${r.reticle.bulletWithTargetTicks}）`)
  L.push(`  粘连：同束 ${r.fusion.fanFrames} 帧，最近净距 ${px(r.fusion.fanMinClearance)}；异源 ${r.fusion.mixedFrames} 帧，最近净距 ${px(r.fusion.mixedMinClearance)}${r.fusion.mixedAt ? ` @t${r.fusion.mixedAt}` : ''}`)
  for (const g of r.gunships)
    L.push(`  炮舰#${g.id}：入场 t${g.spawnTick}，可伤害 t${g.armedTick ?? '—'}，损伤二档 t${g.tier2Tick ?? '—'}、三档 t${g.tier3Tick ?? '—'}，撤离 t${g.retreatTick ?? '—'}，结束 t${g.endTick}（${g.end}，装甲 ${g.hpAtEnd}/${g.hpMax}）`)
  const lp = r.lockPlay.summary
  L.push(`  锁定玩法：四锁 ${lp.fourLock}/${lp.volleys}，平均倍率 ${lp.meanMult.toFixed(2)}，多目标 ${lp.multiTarget}；发射时已锁目标都在圈内 ${lp.allInsideAtRelease}/${lp.volleys}，出圈后又锁新目标 ${lp.usedRetention}；超时齐射 ${lp.timeouts.length ? lp.timeouts.map(t => 't' + t).join(' ') : '0'}；持锁时炮舰开火 ${lp.shipFiresWhileHolding}；候选出现到发射中位 ${lp.candidateToReleaseMedian ?? '—'} tick`)
  for (const c of r.lockPlay.coreBreaks)
    L.push(`  拆核 t${c.tick} 炮舰#${c.ship}（${c.cause ?? '—'} ${c.locks} 锁），前一 tick fireIn ${c.prevFireIn}${c.inCharge ? '，蓄能期间截断' : ''}`)
  const of = r.orphanFollowUp
  L.push(`  炮台先毁后转实 ${of.solid} 发：最近净距 ${px(of.minClearance)}，近身 ${of.nearMisses}，受击 ${of.hits}`)
  L.push(`  同屏实弹峰值 ${r.density.peak} @t${r.density.peakTick}；最大侧倾 ${r.position.maxBank.value.toFixed(2)} @t${r.position.maxBank.tick}；机心 y P10/中位/P90 ${r.position.yP10.toFixed(0)}/${r.position.yMedian.toFixed(0)}/${r.position.yP90.toFixed(0)}`)
  if (detail) {
    L.push('  — 浮升弹明细（发射 / 转实或消散 / 转实距离 / 最近净距 / 空心期在圈帧数）')
    for (const f of r.flak)
      L.push(`    #${f.id} 炮台#${f.turret} t${f.launchTick} → ${f.solidTick !== null ? `转实 t${f.solidTick}` : f.fizzleTick !== null ? `消散 t${f.fizzleTick}` : '未结束'}  ${px(f.solidDist)}  ${px(f.minClearance)}  ${f.hollowInReticleTicks}/${f.hollowTicks}${f.orphan ? '  炮台先毁' : ''}`)
    L.push('  — 齐射明细')
    for (const v of r.volleys)
      L.push(`    t${v.tick}（${sec(v.tick)}s）${v.cause} ${v.locks} 锁 → ${v.hits.map(h => `${h.kind}×${h.locks}`).join(' + ')}${v.lethalHold !== null ? `，致死后 ${v.lethalHold} tick 发射` : ''}`)
    L.push('  — 锁定明细（持锁起点 / 最后一锁后 / 发射时圈外 / 最长出圈 / 候选：首次出现、最后一锁时、发射时 / 持锁时炮舰开火）')
    for (const v of r.lockPlay.volleys) {
      const fc = v.firstCandidate ? `t${v.firstCandidate.tick}@${v.firstCandidate.dist.toFixed(0)}` : '—'
      L.push(`    t${v.tick} ${v.cause} ${v.locks} 锁/${v.targets} 目标  起 t${v.holdStart}  +${v.sinceLastLock}  圈外 ${v.outsideAtRelease}  出圈 ${v.maxOutsideRun}${v.lockedAfterExit ? '（出圈后又锁新目标）' : ''}  候选 ${fc} / ${px(v.candidateAtLastLock)} / ${v.full ? '满锁' : px(v.candidateAtRelease)}  炮舰开火 ${v.shipFires}`)
    }
    L.push('  — 爆炸附近的实弹（渲染常量假设见 --help）')
    for (const e of r.explosions) L.push(`    t${e.tick} ${e.what} 半径 ${e.extent}：${e.hazards} 颗，之后 1.5 s 最近净距 ${px(e.minClearanceAfter)}`)
  }
  return L.join('\n')
}

export function formatSummary(list: ReadabilityReport[]): string {
  const head = '| 回放 | 得分 | 击毁/受击 | 最近净距 | 近身 | 浮升弹 转实/先毁/曾进圈/全程在圈 | 齐射/未致死 | 未致死再等（tick） | 无锁发射 | 粘连最近（同束/异源） | 四锁/平均倍率 | 圈内发射/出圈再锁 | 持锁时炮舰开火 | 蓄能期拆核 |'
  const rows = list.map(r => {
    const fs = r.flakSummary, st = r.stats
    const shorts = r.volleys.flatMap(v => v.survivors.map(s => s.ticksShort ?? '—')).join(',') || '—'
    return `| ${r.file.split('/').pop()} | ${st?.score ?? '—'} | ${st ? `${st.kills}/${st.hitsTaken}` : '—'} | ${px(r.minClearance?.value ?? null)} | ${r.nearMisses.length} | ${fs.solid}/${fs.orphan}/${fs.everInReticle}/${fs.allInReticle} | ${r.volleySummary.total}/${r.volleySummary.nonLethal} | ${shorts} | ${r.manualSignals.withoutLocks} | ${px(r.fusion.fanMinClearance)}/${px(r.fusion.mixedMinClearance)} | ${r.lockPlay.summary.fourLock}/${r.lockPlay.summary.meanMult.toFixed(2)} | ${r.lockPlay.summary.allInsideAtRelease}/${r.lockPlay.summary.usedRetention} | ${r.lockPlay.summary.shipFiresWhileHolding} | ${r.lockPlay.summary.chargeBreaks}/${r.lockPlay.coreBreaks.length} |`
  })
  const sum = (f: (r: ReadabilityReport) => number) => list.reduce((a, r) => a + f(r), 0)
  const total = `合计：浮升弹 ${sum(r => r.flakSummary.total)} 发，空心期曾进准星 ${sum(r => r.flakSummary.everInReticle)}，全程在圈 ${sum(r => r.flakSummary.allInReticle)}，炮台先毁 ${sum(r => r.flakSummary.orphan)}；齐射 ${sum(r => r.volleySummary.total)} 次，未致死 ${sum(r => r.volleySummary.nonLethal)}；受击 ${sum(r => r.stats?.hitsTaken ?? 0)}；四锁 ${sum(r => r.lockPlay.summary.fourLock)}，发射时已锁目标都在圈内 ${sum(r => r.lockPlay.summary.allInsideAtRelease)}/${sum(r => r.lockPlay.summary.volleys)}`
  return [head, '| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |', ...rows, '', total].join('\n')
}

function main() {
  const { flags, positional } = parseArgs(process.argv.slice(2))
  if (!positional.length || flags.help) {
    console.log('用法：npx tsx tools/sim/readability.ts <回放.json> [更多回放…] [--detail] [--json] [--near 12] [--probe 12]')
    console.log('爆炸统计假设：炮舰半径 95、其他 36 逻辑像素，持续 36 tick（评审时的渲染常量）。')
    process.exit(positional.length ? 0 : 2)
  }
  const options: ReadabilityOptions = {
    nearPx: typeof flags.near === 'string' ? Number(flags.near) : undefined,
    probeTicks: typeof flags.probe === 'string' ? Number(flags.probe) : undefined,
  }
  const reports = positional.map(file => analyzeReadability(JSON.parse(readFileSync(file, 'utf8')) as Replay, file, options))
  if (flags.json) console.log(JSON.stringify(reports, null, 2))
  else {
    for (const r of reports) console.log(formatReport(r, !!flags.detail) + '\n')
    if (reports.length > 1) console.log(formatSummary(reports))
  }
  process.exit(reports.every(r => r.ok) ? 0 : 1)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main()
