// 可达性搜索：证明关卡存在一条全程不受伤的路线，并导出这条路线的回放。
// 束搜索：每 decision tick 决策一次，9 个动作（8 方向 + 原地），按位置网格去重，保留安全裕度最高的若干分支。
import { DRAG_UNIT, IDLE_INPUT, type InputIntent, type Replay, type SimInit } from '../../src/contract'
import { createRecorder, createSim, DEFAULT_TUNING } from '../../src/sim'
import { createLevelSim, getLevel, type SimImpl } from '../../src/sim/sim'

export interface ReachOptions {
  beam?: number
  decision?: number
  /** 去重网格边长（逻辑像素）。 */
  cell?: number
  /** 每 tick 的移动距离（逻辑像素）。真人拖动可以更快，这里取保守值。 */
  speed?: number
}

export interface ReachResult {
  ok: boolean
  /** 失败时，束全部被淘汰的 tick。 */
  failTick: number
  /** 成功时找到的路线。 */
  replay: Replay | null
  /** 每个决策点存活分支数中的最小值（越小说明越窄）。 */
  narrowest: { tick: number; alive: number }
  expanded: number
  ms: number
}

interface Node {
  sim: SimImpl
  parent: Node | null
  action: number
  score: number
}

function actions(speed: number): InputIntent[] {
  const k = DRAG_UNIT / DEFAULT_TUNING.dragSensitivity
  const list: InputIntent[] = [IDLE_INPUT]
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4
    list.push({ ...IDLE_INPUT, pointerDown: true, dragDx: Math.round(Math.cos(a) * speed * k), dragDy: Math.round(Math.sin(a) * speed * k) })
  }
  return list
}

/** 安全裕度：离最近危险物的余量（封顶 80），并轻微偏好战场中下部，避免被逼进角落。 */
function score(sim: SimImpl) {
  const s = sim.snapshot, p = s.player
  let margin = 80
  for (const e of s.entities) {
    if (!e.harmful || e.band !== 'plane') continue
    const d = Math.hypot(e.x - p.x, e.y - p.y) - e.radius - p.coreR
    if (d < margin) margin = d
  }
  return margin - 0.03 * Math.abs(p.x - 240) - 0.03 * Math.abs(p.y - 560)
}

export function searchSafePath(base: SimInit, opts: ReachOptions = {}): ReachResult {
  const beam = opts.beam ?? 24, decision = opts.decision ?? 6, cell = opts.cell ?? 16, speed = opts.speed ?? 5
  const acts = actions(speed)
  const t0 = Date.now()
  const root = createLevelSim(base, getLevel(base.levelId))
  let frontier: Node[] = [{ sim: root, parent: null, action: -1, score: 0 }]
  let expanded = 0
  let narrowest = { tick: 0, alive: Infinity }
  let winner: Node | null = null
  while (frontier.length && !winner) {
    const lastTick = frontier[0].sim.snapshot.tick
    const best = new Map<string, Node>()
    for (const node of frontier) {
      for (let a = 0; a < acts.length; a++) {
        const sim = node.sim.clone()
        for (let i = 0; i < decision && sim.snapshot.status === 'playing'; i++) sim.step(acts[a])
        expanded++
        if (sim.world.hitsTaken > 0) continue
        const child: Node = { sim, parent: node, action: a, score: score(sim) }
        if (sim.snapshot.status === 'won') { winner = child; break }
        const p = sim.snapshot.player
        const key = `${Math.floor(p.x / cell)},${Math.floor(p.y / cell)}`
        const prev = best.get(key)
        if (!prev || child.score > prev.score) best.set(key, child)
      }
      if (winner) break
    }
    if (winner) break
    frontier = [...best.values()].sort((x, y) => y.score - x.score).slice(0, beam)
    const tick = frontier[0]?.sim.snapshot.tick ?? -1
    // 前 1 秒分支还没铺开，不计入最窄处。
    if (tick > 60 && best.size < narrowest.alive) narrowest = { tick, alive: best.size }
    if (!frontier.length) {
      return { ok: false, failTick: lastTick + decision, replay: null, narrowest, expanded, ms: Date.now() - t0 }
    }
  }
  if (!winner) return { ok: false, failTick: -1, replay: null, narrowest, expanded, ms: Date.now() - t0 }
  // 回溯动作序列，用正式接口重新录制，确保路线可复现。
  const chain: number[] = []
  for (let n: Node | null = winner; n && n.action >= 0; n = n.parent) chain.push(n.action)
  chain.reverse()
  const sim = createSim(base)
  const rec = createRecorder(base, { pilot: 'bot:reach', note: `beam=${beam} decision=${decision} speed=${speed}` })
  for (const a of chain) for (let i = 0; i < decision && sim.snapshot.status === 'playing'; i++) rec.step(sim, acts[a])
  const replay = rec.finish(sim)
  const ok = replay.final.status === 'won' && replay.final.stats?.hitsTaken === 0
  return { ok, failTick: ok ? -1 : sim.snapshot.tick, replay, narrowest, expanded, ms: Date.now() - t0 }
}
