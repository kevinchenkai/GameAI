// Obstacle positions drive both the renderer and the physics. Distances are in world units.
import { christmas, west } from './adventure.js'
import { spiral, lavaCenter } from './expansion.js'

const tau = Math.PI * 2
export const crushLevel = 3 // HUD size 4

export function makeHazards(map) {
  const list = []
  function add(kind, radius, path) {
    const h = { kind, radius, ...path, broken: false, contact: false, angle: 0 }
    position(h, 0)
    list.push(h)
  }
  function orbit(kind, radius, lane, count, speed, offset) {
    for (let i = 0; i < count; i++)
      add(kind, radius, { lane, speed, phase: offset + i * tau / count })
  }
  if (map === 1) {
    // Sweep the clear paths inside and outside the tree houses.
    orbit('log', 0.68, 7, 3, 4.6, 0.22)
    orbit('log', 0.68, 21.7, 6, -6.1, 0.64)
  } else if (map === 2) {
    for (const sign of [-1, 1]) {
      const offset = sign < 0 ? Math.PI : 0
      add('ice', 1.12, { lane: sign * 4, phase: offset + 0.16, span: 9.8 })
      add('ice', 1.12, { lane: sign * 14.6, phase: offset + 2.36, span: 12 })
      add('ice', 1.12, { lane: sign * 17.6, phase: offset + 0.4, span: 10.3, vertical: true })
    }
  } else if (map === 3) {
    // Leave the pink magnet swirls accessible on all four axes.
    for (let i = 0; i < 4; i++) {
      const a = (i + 0.5) * tau / 4
      add('gum', 1.34, { x: 7 * Math.cos(a), z: 7 * Math.sin(a) })
    }
    for (const lane of [16.8, 24.8]) {
      for (let i = 0; i < 6; i++) {
        const a = spiral(lane, i) + 0.29
        add('gum', 1.34, { x: lane * Math.cos(a), z: lane * Math.sin(a) })
      }
    }
  } else if (map === 4) {
    // Place vents beside the lava, leaving the recharge trail itself open.
    for (const d of [-23, -14, -6, 6, 14, 23]) {
      const v = lavaCenter(d) - Math.sign(d) * 3.25
      add('vent', 1.42, { x: d, z: v, phase: list.length * 0.79 })
      add('vent', 1.42, { x: -v, z: d, phase: list.length * 0.79 })
    }
  } else if (map === 5) {
    orbit('well', 1.15, 7.1, 3, -1.35, 0.22)
    orbit('well', 1.15, 16.3, 5, 2.35, 0.73)
    orbit('well', 1.15, 25.1, 6, -2.9, 0.22)
  } else if (map === west) {
    for (const lane of [-25, -14, -3, 3, 14, 25]) {
      const span = Math.abs(lane) === 25 ? 23 : 31
      for (const offset of [0, 1])
        add('tumbleweed', 0.98, { lane, span, speed: Math.sign(lane) * 7.6, phase: lane * 1.9 + offset * span })
    }
  } else if (map === christmas) {
    for (const [lane, count, speed] of [[4.6, 1, 4.6], [16, 3, -7.2], [25.1, 3, 8]]) {
      for (let i = 0; i < count; i++) {
        const train = list.length
        for (let j = 0; j < 3; j++)
          add(j ? 'wagon' : 'engine', 1, {
            train, lane, speed, phase: i * tau / count - Math.sign(speed) * j * 2.13 / lane,
          })
      }
    }
  }
  return list
}

