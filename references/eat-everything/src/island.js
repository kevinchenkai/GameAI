import { heroes, maps, wildLayout, flowers, icy, chasePoint } from './adventure.js'
import { expansionLayout, lava, swirlPads } from './expansion.js'
import { makeHazards, stepHazards, crushLevel } from './hazards.js'
// The simulation has no DOM or renderer dependency. One world unit is about a metre.
export const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n))
export const mix = (a, b, f) => a + (b - a) * f
export const PI = Math.PI,
  TAU = 2 * PI
export function random(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
export const levels = [
  { mass: 0, size: 0.91, speed: 6.9, eats: 'Snacks', next: 'Street stuff' },
  { mass: 7, size: 1.32, speed: 8.5, eats: 'Street stuff', next: 'Cars & trees' },
  { mass: 39, size: 1.98, speed: 10.8, eats: 'Cars & trees', next: 'Shops' },
  { mass: 155, size: 3.15, speed: 13.4, eats: 'Shops', next: 'Towers' },
  { mass: 414, size: 4.85, speed: 17, eats: 'Towers', next: 'Mega burger' },
  { mass: 1040, size: 5.86, speed: 18, eats: 'The island', next: 'Catch the burger!' },
]
export const dashTime = 2.25
// Traffic shrinks away at the shore before wrapping to the opposite road.
export const carScale = (x, z) => clamp((31.5 - Math.max(Math.abs(x), Math.abs(z))) / 1.84, 0.001, 1)
// Only the visual swallow is delayed. Collision, mass and XP settle on contact.
export const biteDuration = (tier) => tier === 4 ? 0.46 : tier === 3 ? 0.38 : 0.265
const snacks = ['burger', 'donut', 'fries', 'pizza', 'soda']
const shops = ['burgerShop', 'donutShop', 'pizzaShop', 'friesShop', 'sodaShop']
const streets = [-21, 0, 21]
const biteXP = [1, 2, 4, 8, 12],
  calories = [1, 3, 8, 21, 47]

export function populate(seed = 1, map = 0, hazards = makeHazards(map)) {
  const rnd = random(seed),
    items = []
  const pick = (list) => list[Math.floor(rnd() * list.length)]
  function put(kind, x, z, tier, r, h, angle = 0, s = 1) {
    const obj = {
      id: items.length,
      kind,
      x,
      z,
      tier,
      r,
      h,
      angle,
      s,
      phase: TAU * rnd(),
      state: 0,
      age: 0,
      dx: 0,
      dz: 0,
    }
    items.push(obj)
    return obj
  }
  if (map) {
    if (map >= 3) expansionLayout(map, rnd, put, maps[map].food, hazards)
    else wildLayout(map, rnd, put)
    return items
  }
  function food(x, z, kind = pick(snacks)) {
    return put(kind, x, z, 0, 0.39, 0.89, (rnd() - 0.5) * 1.65, 0.89 + rnd() * 0.2)
  }
  // Inner blocks have four independent plots. Outlying towers leave a walkable beach.
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      // Rotate all five businesses through each neighborhood. The shops across
      // the first intersection are always the burger grill and donut bakery.
      let shop = (sx > 0 ? 1 : 0) + (sz > 0 ? 2 : 0)
      for (const x of [7.65, 13.45, 28])
        for (const z of [7.65, 13.45, 28]) {
          const tall =
            (x === 13.45 && z === 13.45) ||
            (x === 28 && z === 28) ||
            (x === 28 && z === 7.65) ||
            (z === 28 && x === 13.45)
          const s = tall ? 0.85 + rnd() * 0.23 : 0.93 + rnd() * 0.075
          const yaw = x > z && z !== 7.65 ? (-sx * PI) / 2 : sz === 1 ? PI : 0
          const kind = tall ? pick(['aqua', 'berry', 'sky']) : shops[shop % shops.length]
          if (!tall) shop += 2
          put(
            kind,
            x * sx,
            z * sz,
            tall ? 4 : 3,
            2.53 * s,
            (tall ? 10.6 : 7.2) * s,
            tall ? yaw : 0,
            s,
          )
        }
      for (const k of [6.4, 14.6, 26.6]) {
        put('palm', sx * (k === 6.4 ? 10.5 : k), sz * 4.05, 2, 0.61, 3.7, rnd() * TAU)
        put('palm', sx * 4.05, sz * k, 2, 0.61, 3.7, rnd() * TAU)
      }
      for (const k of [2.5, 9, 16.6, 23.8, 30.8]) {
        put('palm', sx * k, sz * 31.7, 2, 0.6, 3.6, rnd() * TAU)
        put('palm', sx * 31.7, sz * k, 2, 0.6, 3.6, rnd() * TAU)
      }
      for (const [x, z] of [
        [2.9, 3.55],
        [3.55, 2.9],
        [3.2, 9],
        [3.25, 11.1],
        [3.1, 16.4],
        [3.15, 24.7],
        [3.2, 29],
        [18, 10],
        [18, 12],
        [18, 16.4],
        [18, 25.4],
        [24, 4],
        [24, 16.5],
        [24, 13.8],
        [24, 27.1],
        [18, 29.9],
      ]) {
        put(pick(['cone', 'cone', 'can', 'hydrant']), x * sx, z * sz, 1, 0.45, 1.34, rnd() * PI)
        if (x !== 2.9 && x !== 3.55)
          put(pick(['cone', 'can', 'hydrant']), z * sx, x * sz, 1, 0.45, 1.34, rnd() * PI)
      }
    }
  // Trails, rather than isolated pickups, make fast routes possible in all directions.
  for (let axis = 0; axis < 2; axis++)
    for (const lane of streets) {
      for (let i = -15; i <= 15; i++) {
        if (!i && lane === 0) continue
        const t = 2.02 * i
        const offset = lane + Math.sin(i * 0.67 + lane) * 1.03 + (rnd() - 0.5) * 0.3
        if (axis === 1 && lane !== 0 && Math.abs(Math.abs(t) - 21) < 1.7) continue
        food(axis ? t : offset, axis ? offset : t)
        if (i % 3 === 0 && Math.abs(t) > 4) food(axis ? t : lane - 1.85, axis ? lane + 1.85 : t)
      }
    }
  for (const [x, z, type] of [
    [-1.8, -1.54, 'burger'],
    [1.8, -1.6, 'fries'],
    [1.7, 1.55, 'donut'],
    [-1.8, 1.52, 'pizza'],
  ])
    food(x, z, type)
  // Offset perpendicular traffic by half a block so cars clear the junction before cross traffic.
  for (const side of [-1, 1])
    for (const lane of [-21, 21])
      for (let i = -1; i <= 1; i++) {
        const v = 3.73 * side,
          p = i * 21
        const a = put(
          pick(['cab', 'corvette', 'mini']),
          lane + side * 1.55,
          p + side * 4.8,
          2,
          1.18,
          1.41,
          side < 0 ? PI : 0,
        )
        const b = put(
          pick(['cab', 'corvette', 'mini']),
          p - side * 5.7,
          lane - side * 1.55,
          2,
          1.18,
          1.41,
          (side * PI) / 2,
        )
        a.dz = v
        b.dx = v
      }
  // Parked cars along the central avenue.
  for (const side of [-1, 1])
    for (const k of [7.4, 14.2, 26]) {
      put(
        k === 7.4 ? 'cab' : pick(['mini', 'corvette']),
        side * 2.15,
        -side * k,
        2,
        1.19,
        1.41,
        side > 0 ? 0 : PI,
      )
      put(pick(['cab', 'mini', 'corvette']), side * k, side * 2.1, 2, 1.19, 1.41, (side * PI) / 2)
    }
  return items
}
export class Run {
  constructor(seed = 1, map = 0, character = 0) {
    this.map = map
    this.stage = maps[map]
    this.character = character
    this.hero = heroes[character]
    this.hazards = makeHazards(map)
    this.items = populate(seed, map, this.hazards)
    this.hazardTime = 0
    this.sticky = this.skid = 0
    this.spring = 0
    this.extraTime = 0
    this.padTimer = 0
    this.sliding = false
    this.boss = null
    this.clockwise = seed % 2 ? 1 : -1
    Object.assign(this, {
      x: 0,
      z: 0,
      vx: 0,
      vz: 0,
      hx: 0,
      hz: -1,
      mass: 0,
      xp: 0,
      dashes: 0,
      dashBites: 0,
      pull: 0,
      onLava: false,
      count: 0,
      chain: 0,
      longest: 0,
      combo: 1,
      chainTime: 0,
      level: 0,
      r: levels[0].size,
      t: 0,
      boost: 0,
      cool: 0,
      bumpAge: 1,
      warning: 0,
      bite: 1,
      grew: 5,
      finish: 0,
      started: false,
      events: [],
    })
  }
  get nextMass() {
    if (this.level === levels.length - 2 && this.stage.chaseMass) return this.stage.chaseMass
    return levels[this.level + 1].mass
  }
  get progress() {
    if (this.level === levels.length - 1) return 1
    const { mass } = levels[this.level]
    return clamp((this.mass - mass) / (this.nextMass - mass))
  }
  get timeLimit() {
    return this.stage.seconds + this.extraTime
  }
  get secondsLeft() {
    // Avoid an extra tick when fractional steps add up just shy of a whole second.
    return Math.max(0, Math.ceil(this.timeLimit - this.t - 1e-9))
  }
  get expired() {
    return this.t >= this.timeLimit
  }
  dash() {
    if (this.finish || this.expired || this.cool > 0) return false
    this.cool = this.hero.cool
    this.dashes++
    this.sticky = this.skid = 0
    this.boost = this.hero.phase ? 0.5 : 0.36
    if (this.map === 5) this.spring = 0.6
    this.started = true
    this.events.push({ type: 'dash' })
    return true
  }
  grab(it) {
    if (it.state || it.tier > this.level || this.finish || this.expired) return
    it.state = 1
    it.age = 0
    if (it.tier >= 3) it.biteSide = clamp((it.x - this.x) / this.r, -1, 1)
    if (it.kind === 'goldBell') {
      this.extraTime += 2
      this.events.push({ type: 'bell' })
    }
    if (it.kind === 'horseshoe') {
      this.cool = 0
      this.events.push({ type: 'horseshoe' })
    }
    this.count++
    this.chain++
    this.longest = Math.max(this.chain, this.longest)
    this.chainTime = this.hero.chain
    const previousCombo = this.combo
    this.combo = Math.min(5, 1 + Math.floor(this.chain / 4))
    const xp =
      biteXP[it.tier] * this.combo * (this.character === 3 && (this.boost || this.spring) ? 2 : 1)
    if (this.boost) this.dashBites++
    this.mass += calories[it.tier] * (this.hero.growth ?? 1)
    this.xp += xp
    this.events.push({ type: 'grab', it, xp, dashing: !!this.boost, comboUp: this.combo > previousCombo && this.combo })
    if (!this.boss && this.mass >= this.nextMass) {
      this.level++
      if (this.level === crushLevel) {
        this.sticky = this.skid = 0
        this.bumpAge = 1
      }
      this.grew = 0
      this.events.push({ type: 'grow', level: this.level })
      if (this.level === levels.length - 1) {
        // Start at the farthest intersection and run around the four outer roads.
        const offset = this.z >= 0 ? (this.x >= 0 ? 0 : 42) : this.x >= 0 ? 126 : 84
        this.boss = { x: this.x >= 0 ? -21 : 21, z: this.z >= 0 ? -21 : 21, offset, time: 0 }
        if (this.map) {
          // Pick a distant point to give the player time to spot the new target.
          let distance = -1
          for (let n = 0; n < 24; n++) {
            const angle = (n * TAU) / 24
            const [x, z] = chasePoint(this.map, angle)
            const d = Math.hypot(x - this.x, z - this.z)
            if (d > distance) {
              Object.assign(this.boss, { x, z, offset: angle })
              distance = d
            }
          }
        }
        this.cool = 0
      }
    }
  }
  chase(dt) {
    const b = this.boss
    b.time += dt
    const speed = mix(17.7, 7.5, clamp((b.time - 5) / 7))
    if (this.map) {
      b.offset += (dt * speed * this.clockwise) / [0, 23, 28, 26, 26, 39, 29, 27][this.map]
      const [x, z] = chasePoint(this.map, b.offset)
      b.x = x
      b.z = z
    } else {
      b.offset = (b.offset + dt * speed * this.clockwise + 168) % 168
      // Four straight sections, connected by the same crosswalks the player used earlier.
      const k = b.offset
      b.x = k < 42 ? k - 21 : k < 84 ? 21 : k < 126 ? 105 - k : -21
      b.z = k < 42 ? -21 : k < 84 ? k - 63 : k < 126 ? 21 : 147 - k
    }
    const touching = Math.hypot(this.x - b.x, this.z - b.z) < this.r * (this.boost ? 1.41 : 0.92) + 2.6
    if (touching) {
      this.finish = 0.001
      this.xp += 200 + 10 * Math.floor(this.timeLimit - this.t)
      this.count++
      this.boost = 0
      this.events.push({ type: 'island' })
    }
  }
  step(dt, mx = 0, mz = 0, elapsed = dt) {
    if (this.expired) return
    const len = Math.hypot(mx, mz)
    if (len > 0.01 && !this.finish) {
      this.hx = mx / len
      this.hz = mz / len
      this.started = true
    }
    // Only active play spends time. A catch ends the clock before the victory animation.
    if (this.started && !this.finish) {
      this.t += elapsed
      if (this.secondsLeft === 0) {
        this.t = this.timeLimit
        this.events.push({ type: 'timeout' })
        return
      }
    }
    this.bite += dt
    this.grew += dt
    this.pull = Math.max(0, this.pull - dt)
    const active = this.started && !this.finish
    if (
      this.map === 3 &&
      active &&
      len > 0.01 &&
      !this.padTimer &&
      swirlPads.some(([x, z]) => (this.x - x) ** 2 + (this.z - z) ** 2 < 3.6)
    ) {
      this.pull = 2
      this.padTimer = 2.5
      this.events.push({ type: 'magnet' })
    }
    this.onLava = this.map === 4 && active && lava(this.x, this.z)
    this.cool = Math.max(0, this.cool - dt * (this.onLava ? 4 : 1))
    this.boost = Math.max(0, this.boost - dt)
    this.warning = Math.max(0, this.warning - dt)
    if (this.finish) this.finish += dt
    else if (this.boss) this.chase(dt)
    if (this.started && !this.finish) {
      this.chainTime -= dt
      if (this.chainTime <= 0) {
        this.chain = 0
        this.combo = 1
      }
    }
    const level = levels[this.level]
    this.r = mix(this.r, level.size * (1 + this.progress * 0.21), 1 - Math.exp(-6 * dt))
    this.spring = Math.max(0, this.spring - dt)
    this.padTimer = Math.max(0, this.padTimer - dt)
    if (
      this.map === 1 &&
      this.started &&
      !this.finish &&
      len > 0.01 &&
      !this.padTimer &&
      flowers.some(([x, z]) => (x - this.x) ** 2 + (z - this.z) ** 2 < 2.43)
    ) {
      this.spring = 0.6
      this.padTimer = 1.15
      this.cool = 0
      this.events.push({ type: 'spring' })
    }
    this.sliding = this.map === 2 && this.started && !this.finish && icy(this.x, this.z)
    // Let the initial recoil play out even if the player holds forward.
    this.bumpAge += dt
    this.skid = Math.max(0, this.skid - dt)
    this.sticky = Math.max(0, this.sticky - dt)
    const recoiling = this.bumpAge < 0.12 && !this.boost && !this.sticky && !this.skid
    const speed =
      level.speed *
      (this.boost ? 2.65 : this.spring ? 1.81 : Math.min(1, len) * (this.sticky ? 0.5 : this.sliding ? 1.36 : 1))
    const response = this.skid ? 2.3 : recoiling ? 7 : this.boost ? 23 : this.sliding ? 5 : 13
    const f = 1 - Math.exp(-response * dt)
    this.vx = mix(this.vx, recoiling ? 0 : speed * this.hx, f)
    this.vz = mix(this.vz, recoiling ? 0 : speed * this.hz, f)
    if (!this.finish) {
      this.x += this.vx * dt
      this.z += this.vz * dt
    }
    // First push out of solid buildings. Pickups continue to slide under moving cars.
    for (const o of this.items) {
      if (
        o.state ||
        o.tier < 3 ||
        o.tier <= this.level ||
        this.spring > 0.12 ||
        (this.hero.phase && this.boost)
      )
        continue
      const dx = this.x - o.x,
        dz = this.z - o.z,
        limit = o.r + this.r * 0.78
      if (Math.abs(dx) >= limit || Math.abs(dz) >= limit) continue
      if (Math.abs(dx) > Math.abs(dz)) this.x = o.x + Math.sign(dx || 1) * limit
      else this.z = o.z + Math.sign(dz || 1) * limit
      this.warn(o)
    }
    const edge = 33.8 - this.r * 0.45
    this.x = clamp(this.x, -edge, edge)
    this.z = clamp(this.z, -edge, edge)
    const limit = this.stage.round ? Math.hypot(this.x, this.z) : Math.abs(this.x) + Math.abs(this.z)
    const extent = this.stage.round ? edge : edge + 19.8
    if (this.map && limit > extent) {
      this.x *= extent / limit
      this.z *= extent / limit
    }
    for (const o of this.items) {
      if (o.state === 2) continue
      if (o.state === 1) {
        o.age += dt
        if (o.age >= biteDuration(o.tier)) {
          o.state = 2
          this.bite = 0
          this.events.push({ type: 'chomp', it: o })
        }
        continue
      }
      if (this.finish) continue
      if (o.dx || o.dz) {
        o.x += o.dx * dt
        o.z += o.dz * dt
        if (Math.abs(o.x) > 31.5) o.x -= Math.sign(o.x) * 63
        if (Math.abs(o.z) > 31.5) o.z -= Math.sign(o.z) * 63
      }
      const dx = o.x - this.x,
        dz = o.z - this.z
      const d2 = dx * dx + dz * dz
      if (o.tier <= this.level) {
        const reach =
          (this.r * (this.boost || this.spring ? 1.77 : 1.295) + o.r * 0.82) *
          this.hero.reach *
          (this.pull ? 1.6 : 1)
        if (d2 <= reach * reach && this.started) this.grab(o)
      } else if (this.map === 0 && (o.dx || o.dz) && this.started) {
        // Re-arm only after the car clears the player, even if it pushes them into a wall.
        if (o.bumped) {
          if (d2 > 16) o.bumped = false
        } else if (d2 <= 16 && this.bumpAge >= 0.7) this.bumpCar(o)
      } else if (o.tier < 3 && d2 < (this.r * 0.68 + o.r * 0.76) ** 2) {
        this.warn(o)
      }
    }
    if (this.hazards.length && this.started && !this.finish) stepHazards(this, dt)
  }
  bumpCar(car) {
    // A rounded 3.1 x 1.6 footprint follows the lane. Use the nearest point
    // along the car so a side swipe pushes sideways, not down the road.
    const scale = carScale(car.x, car.z)
    if (scale < 0.5) return
    const half = 0.75 * scale
    const x = this.x - car.x, z = this.z - car.z
    const nx = car.dx ? x - clamp(x, -half, half) : x
    const nz = car.dz ? z - clamp(z, -half, half) : z
    const distance = Math.hypot(nx, nz)
    if (distance > 0.8 * scale + this.r * 0.72) return
    if (nx * (this.vx - car.dx) + nz * (this.vz - car.dz) > 0) return
    car.bumped = true
    this.bumpAge = 0
    this.boost = 0
    this.vx = 18 * (distance ? nx / distance : Math.sign(car.dx))
    this.vz = 18 * (distance ? nz / distance : Math.sign(car.dz))
    this.events.push({ type: 'bump', it: car })
    this.warn(car)
  }
  warn(o) {
    if (this.warning <= 0 && this.started && this.grew > 1.15 && !this.finish) {
      this.events.push({ type: 'large', it: o })
      this.warning = 2.4
    }
  }
}
