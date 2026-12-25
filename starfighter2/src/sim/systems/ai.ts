import { BASTION_GUN_X, FIELD_H, FIELD_W, PIKE_WARNING_TICKS } from '../../contract'
import { DEG, TWO_PI, dcos, dsin } from '../core/math'
import type { DroneSpec, GunshipSpec, MineSpec, SpawnSpec, TurretSpec } from '../data/levels'
import type { Entity, World } from '../world'

// ---------- 刷出 ----------

export function spawnFromSpec(w: World, spec: SpawnSpec) {
  switch (spec.type) {
    case 'gunship': return spawnGunship(w, spec)
    case 'drone': return spawnDrone(w, spec)
    case 'mine': return spawnMine(w, spec)
    case 'turret': return spawnTurret(w, spec)
  }
}

function beginEntry(e: Entity, ticks: number) {
  if (ticks > 0) {
    e.trans = 0
    e.transKind = 1
    e.enterTicks = ticks
  }
}

function spawnGunship(w: World, s: GunshipSpec) {
  const ship = w.spawn('gunship', 'plane', s.x, s.y)
  ship.hp = ship.hpMax = s.hp
  ship.behavior = { type: 'gunship', spec: s, x0: s.x, arrived: -1, volleys: 0, retreating: false }
  ship.fireTimer = s.enterTicks + s.firstFire
  beginEntry(ship, s.enterTicks)
  const core = w.spawn('core', 'below', s.x + s.core.dx, s.y + s.core.dy)
  core.hp = core.hpMax = core.lockHp = s.core.hp
  core.parent = ship.id
  if (s.name === 'flagship') core.flagship = true
  core.behavior = { type: 'attached', dx: s.core.dx, dy: s.core.dy }
  beginEntry(core, s.enterTicks)
  if (s.enterTicks <= 0) { activate(ship); activate(core) }
  return ship
}

function spawnDrone(w: World, s: DroneSpec) {
  const e = w.spawn(s.kind ?? 'drone', 'plane', s.x, s.y)
  if (s.hp) e.hp = e.hpMax = s.hp
  e.behavior = { type: 'drone', spec: s, x0: s.x }
  e.fireTimer = s.fire ? s.enterTicks + s.fire.first : -1
  beginEntry(e, s.enterTicks)
  if (s.enterTicks <= 0) activate(e)
  return e
}

function spawnMine(w: World, s: MineSpec) {
  const e = w.spawn('mine', 'below', s.x, s.y)
  e.behavior = { type: 'scroll' }
  activate(e)
  return e
}

function spawnTurret(w: World, s: TurretSpec) {
  const e = w.spawn('turret', 'below', s.x, s.y)
  e.behavior = { type: 'turret', spec: s, onField: -1 }
  activate(e)
  e.targetable = false // 进入战场后由卷动逻辑打开
  return e
}

/** 过渡完成：按种类打开判定。 */
function activate(e: Entity) {
  e.trans = 1
  e.transKind = 0
  switch (e.kind) {
    case 'drone': case 'dart': case 'manta': case 'pike': case 'bastion': case 'gunship':
      e.shootable = e.contact = e.harmful = true
      break
    case 'core': case 'mine': case 'turret':
      e.targetable = true
      break
    default:
      break
  }
}

// ---------- 每 tick 行为（敌人先开火，后运动） ----------

export function updateEntities(w: World) {
  const list = w.entities
  const n = list.length // 本 tick 新生成的子弹在下面的运动循环里移动
  for (let i = 0; i < n; i++) {
    const e = list[i]
    if (e.dead) continue
    e.age++
    if (e.hitFlash > 0) e.hitFlash--
    if (e.transKind === 1) {
      e.trans = Math.min(1, e.age / Math.max(1, e.enterTicks))
      if (e.trans >= 1) activate(e)
    }
    const b = e.behavior
    if (b.type === 'gunship') updateGunship(w, e, b)
    else if (b.type === 'drone') updateDrone(w, e, b.spec, b.x0)
    else if (b.type === 'turret') updateTurret(w, e, b)
  }
  for (let i = 0; i < list.length; i++) {
    const e = list[i]
    if (e.dead) continue
    const b = e.behavior
    if (b.type === 'linear') { e.x += e.vx; e.y += e.vy }
    else if (b.type === 'scroll' || b.type === 'turret') {
      e.y += w.tuning.scrollBelow
      e.targetable = e.y >= 0 && e.y <= FIELD_H
    } else if (b.type === 'flak') updateFlak(w, e, b)
  }
  // 挂载物最后跟随父实体，确保读到父实体本 tick 的新位置。
  for (let i = 0; i < list.length; i++) {
    const e = list[i]
    if (e.dead || e.behavior.type !== 'attached') continue
    const parent = w.find(e.parent)
    if (!parent) { w.despawn(e, 'killed'); continue }
    e.x = parent.x + e.behavior.dx
    e.y = parent.y + e.behavior.dy
  }
}

