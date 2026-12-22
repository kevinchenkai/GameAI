import * as T from 'three'
import { step, env, tau, pulse, v, clamp } from './core.mjs'
import { particles, pressure, strips, decal } from './emitter.mjs'

const path = new T.CatmullRomCurve3(
  [
    [-4.8, 1.06, 5.2],
    [-3.6, 1.49, 3.91],
    [-2.6, 1.7, 2.92],
    [-1.52, 2.02, 1.76],
    [0, 2.31, 0.1],
    [1.38, 2.84, -1.18],
    [1, 3.21, -1.74],
    [-0.87, 3.45, -1.54],
    [-2.07, 3.64, -0.31],
    [-1.55, 2.79, 0.83],
    [-0.12, 0.59, 0.16],
    [0.42, -3.99, -0.41],
    [0.79, -9, -0.89],
    [0.96, -14, -1.28],
    [1.25, -19, -1.61]
  ].map((p) => v(...p)),
  false,
  'catmullrom',
  0.56
)
const unit = (t) => clamp((t / 0.392 + 4) / 14)
const point = (t, to) => path.getPoint(unit(t), to)
const direction = (t, out) => path.getTangent(unit(t), out)
const up = v(0, 1, 0)
function spine() {
  const frames = 65
  const centers = Array.from({ length: frames }, () => v()),
    sides = centers.map(() => v()),
    ups = centers.map(() => v())
  const heading = v(),
    side = v(),
    prev = v(),
    work = v(),
    start = v(),
    axis = v()
  const coords = { centers, sides, ups }
  function fill(t) {
    point(t, start)
    const ft = Math.min(t, 2.72)
    for (let i = 0; i < frames; i++) {
      const dist = (16 - i) * 0.1875
      const delay = Math.max(0, -dist) * 0.072
      const u = ft - delay
      direction(u, heading)
      const bank = -0.05 - 0.72 * env(0.416, 0.945, 1.21, 1.651, u) + 0.55 * env(1.353, 1.868, 2.04, 2.4, u)
      const sway = 0.36 * step(2.1, 7.85, -dist) * Math.sin(6.34 * u + dist * 0.77)
      side.crossVectors(heading, up).normalize()
      heading.addScaledVector(side, sway).normalize()
      if (u > 2.255) {
        axis.set(0.62, -2.03, -0.41).normalize()
        heading.lerp(axis, step(2.255, 2.54, u)).normalize()
      }
      side.crossVectors(heading, up).normalize()
      side.applyAxisAngle(heading, bank)
      sides[i].copy(side)
      ups[i].crossVectors(side, heading).normalize()
      if (i <= 16) centers[i].copy(start).addScaledVector(heading, dist)
      else
        centers[i].copy(centers[i - 1]).addScaledVector(work.addVectors(prev, heading).normalize(), -0.1875)
      prev.copy(heading)
    }
  }
  function at(d, x, y) {
    const q = 16 - d / 0.1875,
      i = Math.floor(q)
    return v()
      .lerpVectors(centers[i], centers[i + 1], q - i)
      .addScaledVector(sides[i], x)
      .addScaledVector(ups[i], y)
  }
  return { fill, coords, at }
}
export function manta(fx) {
  const { fan, emit, finish } = particles(fx),
    r = fx.rng,
    h = fx.spec.hit,
    enter = fx.spec.hits[0].at
  const azure = [0.017, 0.319, 1.51],
    ice = [0.547, 1.29, 1.93],
    spray = [0.108, 0.446, 0.89]
  const { fill, coords, at } = spine()
  const wings = fx.draw(new T.PlaneGeometry(1, 1, 155, 58), 'mantle.vert', 'mantle.frag', coords, 'glass', 6)
  const filaments = strips(fx, 11, 114, 7, 'stream.vert', 'stream.frag', coords, 'glass', 7)
  const curl = strips(fx, 2, 48, 15, 'lobes.vert', 'lobes.frag', coords, 'glass', 7)
  const sheet = strips(fx, 2, 84, 10, 'veil.vert', 'veil.frag', coords, 'add', 8)
  const splash = strips(fx, 3, 298, 34, 'splash.vert', 'splash.frag', {}, 'alpha', 9)
  const breaker = strips(fx, 1, 270, 43, 'breaker.vert', 'breaker.frag', {}, 'alpha', 8)
  decal(fx, 22, 0, 0, 'pool.frag', {}, 'add', -1)
  pressure(fx, 0, 0, enter, 3.72, 0.78, azure, 1, 0.68)
  pressure(fx, 0, 0, h + 0.116, 6.57, 1.61, spray, 1, 0.94)
  pressure(fx, 0, 0, h + 0.28, 5.33, 1.58, azure, 0, 0.4)
  const flash = fx.flash(azure, 0.28, 0.15),
    wake = fx.flash(azure, 0.22, 0.23)
  const white = [0.753, 1.71, 2.67]
  for (let j = 0; j < 99; j++) {
    const t = j * 0.025 - 0.27
    fill(t)
    for (const s of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const x = 0.62 + 0.376 * r(),
          d = -1.31 + 0.72 * (1 - x) + 0.32 * (r() - 0.5)
        const p = at(d, x * 5.34 * s, 2.02 * x ** 1.67 * Math.sin(5.17 * t - 2.34 * x + d * 0.66 + 1.99))
        if (p.y > 0.01)
          emit(
            'foam',
            t,
            p.toArray(),
            [s * (0.21 + r() * 0.61), -r() * 1.47, (r() - 0.5) * 1.74],
            0.006 + r() ** 2 * 0.036,
            0.47 + r() * 0.64,
            spray,
            9.6,
            0.92,
            1.05
          )
      }
      const d = -0.98 - r() * 5.65,
        p = at(d, s * 0.16, 0.05)
      emit(
        'glitter',
        t,
        p.toArray(),
        [s * (0.11 + r() * 0.8), 0.42 + r() * 0.65, 1.01 * r()],
        0.027 + 0.127 * r() ** 2,
        0.64,
        white,
        5.61,
        0.67
      )
    }
  }
  fan(enter, [0, 0.18, 0], 'foam', 806, {
    r: 0.049,
    color: spray,
    alternate: ice,
    speed: 5.7,
    height: 9.86,
    delay: 0.28,
    life: 1.28,
    gravity: 17.1,
    stretch: 0.54
  })
  fan(enter, [0, 0.04, 0], 'mist', 52, {
    r: 1.57,
    color: [0.057, 0.291, 0.442],
    speed: 5.17,
    height: 3.31,
    rim: 0.26,
    gravity: 1.71,
    delay: 0.34,
    life: 1.61
  })
  fan(h - 0.138, [0, 0.16, 0], 'foam', 1181, {
    r: 0.052,
    color: ice,
    alternate: azure,
    height: 11.24,
    speed: 10.3,
    life: 1.33,
    delay: 0.31,
    gravity: 17.6,
    stretch: 0.67
  })
  fan(h - 0.051, [0, 0.37, 0], 'glitter', 628, {
    r: 0.125,
    color: azure,
    alternate: ice,
    life: 1.91,
    height: 6.74,
    speed: 7.53,
    gravity: 10.73,
    drag: 0.942
  })
  for (let j = 0; j < 2486; j++) {
    const a = tau * r(),
      u = r(),
      height = 1 - u
    const d = 1.69 + 5.47 * (1 - (1 - u) ** 2.14) + 0.63 * (r() - 0.51)
    const v = 1.73 + r() * 2.74
    emit(
      'foam',
      h - 0.034 + u * 1.76,
      [d * Math.cos(a), 0.071 + height * 0.36, d * Math.sin(a)],
      [Math.cos(a) * v, height * 4.61 * r() + 0.35, Math.sin(a) * v],
      0.014 + 0.069 * r() ** 2,
      0.29 + 0.41 * height,
      ice.map((c) => c * (0.105 + 0.71 * height)),
      14.6,
      0.68,
      0.32
    )
  }
  finish()
  fx.animate = (t, d) => {
    fill(Math.min(3.45, t))
    const swim = 1 - step(2.13, 2.62, t),
      strike = pulse(t - enter - 0.044, 0.14),
      plume = pulse(d - 0.091, 0.262)
    const waves = env(-0.086, 0.2, 0.61, 1.89, d)
    const p = coords.centers[16]
    fx.lamp(0, p.x, 1.33, p.z, 3.29, azure, swim * 1.01)
    fx.lamp(1, 0, 0.65, 0, 2.71, azure, strike + 1.83 * plume + 0.69 * waves)
    for (let i = 0; i < 4; i++) {
      const a = i * 1.570796,
        distance = 2.06 + 4.8 * step(0.0, 1.53, d)
      fx.lamp(i + 2, Math.cos(a) * distance, 0.31, Math.sin(a) * distance, 1.33, azure, 0.206 * waves)
    }
    wake(p.x, Math.max(0.02, p.y + 0.12), p.z, 0.091 * swim, 4.3)
    flash(0, 0.42, 0, strike * 0.58 + 0.56 * plume + 0.036 * waves, 5.3)
    for (const m of [wings, filaments, curl, sheet]) m.visible = t < 3.51
    splash.visible = t > 2.24 && t < 3.97
    breaker.visible = t > 2.58 && t < 4.89
    return 0.51 * swim + 1.16 * strike + plume + waves * 0.47
  }
}
