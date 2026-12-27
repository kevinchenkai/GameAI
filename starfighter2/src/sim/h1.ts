import type { EntityKind, H1Role, H1Unit } from '../contract'
import type { Entity, World } from './world'
import { gatePositions, type Encounter, type Entry } from './data/h1'

// Existing collision classes keep the public M1 catalog unchanged. Roles, not skins,
// select the short encounter's movement, attacks, scoring and placeholder models.
const stats: Record<H1Role, [EntityKind, number, number, number]> = {
  skim: ['drone', 3, 13, 100],
  shutter: ['drone', 7, 18, 200],
  crook: ['dart', 6, 15, 175],
  glider: ['drone', 4, 14, 125],
  chord: ['drone', 12, 21, 300],
  scribe: ['drone', 6, 14, 200],
  mooring: ['turret', 2, 16, 200],
  relay: ['turret', 2, 16, 200],
  breaker: ['gunship', 200, 52, 500],
  eclipse: ['gunship', 240, 52, 600],
  socket: ['core', 4, 16, 0],
}
export const roleScore = (role: H1Role) => stats[role][3]
const clamp = (n: number) => Math.max(0, Math.min(n, 1))

function unit(
  w: World,
  role: H1Role,
  born: number,
  x: number,
  y: number,
  group = 0,
  side: H1Unit['side'] = 0,
) {
  const [kind, hp, radius] = stats[role]
  const lower = kind === 'core' || kind === 'turret'
  const e = w.spawn(kind, lower ? 'below' : 'plane', x, y)
  e.hp = e.hpMax = hp
  if (lower) e.lockHp = hp
  e.radius = radius
  e.h1 = { role, born, origin: x, side, group, warnAt: 0, fireAt: 0, sealedUntil: 0, stopped: false }
  return e
}

function spawn(w: World, { role, at, x, group }: Entry) {
  if (role === 'breaker' || role === 'eclipse') {
    const ship = unit(w, role, at, x, 150)
    for (const side of role === 'breaker' ? ([0] as const) : ([-1, 1] as const)) {
      const core = unit(w, 'socket', at, x + 92 * side, side ? 192 : 202, 0, side)
      core.flagship = true
      core.parent = ship.id
      if (!side) core.hp = core.hpMax = core.lockHp = 6
    }
    return
  }
  const y = role === 'shutter' ? 134 : role === 'scribe' || role === 'chord' ? 144 : -27
  const e = unit(w, role, at, x, y, group)
  if (w.level.h1?.revised) {
    // C: the first needle and fork each minute show their move. Others remain interceptable.
    if (role === 'scribe' && [330, 3600, 7220].includes(at)) e.h1!.sealedUntil = at + 114
    if (role === 'chord' && [2160, 3890, 7642].includes(at)) e.h1!.sealedUntil = at + 120
  }
  if (role === 'glider' && !w.level.h1?.legacy) {
    // Each decoy arrives 50 ticks after its Scribe sampled. If the Scribe was
    // intercepted, fly the ordinary arc instead. Never sample the pilot again.
    const source = w.entities.find((o) => !o.dead && o.h1?.role === 'scribe' && o.h1.warnAt === at - 50)
    const point = source?.h1?.aim
    if (source && point && point.y > 160) {
      const dx = point.x - source.x,
        dy = point.y - 160
      const flight = Math.floor(Math.sqrt(dx * dx + dy * dy) / 3.5)
      // 54 ticks of warning plus travel. Start turning 31 ticks before impact.
      e.h1!.lure = { x: point.x, y: Math.min(360, point.y - 56), approach: Math.max(45, flight - 27) }
    }
  }
}

function shot(w: World, e: Entity, x: number, y: number, vx: number, vy: number) {
  const b = w.spawn('bullet', 'plane', x, y)
  b.owner = e.id
  if (e.h1?.aim) b.echoPoint = { ...e.h1.aim }
  if (e.h1?.group) b.gateGroup = e.h1.group
  b.vx = vx
  b.vy = vy
  b.harmful = true
  b.behavior = { type: 'linear' }
}
function row(w: World, e: Entity, centres: readonly number[], y: number) {
  if (w.level.h1?.legacy ? w.player.y - y < 96 : w.player.y <= y) return
  for (const x of centres) {
    for (const dx of [-24, 0, 24]) shot(w, e, x + dx, y, 0, 3)
    w.emit({ t: 'enemyFire', tick: w.tick, id: e.id, x, y, pattern: 'gate', count: 3 })
  }
}