type GunshipBehavior = Extract<Entity['behavior'], { type: 'gunship' }>

function updateGunship(w: World, e: Entity, b: GunshipBehavior) {
  const s = b.spec
  if (e.trans < 1) return
  const t = e.age - s.enterTicks // 到达后的 tick
  if (b.arrived < 0) b.arrived = w.tick
  if (!b.retreating && t >= s.retreatAfter) {
    b.retreating = true
    e.fireTimer = -1
  }
  // 先开火，再运动。
  if (!b.retreating && t >= s.firstFire && (t - s.firstFire) % s.fireInterval === 0) fireFan(w, e, b)
  if (!b.retreating) e.fireTimer = t < s.firstFire ? s.firstFire - t : s.fireInterval - ((t - s.firstFire) % s.fireInterval)
  // fireIn（只读显示，不入哈希）：fireTimer 指向的那一发若落在撤离时刻或之后，上面的撤离判定会先停火，
  // 所以它不会发生，报 -1。fireTimer 本身保持原样（参与哈希）。
  e.fireIn = !b.retreating && t + e.fireTimer < s.retreatAfter ? e.fireTimer : -1
  const ox = e.x, oy = e.y
  if (b.retreating) {
    e.x += s.retreatVx
  } else {
    e.y = Math.min(s.stopY, s.y + s.advance * t)
    e.x = b.x0 + s.swayAmp * dsin(TWO_PI * t / s.swayPeriod)
  }
  e.vx = e.x - ox
  e.vy = e.y - oy
}

function fireFan(w: World, ship: Entity, b: GunshipBehavior) {
  const f = b.spec.fan
  b.volleys++
  const mx = ship.x, my = ship.y + b.spec.muzzleY
  let ux = 0, uy = 1
  if (b.volleys >= f.aimFrom) {
    const dx = w.player.x - mx, dy = w.player.y - my
    const len = Math.sqrt(dx * dx + dy * dy)
    if (len > 1e-6) { ux = dx / len; uy = dy / len }
  }
  const step = f.count > 1 ? f.spread / (f.count - 1) : 0
  const mid = (f.count - 1) / 2
  let fired = 0
  for (let i = 0; i < f.count; i++) {
    if (b.volleys <= f.gapVolleys && i === mid) continue
    const off = (-f.spread / 2 + i * step) * DEG
    const c = dcos(off), sn = dsin(off)
    const bullet = w.spawn('bullet', 'plane', mx, my)
    bullet.owner = ship.id
    bullet.vx = (ux * c - uy * sn) * f.speed
    bullet.vy = (ux * sn + uy * c) * f.speed
    bullet.behavior = { type: 'linear' }
    bullet.harmful = true
    fired++
  }
  w.emit({ t: 'enemyFire', tick: w.tick, x: mx, y: my, id: ship.id, pattern: b.volleys >= f.aimFrom ? 'fan-aimed' : 'fan', count: fired })
}

// Fixed once on arrival. The reticle can move freely during the whole warning.
function updatePike(w: World, e: Entity, speed: number) {
  if (!e.dash) {
    const dx = w.player.x - e.x, dy = Math.max(92, w.player.y - e.y)
    const scale = speed / Math.sqrt(dx * dx + dy * dy)
    e.dash = { vx: dx * scale, vy: dy * scale, inTicks: PIKE_WARNING_TICKS }
    return
  }
  if (e.dash.inTicks > 0) e.dash = { ...e.dash, inTicks: e.dash.inTicks - 1 }
  if (e.dash.inTicks > 0) return
  e.vx = e.dash.vx
  e.vy = e.dash.vy
  e.x += e.vx
  e.y += e.vy
}

function fireWing(w: World, e: Entity, speed: number) {
  const twin = e.kind === 'bastion'
  const my = e.y + (twin ? 16 : 12)
  // No surprise rounds from a point-blank or partially offscreen weapon.
  if (my > w.player.y - 96 || e.x < 16 || e.x > FIELD_W - 16) return
  for (let i = -1; i <= 1; i++) {
    if (twin && !i) continue
    const angle = twin ? 0 : i * 24 * DEG
    const bullet = w.spawn('bullet', 'plane', e.x + (twin ? i * BASTION_GUN_X : 0), my)
    bullet.owner = e.id
    bullet.vx = dsin(angle) * speed
    bullet.vy = dcos(angle) * speed
    bullet.behavior = { type: 'linear' }
    bullet.harmful = true
  }
  w.emit({ t: 'enemyFire', tick: w.tick, id: e.id, x: e.x, y: my,
    pattern: twin ? 'twin' : 'trident', count: twin ? 2 : 3 })
}

