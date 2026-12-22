import * as T from 'three'
import { tau, env, pulse, step, attribute, instances } from './core.mjs'
import { particles, strips, pressure } from './emitter.mjs'
function flock(fx) {
  const p = [],
    b = [],
    colors = [],
    wings = []
  function fold(a, c, d, tone = 1, wing = 0) {
    p.push(...a, ...c, ...d)
    b.push(1, 0, 0, 0, 1, 0, 0, 0, 1)
    colors.push(tone, tone, tone)
    wings.push(wing, wing, wing)
  }
  const neck = [0.55, 0.05, 0],
    head = [1.01, 0.83, 0],
    tail = [-1.31, 1.08, 0]
  const keel = [-0.14, -0.15, 0],
    peak = [-0.05, 0.44, 0]
  for (const side of [-1, 1]) {
    const v = (x, y, z) => [x, y, z * side],
      f = v(0.45, 0.0, 0.08),
      u = v(-0.42, 0.035, 0.081)
    const n = v(0.13, 0.025, 0.17),
      m = v(-0.2, 0.025, 0.22)
    fold(keel, f, n, 0.84)
    fold(keel, n, m, 0.61)
    fold(keel, m, u, 0.79)
    fold(f, n, peak, 1.11)
    fold(peak, m, n, 0.87)
    fold(peak, m, u, 1.03)
    fold(u, keel, tail, 0.66)
    fold(u, peak, tail, 1.05)
    fold([-0.22, 0.323, 0], u, tail, 1.16)
    fold(f, neck, keel, 0.64)
    fold(f, head, neck, 0.95)
    fold(n, head, f, 1.11)
    fold([0.22, 0.0, 0], n, head, 0.73)
    const beak = [1.47, 0.46, 0],
      jaw = v(0.984, 0.62, 0.049)
    fold(jaw, head, beak, 0.92)
    fold(v(0.873, 0.73, 0), head, jaw, 1.18)
    const A = v(0.56, 0.144, 0.109),
      B = v(-0.54, 0.161, 0.15),
      C = v(-0.39, 0.11, 0.67),
      D = v(0.31, 0.086, 0.69)
    const T = v(-0.27, 0.646, 1.67),
      F = v(0.02, 0.257, 0.581)
    fold(n, A, m, 0.73, 1)
    fold(m, B, A, 0.98, 1)
    fold(A, F, B, 1.12, 1)
    fold(A, D, F, 0.96, 1)
    fold(B, F, C, 0.76, 1)
    fold(T, F, C, 1.04, 1)
    fold(T, D, F, 0.84, 1)
  }
  const g = new T.BufferGeometry()
  attribute(g, 'position', p)
  attribute(g, 'bary', b)
  attribute(g, 'paper', colors, 1)
  attribute(g, 'wing', wings, 1)
  const geo = instances(g, 7, fx.rng)
  attribute(geo, 'which', [0, 1, 2, 3, 4, 5, 6], 1, true)
  fx.draw(geo, 'crane.vert', 'crane.frag', {}, 'solid')
}
export function paper(fx) {
  flock(fx)
  strips(fx, 7 * 8, 94, 1, 'flight.vert', 'flight.frag')
  const { fan, finish } = particles(fx),
    h = fx.spec.hit
  const lilac = [0.784, 0.156, 1.44],
    warm = [2.21, 1.17, 0.38]
  const stars = fx.spec.hits.map((ev, i) => {
    if (i !== 6) {
      fan(ev.at, [0, 0.29, 0], 'spark', 53, {
        r: 0.035,
        color: lilac,
        alternate: warm,
        life: 0.47,
        delay: 0.057,
        stretch: 1.52,
        height: 4.9,
        speed: 3.73
      })
      pressure(fx, 0, 0, ev.at, 1.3, 0.35, lilac, 0, 0.82)
    }
    return fx.flash(i === 6 ? [0.88, 0.16, 1.28] : lilac, 1.12, (i - 3) * 0.41)
  })
  fan(h, [0, 0.54, 0], 'paper', 251, {
    color: [0.89, 0.714, 0.581],
    alternate: [0.78, 0.681, 1.03],
    height: 9.94,
    speed: 8.84,
    r: 0.179,
    life: 2.35,
    drag: 1.45,
    gravity: 10.63,
    delay: 0.13
  })
  fan(h, [0, 0.37, 0], 'glitter', 241, {
    color: [1.73, 0.79, 1.96],
    height: 7.61,
    speed: 9.26,
    r: 0.141,
    life: 1.78,
    drag: 1.07,
    gravity: 8.9
  })
  fan(h, [0, 0.28, 0], 'mist', 77, {
    color: [0.37, 0.084, 0.56],
    height: 2.85,
    speed: 7.04,
    r: 1.64,
    life: 1.55,
    drag: 1.29,
    gravity: 1.38
  })
  fan(h, [0, 0.28, 0], 'spark', 424, {
    color: lilac,
    alternate: warm,
    height: 11.68,
    speed: 8.48,
    r: 0.036,
    life: 1.2,
    drag: 0.91,
    gravity: 15.78,
    stretch: 1.33
  })
  pressure(fx, 0, 0, h, 5.71, 0.891, lilac, 1, 1.35)
  pressure(fx, 0, 0, h + 0.12, 4.21, 0.73, [0.76, 0.345, 1.31], 2, 0.53)
  strips(fx, 19, 45, 3, 'plume.vert', 'plume.frag')
  strips(fx, 7 * 117, 1, 1, 'slip.vert', 'dust.frag')
  finish()
  fx.animate = (t, d) => {
    let amount = 0
    fx.spec.hits.forEach(({ at }, i) => {
      const main = i === 6,
        q = pulse(t - at - 0.008, main ? 0.161 : 0.065),
        a = main ? env(-0.01, 0.07, 0.29, 1.34, d) : 0
      stars[i](0, 0.49, 0, (main ? 3.61 : 1.09) * q + 0.67 * a, main ? 5.39 : 2.1)
      amount += q * (main ? 2.33 : 0.42) + a * 0.73
    })
    const k = 1 - step(2.21, 3.21, t)
    for (let i = 0; i < 5; i++) {
      const a = (i * tau) / 5 - t * 3.8,
        r = 4.19 - 1.1 * step(1.1, 2.9, t)
      fx.lamp(
        i,
        r * Math.cos(a),
        1.24,
        r * Math.sin(a),
        1.83,
        lilac,
        k * (0.33 + 0.17 * Math.sin(i * 1.6 + t * 4.2))
      )
    }
    fx.lamp(5, 0, 0.77, 0, 2.11, lilac, amount * 1.55)
    return amount * 1.06 + 0.32 * k
  }
}