// The aim point stays fixed through both shots. Never sample again on the echo.
function aim(w: World, e: Entity, a: H1Unit, t: number, start: number, lead: number, y: number) {
  if (t === start) {
    a.aim = { x: w.player.x, y: w.player.y }
    a.warnAt = start
    a.fireAt = start + lead
  }
  const dest = a.aim
  if (!dest || (t !== a.fireAt && t !== a.fireAt + 18)) return
  const dx = dest.x - e.x,
    dy = dest.y - y
  if (dy > 0 && (!w.level.h1?.legacy || w.player.y - y >= 96) && e.x >= 0 && e.x <= 480) {
    const k = 3.5 / Math.sqrt(dx * dx + dy * dy)
    shot(w, e, e.x, y, k * dx, k * dy)
    w.emit({ t: 'enemyFire', tick: w.tick, id: e.id, x: e.x, y, pattern: 'echo', count: 1 })
  }
  if (t === a.fireAt + 18) a.aim = undefined
}

// Fork guns fire simultaneously from two fixed muzzles at one previously sampled point.
function crossFire(w: World, e: Entity, a: H1Unit, t: number) {
  if (t === a.born + 60) {
    a.aim = { x: w.player.x, y: w.player.y }
    a.warnAt = t
    a.fireAt = t + 60
  }
  if (!a.aim || t !== a.fireAt) return
  const dy = a.aim.y - 160
  if (dy > 0)
    for (const x of [e.x - 36, e.x + 36]) {
      const dx = a.aim.x - x
      const k = 3.5 / Math.sqrt(dx * dx + dy * dy)
      shot(w, e, x, 160, k * dx, k * dy)
      w.emit({ t: 'enemyFire', tick: w.tick, id: e.id, x, y: 160, pattern: 'echo', count: 1 })
    }
  a.aim = undefined
}

function relay(w: World, e: Entity, a: H1Unit, t: number) {
  a.warnAt = a.born + 144
  a.fireAt = a.warnAt + 18
  if (t !== a.fireAt) return
  // Spawn before updateEntities, one movement behind the scrolling socket.
  // The common flak system advances age and position once on the birth tick.
  const b = w.spawn('flak', 'plane', e.x, e.py)
  b.age = -1
  b.owner = e.id
  b.trans = 0
  b.transKind = 2
  b.behavior = { type: 'flak', riseTicks: 36, speed: 160 / 60 }
  w.emit({ t: 'enemyFire', tick: w.tick, x: e.x, y: e.y, id: e.id, pattern: 'flak', count: 1 })
}

function capital(w: World, e: Entity, a: H1Unit, t: number) {
  const ice = a.role === 'breaker' || (a.role === 'socket' && !a.side)
  const activeAt = ice ? 9312 : 9360
  const enter = clamp((t - a.born + 1) / (ice ? 19 : 121))
  e.trans = enter
  if (t >= 10560) {
    if (a.role !== 'socket') e.x -= 3
    else e.x = (w.find(e.parent)?.x ?? 240) + a.side * 92
    return
  }
  if (a.role === 'socket') {
    e.targetable = t >= (ice ? 9420 : 9360) && t >= a.sealedUntil
    if (!ice) {
      const first = a.side < 0 ? 9300 : 9372
      const start = first + 180 * Math.floor((t - first) / 180)
      if (t >= first) aim(w, e, a, t, start, 60, 180)
    }
    return
  }
  e.harmful = e.shootable = t >= activeAt
  if (ice) {
    const n = Math.max(0, Math.ceil((t - 9312) / 108))
    if (!w.level.h1?.legacy && 9312 + 108 * n >= 10560) {
      a.fireAt = a.warnAt = 0
      return
    }
    a.fireAt = 9312 + 108 * n
    a.warnAt = a.fireAt - 54
    if (t === a.fireAt) row(w, e, gatePositions(n), 180)
  }
}

