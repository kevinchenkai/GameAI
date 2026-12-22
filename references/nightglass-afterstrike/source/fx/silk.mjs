import { strips, particles, decal } from './emitter.mjs'
import { step, pulse, env } from './core.mjs'
export function silk(fx) {
  const { rng: r, flash, lamp } = fx,
    h = fx.spec.hit
  const { fan, emit, finish } = particles(fx)
  const red = [1, 0.063, 0.014],
    ember = [2.83, 0.39, 0.035],
    peach = [4, 2, 0.64]
  for (let i = 0; i < 3; i++) {
    strips(fx, 1, 186, 14, 'brush.vert', 'brush.frag', { part: i, layer: 0 }, 'alpha', 4)
    strips(fx, 23, 159, 2, 'brush.vert', 'brush.frag', { part: i, layer: 1 }, 'add', 9)
  }
  strips(fx, 27, 96, 4, 'thread.vert', 'thread.frag', {}, 'alpha', 9)
  decal(fx, 20, 0, 0, 'scar.frag', {}, 'alpha', -2)
  const edge = flash([1, 0.2, 0.046], 0.46, -0.46),
    swish = flash([1, 0.29, 0.068], 0.45, 0.32)
  const strike = flash([1, 0.113, 0.022], 1.12, 0.58)
  for (let pass = 0; pass < 2; pass++) {
    const t0 = pass ? 1.385 : -0.29
    for (let i = 0; i < 890; i++) {
      const u = r(),
        t = t0 + u * (pass ? 0.72 : 1.04),
        a = pass ? -0.47 + (t - 1.385) * 7.84 : -0.59 + 10.4 * t
      const d = pass ? 4.16 * (1 - 0.79 * step(1.65, 2.36, t)) : 4.43
      const x = Math.cos(a),
        z = Math.sin(a),
        rad = d * (0.88 + 0.16 * r())
      const y = Math.max(0.16, 1.14 - z * 0.76 + 1.19 * (r() - 0.5))
      const speed = 0.64 + r() * 2.23,
        k = 1 + 2.6 * r()
      const center = [x * rad - (pass ? step(1.74, 2.24, t) * 1.32 : 0), y, rad * z * 0.9]
      emit(
        'spark',
        t,
        center,
        [x * k - z * speed, r() * 2.9 - 0.75, z * k + x * speed],
        0.007 + 0.021 * r() ** 2,
        0.23 + r() * 0.46,
        r() > 0.34 ? ember : peach,
        8,
        0.97,
        1.29
      )
      if (i % 22 === 0)
        emit(
          'mist',
          t,
          center,
          [x * 0.9, 0.67, z * 0.9],
          0.67 + r() * 0.76,
          0.58 + r() * 0.57,
          [0.193, 0.106, 0.084],
          -0.14,
          0.61
        )
    }
    fan(pass ? 1.61 : 0.31, [pass ? -2.8 : -2.9, 1.22, pass ? 1.7 : 1.43], 'spark', 136, {
      color: ember,
      speed: 5,
      height: 3,
      life: 0.62,
      r: 0.031,
      stretch: 1.62,
      aim: 3,
      spread: 2.76
    })
  }
  for (let i = 0; i < 925; i++) {
    const u = (r() - 0.5) * 11.28,
      t = h + u * 0.015 + r() * 0.115,
      p = [u, 0.09, 0.757 * u]
    const s = r() > 0.5 ? -1 : 1,
      spd = s * (1.31 + 6 * r())
    emit(
      'spark',
      t,
      p,
      [-0.65 * spd + 2 * r(), 0.37 + r() * 6.1, spd],
      0.008 + 0.027 * r() ** 3,
      0.28 + r() * 1.29,
      r() > 0.47 ? peach : ember,
      13,
      1.81,
      1.28
    )
    if (i % 5 === 0)
      emit(
        'rock',
        t,
        p,
        [-0.53 * spd, 2.31 + 5.54 * r(), 0.74 * spd],
        0.034 + 0.187 * r() ** 3,
        0.78 + r() * 0.9,
        [0.253, 0.052, 0.015],
        17,
        1.53
      )
    if (i % 15 === 0)
      emit(
        'mist',
        t,
        p,
        [-0.39 * spd, 1.71, 0.43 * spd],
        1.09 + r(),
        1.22 + r() * 0.87,
        [0.223, 0.096, 0.072],
        0.31,
        0.78
      )
  }
  for (let k = 0; k < 4; k++) {
    const t0 = k < 2 ? 0.683 : 2.038,
      life = k < 2 ? 0.77 : 0.701
    for (let j = 0; j < 222; j++) {
      const s = r(),
        t = t0 + s * life,
        p = step(0.0, 1, s)
      const a = (k < 2 ? -2.58 : -2.12) + k * Math.PI + 1.74 * p
      const d = (k < 2 ? 4.16 : 2.14) * (1 - 0.81 * p ** 1.71)
      const x = Math.cos(a) * d,
        z = Math.sin(a) * d * 0.84
      const w = 0.12 + 0.41 * (1 - s),
        height = 0.51 + 0.51 * Math.sin(Math.PI * s)
      const center = [x + (r() - 0.5) * w, height + (r() - 0.5) * w, z + (r() - 0.5) * w]
      const vel = [-1.77 * z - x * 1.19, r() * 0.64 - 0.21, 1.12 * x - z * 1.31]
      emit(
        'spark',
        t,
        center,
        vel,
        0.008 + r() ** 3 * 0.021,
        0.29 + r() * 0.18,
        j % 8 === 0 ? [2.4, 0.49, 0.073] : [1.39, 0.015, 0.014],
        6.7,
        3.06,
        1.71
      )
      if (j % 9 === 0)
        emit(
          'mist',
          t,
          center,
          [-z * 0.54, 0.77, x * 0.71],
          0.73 + r() * 0.36,
          0.41 + r() * 0.21,
          [0.331, 0.009, 0.018],
          0.77,
          1.65
        )
    }
  }
  finish()
  fx.animate = (t, dt) => {
    const a = -0.59 + t * 10.4,
      b = -0.47 + (t - 1.385) * 7.84
    const p = env(-0.5, -0.01, 0.68, 0.94, t),
      q = env(1.37, 1.51, 1.92, 2.25, t)
    const x = 3.73 * Math.cos(a),
      z = 3.45 * Math.sin(a),
      rr = 4.16 * (1 - 0.79 * step(1.65, 2.36, t)),
      X = rr * Math.cos(b) - 1.32 * step(1.74, 2.24, t),
      Z = rr * 0.9 * Math.sin(b)
    edge(x, 1.23 - 0.71 * Math.sin(a), z, p * 0.59, 2.56)
    swish(X, 1.23 - 0.71 * Math.sin(b) + 1.71 * step(1.71, 2.21, t), Z, q * 1.37, 2.94)
    const release = pulse(dt - 0.013, 0.084),
      coals = env(-0.066, 0.041, 0.18, 1.52, dt)
    strike(0, 0.36, 0.0, release * 2.36 + coals * 0.39, 7.84)
    lamp(0, x, 1.03, z, 2, red, p * 1.44)
    lamp(1, X, 1, Z, 2, red, q * 1.33)
    for (let i = 0; i < 4; i++) {
      const f = -3.99 + i * 2.66
      lamp(i + 2, f, 0.68, f * 0.757, 1.95, red, release * 2.94 + coals * 0.88)
    }
    const wait = env(0.63, 0.83, 1.28, 1.52, t) + env(1.99, 2.14, 2.59, 2.77, t)
    if (wait > 0) {
      const early = t < 1.92,
        s = step(0, 1, early ? (t - 0.683) / 0.77 : (t - 2.038) / 0.701)
      const a = (early ? -2.58 : -2.12) + 1.74 * s,
        d = (early ? 4.16 : 2.14) * (1 - 0.81 * s ** 1.71)
      for (let j = 0; j < 2; j++) {
        const sign = j ? 1 : -1
        lamp(
          2 + j,
          sign * Math.cos(a) * d,
          0.39,
          sign * Math.sin(a) * d * 0.84,
          1.62,
          [1, 0.013, 0.018],
          0.93 * wait
        )
      }
    }
    return 0.13 + 0.22 * wait + 0.71 * p + 0.73 * q + 4.6 * release + coals * 0.94
  }
}
