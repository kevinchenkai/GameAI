// Read-only by default. Reports generated inputs separately from phone recordings.
import { readFileSync } from 'node:fs'
import type { H1Role, Replay, SimEvent } from '../../src/contract'
import { IDLE_INPUT, DRAG_UNIT } from '../../src/contract'
import { createSim, isStage, runReplay, STAGES } from '../../src/sim'
import { sampleStage } from '../../src/h1/stage-sample'

function report(replay: Replay, label: string) {
  const id = replay.init.levelId
  if (!isStage(id)) throw Error('Expected ice or corona')
  const windows = Array.from({ length: 6 }, (_, i) => ({
    sec: i * 30,
    kills: 0,
    shots: 0,
    hits: 0,
    pairs: 0,
    gap: 0,
    nearest: Infinity,
  }))
  let gap = 0,
    max = 0,
    end = 0,
    min = Infinity
  const events: SimEvent[] = []
  const roles = new Map<number, H1Role>(),
    fired = new Set<number>()
  const upgrades: number[] = [],
    cores: number[] = []
  const check = runReplay(replay, {
    onStep(sim) {
      const { entities, player: p, tick } = sim.snapshot
      const row = windows[Math.floor((tick - 1) / 1800)]
      let open = false
      for (const e of entities) {
        if (e.h1) roles.set(e.id, e.h1.role)
        if (e.shootable || e.targetable) open = true
        if (e.harmful) {
          const d = Math.hypot(p.x - e.x, p.y - e.y) - e.radius - p.coreR
          row.nearest = Math.min(row.nearest, d)
          min = Math.min(min, d)
        }
      }
      gap = open ? 0 : gap + 1
      if (gap > max) {
        max = gap
        end = tick
      }
      row.gap = Math.max(row.gap, gap)
      if (p.upgradedAt === tick) upgrades.push(tick)
      events.length = 0
      sim.drainEvents(events)
      for (const e of events) {
        if (e.t === 'enemyFire') {
          fired.add(e.id)
          row.shots += e.count
        }
        if (e.t === 'volley' && e.locks === 4 && e.hits.length > 1) row.pairs++
        if (e.t === 'kill') row.kills++
        if (e.t === 'playerHit') row.hits++
        if (e.t === 'coreBreak') cores.push(tick)
      }
    },
  })
  if (!check.ok || check.warnings.length)
    throw Error('Replay failed: ' + JSON.stringify([check.mismatches, check.errors, check.warnings]))
  const count = (role: H1Role) => [...fired].filter((n) => roles.get(n) === role).length
  console.log(
    label,
    JSON.stringify({
      id,
      hashes: replay.hashes.length,
      score: check.sim.snapshot.score,
      hull: check.sim.snapshot.player.hull,
      upgrades,
      cores,
      nearest: +min.toFixed(2),
      maxGap: [end - max + 1, end, max],
      pairs: windows.reduce((n, w) => n + w.pairs, 0),
      ...(id === 'corona' ? { scribe: count('scribe'), chord: count('chord') } : {}),
    }),
  )
  if (process.argv.includes('--detail'))
    console.table(windows.map((w) => ({ ...w, nearest: +w.nearest.toFixed(2) })))
}

const files = process.argv.slice(2).filter((v) => !v.startsWith('--'))
if (files.length) for (const f of files) report(JSON.parse(readFileSync(f, 'utf8')), f)
else
  for (const id of ['ice', 'corona'] as const) {
    for (const cannon of [false, true]) report(sampleStage(id, cannon).replay, cannon ? 'cannon' : 'sweep')
    if (process.argv.includes('--waves')) console.table(STAGES[id].h1.entries)
  }

if (process.argv.includes('--idle')) {
  // One initial drag, then no input. Positions are approximate because drag deltas are quantized.
  for (const y of [140, 150, 160, 185, 300, 450, 600, 680]) {
    let unharmed = 0,
      won = 0
    for (let x = 22; x <= 458; x++) {
      const sim = createSim({ levelId: 'ice', seed: 1 })
      const { spawnX, spawnY, dragSensitivity } = sim.tuning
      sim.step({
        ...IDLE_INPUT,
        dragDx: Math.round(((x - spawnX) * DRAG_UNIT) / dragSensitivity),
        dragDy: Math.round(((y - spawnY) * DRAG_UNIT) / dragSensitivity),
      })
      const events: SimEvent[] = []
      while (sim.snapshot.status === 'playing') {
        sim.step(IDLE_INPUT)
        events.length = 0
        sim.drainEvents(events)
      }
      if (sim.snapshot.status === 'won') won++
      if (sim.snapshot.result!.hitsTaken === 0) unharmed++
    }
    console.log('ice', { y, positions: 437, won, unharmed })
  }
}