function move(w: World, e: Entity, a: H1Unit, t: number) {
  const dt = t - a.born
  if (a.role === 'socket' || a.role === 'breaker' || a.role === 'eclipse') return capital(w, e, a, t)
  if (a.role === 'mooring' || a.role === 'relay') {
    e.y = (dt - 18) * 1.5
    a.sealedUntil = a.born + (a.group ? (a.group % 2 ? 220 : 276) : 18)
    if (a.role === 'relay' && a.born !== 582 && w.level.id === 'corona') relay(w, e, a, t)
    e.targetable = t >= a.sealedUntil && e.y <= 720
    return
  }
  e.trans = clamp((dt + 1) / 31)
  e.harmful = e.shootable = dt >= 30
  if (t < a.sealedUntil) e.shootable = false
  const dir = a.origin < 240 ? 1 : -1
  switch (a.role) {
    case 'skim': {
      const u = clamp(dt / 222)
      // The last six dive along the edge, bank across the lane and exit opposite.
      const late = w.level.h1?.revised && a.born >= 9600
      // Ease into and out of the 5 px/tick crossing over ten ticks on each bank.
      const d = Math.max(0, Math.min(dt - 50, 84))
      const travel = d < 10 ? d * d / 4 : d > 74 ? 370 - (84 - d) ** 2 / 4 : (d - 5) * 5
      e.x = late
        ? a.origin + dir * travel
        : a.origin + dir * 360 * u * (2 - u)
      e.y = -27 + dt * 3.5
      break
    }
    case 'shutter': {
      const first = a.born + (a.born === 9024 ? 96 : 120)
      const last = first + (a.group ? 108 : 0)
      a.fireAt = t <= first ? first : last
      a.warnAt = a.fireAt - 54
      e.shootable = t >= first || a.stopped
      a.sealedUntil = a.stopped ? 0 : first
      if (!a.stopped && t === a.fireAt) row(w, e, [e.x], 150)
      if (t > last + 20) e.y -= 4
      break
    }
    case 'crook': {
      a.warnAt = a.born + 60
      a.fireAt = a.warnAt + 54
      // A high pass approaches from just outside the field. The arrows give
      // even a corner pilot the full 54 ticks before the blade crosses the edge.
      const high = w.level.h1?.revised && [3680, 5540, 7360, 8610].includes(a.born)
      const lower = w.level.h1?.staggered && (a.born === 5540 || a.born === 8610)
      const lane = high ? (lower ? 166 : 150) : dir === 1 ? 360 : 456
      e.y = -27 + (lane + 27) * clamp(dt / 60)
      // The following pair turns in below the escape corridor (y > 340).
      // Reach x=420 by the warning, so both the hull and its windup are visible.
      const returnLeg = w.level.h1?.staggered && (a.born === 3810 || a.born === 8730)
      const entry = returnLeg ? a.origin - 61 * clamp((dt - 46) / 14) : a.origin
      e.x = (high ? a.origin - dir * 37 : entry) + dir * 3.5 * Math.max(0, t - a.fireAt)
      break
    }
    case 'glider': {
      const oldArc = w.level.h1?.legacy && [440, 860, 1190, 1262, 1730, 1802].includes(a.born)
      const duration = a.lure?.approach ?? (oldArc ? 50 : 108)
      a.warnAt = a.born + duration
      a.fireAt = a.warnAt + 48
      const u = clamp(Math.min(dt, 2 * duration + 48 - dt) / duration)
      const goal =
        a.lure?.x ?? (oldArc ? ([440, 1190, 1802].includes(a.born) ? 196 : 284) : dir === 1 ? 180 : 300)
      e.x = a.origin + (goal - a.origin) * u * u
      e.y = -27 + ((a.lure?.y ?? 360) + 27) * u
      if (dt > 2 * duration + 48) e.y -= (dt - 2 * duration - 48) * 5
      break
    }
    case 'chord':
      crossFire(w, e, a, t)
      if (dt > 155) e.y -= 4
      break
    case 'scribe':
      aim(w, e, a, t, a.born + 60, 54, 160)
      if (dt > 155) e.y -= 4
      break
  }
  if (e.y < -60) w.despawn(e, 'offscreen')
}

export function advanceEncounter(w: World, c: Encounter) {
  const t = c.offset + w.tick
  while (w.cursor < c.entries.length && c.entries[w.cursor].at <= t) spawn(w, c.entries[w.cursor++])
  for (const e of w.entities) if (e.h1 && !e.dead) move(w, e, e.h1, t)
}

export function stopEncounter(w: World) {
  for (const e of w.entities) {
    if (e.kind !== 'gunship' && e.kind !== 'core') continue
    e.shootable = e.targetable = e.harmful = false
    if (e.locks) w.releaseLocks(e)
    if (e.h1) {
      e.h1.aim = undefined
      e.h1.stopped = true
    }
  }
}