function updateDrone(w: World, e: Entity, s: DroneSpec, x0: number) {
  if (e.trans < 1) return
  if (e.kind === 'pike') return updatePike(w, e, s.vy)
  const t = e.age - s.enterTicks
  const ox = e.x, oy = e.y
  // 先开火，再运动。
  if (s.fire && t >= s.fire.first && (t - s.fire.first) % s.fire.interval === 0) {
    const p = w.player
    const onField = e.x > 0 && e.x < FIELD_W && e.y > 0 && e.y < p.y - 60
    if (e.kind === 'manta' || e.kind === 'bastion') fireWing(w, e, s.fire.speed)
    else if (onField) {
      const dx = p.x - e.x, dy = p.y - e.y
      const len = Math.sqrt(dx * dx + dy * dy)
      const bullet = w.spawn('bullet', 'plane', e.x, e.y + 10)
      bullet.owner = e.id
      bullet.vx = dx / len * s.fire.speed
      bullet.vy = dy / len * s.fire.speed
      bullet.behavior = { type: 'linear' }
      bullet.harmful = true
      w.emit({ t: 'enemyFire', tick: w.tick, x: e.x, y: e.y, id: e.id, pattern: 'aimed', count: 1 })
    }
  }
  if (s.fire) e.fireTimer = t < s.fire.first ? s.fire.first - t : s.fire.interval - ((t - s.fire.first) % s.fire.interval)
  e.x = x0 + s.vx * t + (s.swayAmp ? s.swayAmp * dsin(TWO_PI * t / s.swayPeriod) : 0)
  e.y = s.y + s.vy * t
  e.vx = e.x - ox
  e.vy = e.y - oy
}

// ---------- 炮台与浮升弹 ----------

type TurretBehavior = Extract<Entity['behavior'], { type: 'turret' }>
type FlakBehavior = Extract<Entity['behavior'], { type: 'flak' }>

/** 炮台进入战场后多久算「在场」（逻辑像素）。 */
const TURRET_FIELD_TOP = 20
/** 玩家机心离炮台小于此距离时炮台不开火（照常计时，跳过这一发）。 */
export const TURRET_HOLD_RADIUS = 72
/** 浮升弹转实时离机心小于此距离则无害消散。 */
export const FLAK_FIZZLE_RADIUS = 48

function updateTurret(w: World, e: Entity, b: TurretBehavior) {
  const s = b.spec
  const inField = e.y >= TURRET_FIELD_TOP && e.y <= FIELD_H - TURRET_FIELD_TOP
  if (b.onField < 0) {
    if (!inField) return
    b.onField = 0
  } else b.onField++
  const t = b.onField - s.first
  e.fireTimer = t < 0 ? -t : s.interval - (t % s.interval)
  if (!inField || t < 0 || t % s.interval !== 0) return
  const p = w.player
  const dx = p.x - e.x, dy = p.y - e.y
  if (dx * dx + dy * dy < TURRET_HOLD_RADIUS * TURRET_HOLD_RADIUS) return
  const flak = w.spawn('flak', 'plane', e.x, e.y)
  flak.owner = e.id
  flak.trans = 0
  flak.transKind = 2
  flak.behavior = { type: 'flak', riseTicks: s.riseTicks, speed: s.speed }
  w.emit({ t: 'enemyFire', tick: w.tick, x: e.x, y: e.y, id: e.id, pattern: 'flak', count: 1 })
}

/** 浮升：随下层卷动、无害；到时转实并朝玩家当时的位置飞，太近则消散。 */
function updateFlak(w: World, e: Entity, b: FlakBehavior) {
  e.y += w.tuning.scrollBelow
  e.trans = Math.min(1, e.age / b.riseTicks)
  if (e.trans < 1) return
  const p = w.player
  const dx = p.x - e.x, dy = p.y - e.y
  const d2 = dx * dx + dy * dy
  if (d2 < FLAK_FIZZLE_RADIUS * FLAK_FIZZLE_RADIUS) {
    w.despawn(e, 'fizzle')
    return
  }
  const len = Math.sqrt(d2)
  e.vx = dx / len * b.speed
  e.vy = dy / len * b.speed
  e.transKind = 0
  e.harmful = true
  e.behavior = { type: 'linear' }
  w.emit({ t: 'flakSolid', tick: w.tick, x: e.x, y: e.y, id: e.id })
}

// ---------- 离屏清理 ----------

export function cleanupOffscreen(w: World) {
  for (const e of w.entities) {
    if (e.dead) continue
    let out = false
    switch (e.kind) {
      case 'shot': out = e.y < -20 || e.x < -20 || e.x > FIELD_W + 20; break
      case 'bullet': case 'flak': out = e.x < -20 || e.x > FIELD_W + 20 || e.y < -20 || e.y > FIELD_H + 20; break
      case 'drone': case 'dart': case 'manta': case 'pike': case 'bastion': out = e.trans >= 1 && (e.x < -60 || e.x > FIELD_W + 60 || e.y > FIELD_H + 60); break
      case 'gunship': out = e.x < -100 || e.x > FIELD_W + 100 || e.y > FIELD_H + 100; break
      case 'mine': case 'turret': out = e.y > FIELD_H + 40; break
      default: break
    }
    if (out) w.despawn(e, 'offscreen')
  }
}
