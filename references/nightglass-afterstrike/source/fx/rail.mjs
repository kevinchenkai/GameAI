import * as T from 'three'
import { attribute, instances, tau, step, env, pulse } from './core.mjs'
import { strips, particles, pressure } from './emitter.mjs'
function machined(fx) {
  const pos = [],
    idx = [],
    surface = [],
    segments = 8,
    arc = tau / segments
  function rail(section, start, end, material, samples = 21) {
    const offset = pos.length / 3
    for (let s = 0; s <= samples; s++) {
      const w = s / samples,
        a = arc * (start + (end - start) * w)
      for (let i = 0; i < section.length; i++) {
        const [radius, axis, m] = section[i]
        pos.push(axis, radius * Math.cos(a), radius * Math.sin(a))
        surface.push(m ?? material, w, a)
        if (!s || !i) continue
        const p = offset + s * section.length + i,
          b = p - section.length
        idx.push(b - 1, p - 1, p, b - 1, p, b)
      }
    }
    for (const s of [0, samples]) {
      const n = offset + s * section.length
      for (let j = 1; j < section.length - 2; j++) idx.push(n, n + j, n + j + 1)
    }
  }
  function band(r, d, x, w, mat, from = 0.01, to = 0.99, num = 21) {
    const a = r - d / 2,
      b = r + d / 2,
      f = x - w / 2,
      u = x + w / 2,
      t = Math.min(0.023, d * 0.24, w * 0.2)
    rail(
      [
        [a, f + t],
        [a, u - t],
        [a + t, u],
        [b - t, u],
        [b, u - t],
        [b, f + t],
        [b - t, f],
        [a + t, f],
        [a, f + t]
      ],
      from,
      to,
      mat,
      num
    )
  }
  band(2.22, 0.33, 0, 0.343, 0)
  band(2.01, 0.054, 0, 0.23, 0)
  band(1.98, 0.02, 0, 0.041, 2)
  band(2.434, 0.095, 0, 0.258, 0)
  band(2.481, 0.026, 0, 0.043, 1)
  band(2.55, 0.049, 0, 0.11, 1, 0.18, 0.82)
  for (const s of [-1, 1]) {
    band(2.125, 0.032, s * 0.178, 0.047, 1)
    band(2.25, 0.05, s * 0.184, 0.032, 2, 0.069, 0.926)
    band(2.356, 0.036, s * 0.183, 0.061, 1)
    for (let j = 0; j < 7; j++) {
      const n = j / 7 + 0.039
      band(2.175, 0.042, s * 0.188, 0.04, 1, n, n + 0.034, 1)
    }
  }
  band(2.24, 0.617, 0, 0.474, 1, 0.01, 0.123, 4)
  band(2.32, 0.362, 0, 0.52, 0, 0.018, 0.108, 3)
  band(2.225, 0.204, 0, 0.526, 2, 0.047, 0.079, 1)
  band(2.251, 0.373, 0, 0.412, 0, 0.42, 0.58, 4)
  band(2.25, 0.144, 0, 0.435, 1, 0.46, 0.54, 3)
  const geo = new T.BufferGeometry()
  attribute(geo, 'position', pos)
  attribute(geo, 'finishID', surface)
  geo.setIndex(idx)
  const inst = instances(geo, segments * 3, fx.rng)
  attribute(
    inst,
    'part',
    Array.from({ length: segments * 3 }, (_, i) => i),
    1,
    true
  )
  fx.draw(inst, 'gate.vert', 'gate.frag', {}, 'solid')
}
export function rail(fx) {
  machined(fx)
  const { fan, emit, finish } = particles(fx),
    r = fx.rng,
    h = fx.spec.hit
  const azure = [0.127, 0.52, 1.36],
    hot = [0.53, 1.74, 3.95],
    cold = [0.027, 0.282, 1.46]
  const stars = [0, 1, 2].map(() => fx.flash(azure, 1, 0.439))
  const pulseStar = fx.flash([0.35, 0.75, 1.36], 1.04, 0.437),
    detonate = fx.flash(azure, 1.16, -0.56)
  strips(fx, 29, 112, 1, 'conduit.vert', 'plasma.frag', { stage: 0 })
  strips(fx, 21, 151, 1, 'conduit.vert', 'plasma.frag', { stage: 1 })
  strips(fx, 42, 98, 1, 'conduit.vert', 'plasma.frag', { stage: 2 })
  strips(fx, 9, 86, 1, 'conduit.vert', 'plasma.frag', { stage: 3 })
  for (let i = 0; i < 3; i++) {
    const x = 3.38 * (i - 1),
      z = -2.32 * (i - 1),
      at = 1.5 + i / 3
    fan(at, [x, 2.54, z], 'spark', 346, {
      r: 0.037,
      color: hot,
      alternate: [0.81, 0.361, 0.105],
      speed: 7.6,
      height: 4.7,
      life: 1.22,
      delay: 0.11,
      stretch: 1.73,
      gravity: 16.5
    })
    fan(at, [x, 2.62, z], 'mist', 19, {
      color: [0.141, 0.214, 0.27],
      speed: 5,
      height: 1.34,
      r: 1.34,
      life: 1.47,
      gravity: 0.5
    })
    for (let k = 0; k < 306; k++) {
      const a = r() * tau,
        b = 2.06 + r() * 0.47,
        y = 2.62 + Math.cos(a) * b,
        d = Math.sin(a) * b
      emit(
        'star',
        r() * at - 0.27,
        [x + 0.565 * d, y, z + 0.824 * d],
        [1.36 * r(), 0.8 * r(), -r()],
        0.01 + 0.025 * r(),
        0.17 + r() * 0.24,
        hot,
        -0.39,
        0.38
      )
    }
  }
  const P = [3.38, 0.32, -2.32]
  fan(h, P, 'spark', 710, {
    r: 0.049,
    color: hot,
    alternate: cold,
    speed: 9.31,
    height: 8.63,
    stretch: 1.49,
    delay: 0.26,
    life: 1.69
  })
  fan(h, P, 'rock', 131, { r: 0.18, color: azure, speed: 7, height: 6.74, delay: 0.16, life: 1.55 })
  fan(h, P, 'mist', 49, {
    r: 1.46,
    color: [0.088, 0.135, 0.206],
    speed: 4.53,
    height: 2.11,
    life: 1.52,
    gravity: 0.96
  })
  pressure(fx, P[0], P[2], h, 3.92, 0.782, azure, 0, 0.79)
  finish()
  fx.animate = (t, dt) => {
    const active = env(1.426, 1.55, 2.46, 2.73, t),
      core = env(-0.16, 0, 1.46, 1.84, t),
      after = env(2.46, 2.58, 2.94, 3.9, t)
    for (let i = 0; i < 3; i++) {
      const x = 3.38 * (i - 1),
        z = -2.32 * (i - 1),
        u = t - (1.5 + i / 3)
      const f = pulse(u - 0.034, 0.133) * 1.77 + (i === 0 ? core * (0.77 + 0.53 * t * t) : 0) + active * 0.29
      const charge = (0.56 - 0.2 * i) * (1 - step(-0.03, 0.61, u))
      stars[i](x, 2.62, z, f, 4.51)
      fx.lamp(i, x, 1.26, z, 2.32, azure, charge + 0.8 * f)
    }
    const q = step(1.49, 2.21, t) * 2 - 1
    pulseStar(3.38 * q, 2.62, -2.32 * q, active * 1.54, 3.61)
    const impact = pulse(dt - 0.055, 0.151) * 1.91
    detonate(3.38, 1.4, -2.32, impact + after * 0.42, 5.48)
    fx.lamp(3, 3.38, 0.61, -2.32, 2.6, azure, impact * 1.58 + 0.73 * after)
    return 0.12 + 0.26 * core + active * 0.96 + 1.61 * impact + after * 0.67
  }
}
