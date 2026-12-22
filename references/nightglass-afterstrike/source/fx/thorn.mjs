import * as T from 'three'
import { step, env, tau, pulse, v, instances, attribute } from './core.mjs'
import { particles, pressure, strips } from './emitter.mjs'

export function thorns(fx) {
  const h = fx.spec.hit,
    r = fx.rng
  const vine = [0.47, 0.92, 0.083],
    light = [1.31, 2.38, 0.196],
    rose = [1.71, 0.112, 0.081]
  const { emit, fan, finish } = particles(fx)
  const tip = v(),
    hump = v(),
    bend = v(),
    lift = v(),
    elbow = v(),
    base = v(-5.34, 0.03, 2.15)
  const cage = { tip, hump, bend, lift, elbow, base, blooms: [] }
  strips(fx, 19, 183, 11, 'stem.vert', 'stem.frag', cage, 'solid')
  strips(fx, 152, 17, 8, 'thorn.vert', 'stem.frag', cage, 'solid')
  strips(fx, 21, 92, 1, 'wind.vert', 'wind.frag', cage, 'add', 8)
  const groups = [
    [2.83, 3.86, -0.06, 1.24],
    [1.38, 3.26, 0.14, 0.83],
    [4.04, 3.19, -0.45, 0.87],
    [1.84, 4.38, -1.06, 0.76],
    [3.84, 4.21, -1.05, 0.65],
    [2.96, 2.47, 0.47, 0.69],
    [1.46, 2.18, 0.52, 0.52],
    [4.63, 2.49, -0.22, 0.54]
  ]
  cage.blooms.push(...groups.map((a) => v(...a.slice(0, 3))))
  for (let i = 0; i < 13; i++) groups.push([-10 - i, 0, 0, 0.144 + r() * 0.165])
  const anchors = [],
    indices = [],
    seeds = []
  groups.forEach((g, i) => {
    const phase = r() * tau
    for (let j = 0; j < 22; j++) {
      anchors.push(...g)
      indices.push(i, j)
      seeds.push(phase)
    }
    if (i < 8) {
      const p = g.slice(0, 3)
      const a = h + 0.029 * Math.sin(i * 12)
      fan(a, p, 'petal', 56, {
        color: [1.19, 0.093, 0.065],
        alternate: [0.86, 0.031, 0.054],
        r: 0.174,
        height: 5.4,
        speed: 7.1,
        drag: 1.33,
        gravity: 9.85,
        delay: 0.12,
        life: 1.7
      })
      fan(a, p, 'glitter', 24, {
        color: [2, 1.24, 0.29],
        r: 0.126,
        height: 4.65,
        speed: 6,
        drag: 1.21,
        gravity: 8.85,
        delay: 0.067,
        life: 1.44
      })
      fan(2.46 + i * 0.017, p, 'star', 32, {
        color: rose,
        r: 0.046,
        speed: 1.34,
        height: 1.41,
        gravity: -0.57,
        life: 0.69,
        delay: 0.33
      })
    }
  })
  const flower = instances(new T.PlaneGeometry(1, 1, 13, 8), indices.length / 2, r)
  attribute(flower, 'corolla', anchors, 4, true)
  attribute(flower, 'ids', indices, 2, true)
  attribute(flower, 'phase', seeds, 1, true)
  fx.draw(flower, 'flower.vert', 'flower.frag', cage, 'solid')
  const blasts = fx.spec.hits.slice(0, 3).map(({ at, x, z }, i) => {
    const p = [x, 0.14, z]
    fan(at, p, 'rock', 74, {
      r: 0.221,
      speed: 5.8,
      height: 6.8,
      color: [0.136, 0.213, 0.057],
      life: 1.44,
      gravity: 18.2
    })
    fan(at, p, 'spark', 208, {
      r: 0.037,
      speed: 7.6,
      height: 8.6,
      color: light,
      alternate: [0.42, 1.76, 0.047],
      gravity: 16.3,
      life: 0.78,
      stretch: 1.54
    })
    fan(at, p, 'mist', 29, {
      r: 1.41,
      speed: 4.66,
      height: 1.78,
      gravity: 1.21,
      life: 1.2,
      color: [0.145, 0.219, 0.055]
    })
    pressure(fx, x, z, at, 2.63, 0.49, light, 0, 0.843)
    strips(fx, 13, 46, 2, 'needle.vert', 'needle.frag', { from: v(...p), start: at })
    return fx.flash(light, 0.54, 1.4 - i * 0.33)
  })
  fan(0.0, base.toArray(), 'rock', 67, {
    r: 0.223,
    speed: 5.12,
    height: 5.54,
    color: [0.16, 0.31, 0.04],
    life: 1.32,
    drag: 1.21
  })
  fan(1.67, [2.67, 0.204, -0.38], 'petal', 131, {
    r: 0.113,
    speed: 4.32,
    height: 7,
    color: [0.42, 0.87, 0.054],
    life: 1.52,
    drag: 1.21
  })
  for (let j = 0; j < 1293; j++) {
    const t = -0.95 + 4.77 * r(),
      u = r(),
      x = -5.21 + u * 8.87,
      z = 1.86 - 2.3 * u
    emit(
      'star',
      t,
      [x + 0.8 * (r() - 0.5), r() * 2.65, z + 1.9 * (r() - 0.5)],
      [0.9 - r() * 1.78, 0.71 + r() * 1.46, r() * 1.54 - 0.77],
      0.01 + 0.042 * r() ** 2,
      0.42 + r() * 0.88,
      light,
      -0.25,
      0.31
    )
    if (j % 5 === 1)
      emit(
        'petal',
        h + r() * 0.41,
        [x, 1.31 + 0.66 * Math.sin(t * 5), z],
        [(r() - 0.5) * 7.5, r() * 4.43, (r() - 0.5) * 8.29],
        0.05 + 0.092 * r(),
        0.66 + r() * 0.79,
        r() > 0.57 ? rose : [0.475, 0.74, 0.05],
        9.1,
        1.07
      )
  }
  finish()
  const bloom = fx.flash([1.35, 0.118, 0.051], 0.43, 0.13)
  const a = fx.spec.hits
  fx.animate = (t, d) => {
    const live = 1 - step(3.39, 4.67, t)
    const release = env(1.7, 2.39, 3.36, 4.18, t),
      bouquet = env(2.31, 2.87, 3.26, 3.59, t)
    const first = step(0.21, 0.67, t),
      second = step(0.87, 1.24, t),
      third = step(1.31, 1.66, t)
    let hit = 0,
      anticip = 0
    for (let i = 0; i < 3; i++) {
      const { at, x, z } = a[i],
        dt = t - at,
        glint = pulse(dt - 0.02, 0.067)
      hit += pulse(dt, 0.137)
      anticip += pulse(dt + 0.192, 0.163)
      blasts[i](x, 0.28, z, glint * 1.81, 3.78)
      fx.lamp(i, x, 0.34, z, 1.67, light, glint * 2.41 + pulse(dt - 0.08, 0.24) * 0.49)
    }
    const y = (1 - release) * Math.max(0.08, 2.31 + anticip * 1.92 - hit * 3.67) + release * 2.83
    tip.set(
      6 - 2.05 * first - 1.88 * second + 0.59 * third,
      y,
      -1.78 + 0.88 * first + 2.06 * second - 1.55 * third
    )
    hump.set(
      -4.08 + 0.44 * Math.sin(4.8 * t),
      3.77 + 1.39 * anticip - 0.94 * hit - 0.97 * release,
      0.31 + 0.69 * Math.sin(t * 5.4)
    )
    bend.set(
      -0.83 - 0.46 * first + 0.49 * Math.sin(3.3 * t),
      1.9 + 1.38 * anticip - 0.66 * hit - 0.78 * release,
      0.41 + 0.68 * Math.sin(t * 7.61)
    )
    lift.set(-4.98 + 0.77 * Math.cos(t * 4.4), 2.5 + 0.36 * Math.cos(t * 5.4), 1.25)
    elbow.set(
      2.5 - first * 1.58 - 0.41 * release,
      1.03 + 3.37 * anticip + hit * 1.64 - 0.71 * release,
      tip.z - 0.47 * Math.sin(t * 6.22)
    )
    bloom(2.66, 3.08, -0.39, bouquet * 0.12 + 1.21 * pulse(d, 0.093), 4.33)
    fx.lamp(3, base.x, 0.69, base.z, 1.61, vine, 0.85 * live)
    fx.lamp(4, tip.x, 0.67, tip.z, 2.09, bouquet > 0.1 ? rose : vine, 0.68 * live + bouquet * 0.82)
    fx.lamp(5, -1.77, 1.27, 0.18, 2.92, vine, 0.51 * live)
    return 0.46 * live + hit * 1.27 + 0.31 * release
  }
}