function position(h, t) {
  if (h.kind === 'vent') {
    // For each eruption show a full second of rising warning before impact.
    const cycle = (t + h.phase) % 3.6
    h.warning = cycle >= 1.5 && cycle < 2.5 ? cycle - 1.5 : 0
    h.hot = cycle >= 2.5
    h.jet = h.hot ? Math.min(1, (cycle - 2.5) * 6, (3.6 - cycle) * 6) : 0
  } else if (h.kind === 'tumbleweed') {
    const width = h.span * 2
    h.x = ((h.phase + t * h.speed + h.span) % width + width) % width - h.span
    h.z = h.lane + 0.51 * Math.sin(h.x * 0.45)
    h.angle = -t * h.speed
  } else if (h.kind === 'ice') {
    const a = h.phase + 9.8 * t / h.span
    const p = h.span * Math.sin(a)
    h.x = h.vertical ? h.lane : p
    h.z = h.vertical ? p : h.lane
    h.glide = Math.cos(a) >= 0 ? 1 : -1
    h.angle = (h.vertical ? 0 : Math.PI / 2) + (h.glide < 0 ? Math.PI : 0)
  } else if (h.speed) {
    const a = h.phase + t * h.speed / h.lane
    h.x = h.lane * Math.cos(a)
    h.z = h.lane * Math.sin(a)
    h.angle = -a + (h.speed < 0 ? Math.PI : 0)
  }
}

export function stepHazards(run, dt) {
  run.hazardTime += dt
  const big = run.level >= crushLevel
  for (const h of run.hazards) {
    if (h.broken) continue
    position(h, run.hazardTime)
    const dx = run.x - h.x, dz = run.z - h.z
    let x = dx, z = dz
    if (h.kind === 'log') {
      const along = Math.max(-1.08, Math.min(1.08, (dx * h.x + dz * h.z) / h.lane))
      x -= along * h.x / h.lane
      z -= along * h.z / h.lane
    }
    const d = Math.hypot(x, z)
    const radius = h.radius + run.r * 0.72
    if (h.train !== undefined) {
      // Re-arm the engine and wagons as a unit once the train has passed.
      const engine = run.hazards[h.train]
      if (h === engine && d > 7.6) engine.contact = false
      if (!big && engine.contact) continue
    } else if (d > radius + 0.65) h.contact = false
    if (run.spring > 0.12) continue
    if (big) {
      if (d <= radius) {
        h.broken = true
        if (h.train !== undefined)
          for (const car of run.hazards) if (car.train === h.train) car.broken = true
        run.events.push({ type: 'smash', it: h })
      }
      continue
    }
    if (h.kind === 'well') {
      // A radial pull with a sideways curl. Even a small monster can steer out.
      if (d < 4 && !run.boost) {
        const force = Math.min(1, 4 - d) * 54 * dt / Math.max(0.75, d)
        run.vx -= (x - z * 0.42) * force
        run.vz -= (z + x * 0.42) * force
        if (!h.contact && d < radius) {
          h.contact = true
          run.events.push({ type: 'hazard' })
        }
      }
      continue
    }
    if (d > radius || h.contact || run.bumpAge < 0.85) continue
    if (h.kind === 'vent' && !h.hot) continue
    if (h.kind === 'gum') {
      if (run.boost) continue
      run.sticky = 0.56
    } else if (h.kind === 'tumbleweed') {
      run.cool = Math.max(run.cool, Math.min(1.4, run.hero.cool))
      run.vx = Math.sign(h.speed) * 14
      run.vz *= 0.4
    } else if (h.kind === 'ice') {
      run.skid = 0.42
      run.vx = h.vertical ? run.vx * 0.35 : h.glide * 12
      run.vz = h.vertical ? h.glide * 12 : run.vz * 0.35
    } else if (h.train !== undefined) {
      // The whole train counts as one contact. The wagons cannot pin the player.
      run.hazards[h.train].contact = true
      run.vx = 20 * Math.sin(h.angle)
      run.vz = 20 * Math.cos(h.angle)
    } else {
      const kick = h.kind === 'vent' ? 23 : 14
      run.vx = kick * (d ? x / d : Math.sin(h.angle))
      run.vz = kick * (d ? z / d : Math.cos(h.angle))
    }
    if (h.train === undefined) h.contact = true
    run.bumpAge = 0
    run.boost = 0
    run.events.push({ type: 'hazard' })
  }
}
