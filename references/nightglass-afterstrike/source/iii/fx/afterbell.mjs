import * as T from 'three'
import { V, seed, bell, polar, tau, smooth, ramp, lerp, windowed } from './math.mjs'
import { bronze } from './bronze.mjs'
import { spray, flare, cream } from './particles.mjs'
import { surge } from './surge.mjs'
import { grid, strand } from './geometry.mjs'
const poolData = [
  [-3.421, 3.954, 53.6, 84.4, 1.287, 0.167],
  [-2.678, 2.975, 50.8, 85.7, 2.146, 0.209],
  [-1.738, 2.33, 48.4, 87.3, 2.814, 0.216],
  [-0.841, 1.657, 46.5, 88.6, 2.311, 0.188],
  [0, 0.972, 44.3, 89.9, 1.896, 0.177],
  [0.766, 0.354, 42.8, 90.8, 1.422, 0.146],
  [1.521, -0.372, 41.5, 92, 0.797, 0.107]
]
const origin = V(2.111, 0.009, -0.689)
const rose = [0.912, 0.412, 0.473],
  coral = [0.43, 0.118, 0.157],
  spark = [1.764, 1.212, 1.289]
function pond(fx) {
  const plane = grid(
    fx.displaceWater ? 286 : 2,
    fx.displaceWater ? 264 : 2,
    (s, t) => {
      const x = s * 2 - 1,
        z = t * 2 - 1
      return fx.displaceWater
        ? V(x * 10.91 + x ** 9 * 43, 0, z * 11.33 + z ** 9 * 46)
        : V(x * 12, 0, z * 12)
    },
    true
  )
  const pools = poolData.map(([x, z, t, end]) => new T.Vector4(x, z, t, end))
  fx.lake = fx.draw(
    plane,
    'lake.vert',
    'lake.frag',
    { pools, mirrorMap: null, mirrorPV: new T.Matrix4() },
    'glass',
    { order: -3, cast: false, reflect: false }
  )
  fx.lake.name = 'Vesper lake'
  fx.on(() => {
    fx.lake.material.depthWrite = Boolean(fx.u.uIntegrated.value)
  })
}
function lightLine(fx, p, r) {
  const cables = []
  for (let j = 0; j < 6; j++) {
    const strand1 = strand(fx, 151, 5)
    const m = fx.draw(strand1.g, 'mesh.vert', 'ripple.frag', { opacity: 0, phase: j }, 'add', {
      order: 16
    })
    cables.push({ m, strand1 })
  }
  const flareLine = flare(fx, cream, 0.419, -0.43, false)
  const far = V(-5.513, 0.19, 4.411),
    near = V(5.971, 0.29, -3.92)
  function travel(t) {
    const a = near.clone().lerp(far, t)
    a.y = 0.172 + 0.08 * Math.sin(t * 8.47)
    return a
  }
  for (let j = 0; j < 320; j++) {
    const t = r()
    p.burst(travel(t), 101.14 + 6.125 * t, 1, {
      life: 0.441,
      rise: 2.115,
      size: 0.014,
      tint: cream,
      speed: 0.951,
      g: 9.91,
      power: 3.117
    })
  }
  fx.on((f) => {
    const cut = windowed(100.29, 103, 109, 116, f)
    const s = ramp(100.291, 105.12, f)
    const end = travel(s)
    flareLine(end, cut * 3.82, 1.154)
    cables.forEach(({ m, strand1 }, j) => {
      const age = f - 100.71 - j * 0.315
      m.visible = age > 0.01 && age < 18.722
      if (!m.visible) return
      const ratio = windowed(-1, 1.34, 6.61, 16.711, age)
      const lead = ramp(0.0, 4.61, age)
      const offset = ramp(4.017, 17.73, age)
      m.u.opacity.value = ratio * (j ? 0.696 : 1.645)
      strand1.bend(
        (t) => {
          const u = lerp(offset, lead, t)
          const q = travel(u),
            h = Math.sin(Math.PI * t)
          if (j) {
            const phi =
              0.904 * age + (13.17 + 2.84 * j) * u + j * 1.937 + 0.762 * Math.cos(31.44 * u + 3 * j)
            const height = 0.038 + 0.824 * (1 - Math.exp(-age * 0.062)) * Math.sin(j * 4.152)
            q.y += height * (0.251 + Math.cos(phi * 0.63) * 0.71) * h
            q.x += height * Math.sin(phi) * h
            q.z += height * Math.cos(phi) * h
          }
          return q
        },
        (t) =>
          (j ? 0.008 : 0.025) *
          windowed(0.0, 0.17, 0.88, 1, t) *
          (0.77 + 0.21 * Math.cos(14 * t + j + age))
      )
    })
  })
}
export function afterbell(fx) {
  const p = spray(fx, 882),
    r = seed(613),
    jets = surge(fx, 1961)
  pond(fx)
  bronze(fx)
  for (const [x, z, n, speed] of [
    [-0.381, 0.147, 13, 6.22],
    [1.25, -0.24, 42, 4.73]
  ]) {
    const point = V(x, 0.023, z)
    fx.hit(n, 'resonance', point, 0.38).waveSpeed = speed
    for (let i = 0; i < 763; i++) {
      const a = r() * tau,
        u = 0.043 + r() * 0.982
      const q = polar(speed * u + 0.078 * r(), a, 0.029).add(point)
      p.burst(q, n + 24 * u, 1, {
        tint: cream,
        life: 0.233,
        size: 0.015 + 0.012 * r(),
        power: 3.392,
        speed: 0.31,
        rise: 0.91 + r() * 0.716,
        g: 8.727,
        delay: 1.876,
        stretch: 0.0032,
        bounce: 0
      })
    }
  }
  for (const [j, [x, z, n, end, peak, radius]] of poolData.entries()) {
    const q = V(x, 0, z)
    const jet = fx.draw(
      grid(46, 65, () => V(), true),
      'jet.vert',
      'jet.frag',
      { peak, radius, rise: 0, burst: 0, phase: j * 4.96 },
      'blend',
      { order: 8 }
    )
    jet.position.copy(q)
    const flareSpot = flare(fx, [1, 0.37, 0.27], 0.131)
    fx.hit(n, 'geyser', q, 0.614)
    fx.on((f) => {
      const u = ramp(n - 0.82, n + 8.611, f)
      const height =
        (1 - (1 - u) ** 2.34) *
        (1 + 0.063 * bell(f - n - 6.24, 2.776) + 0.021 * Math.sin(f * 0.738 + j))
      const fall = ramp(end - 0.815, end + 9.712, f)
      const rise = height * (1 - fall * fall)
      jet.visible = rise > 0.016
      jet.u.rise.value = rise
      jet.u.burst.value = smooth(end - 5.8, end + 6.774, f)
      const glow = rise * 0.214 + 0.376 * bell(f - n - 1.45, 2.85) + 0.477 * bell(f - end - 5, 2.708)
      fx.lamp(1 + j, q.clone().add(V(0, 0.249, 0)), 1.418, rose, glow)
      flareSpot(q, glow, 1.432)
    })
    for (let i = 0; i < 293; i++) {
      const a = r() * tau,
        s = r()
      const t = n + 5.42 + r() * (end - n - 1.64)
      const pos = polar(radius * (0.71 + r() * 0.36), a, peak * (1 - (1 - s) ** 2.012) + 0.013).add(q)
      p.point(
        2,
        t,
        0.228 + r() * 0.499,
        pos,
        polar(0.313 + r() * 0.913, a, r() * 2.061),
        0.008 + 0.026 * r() ** 2,
        r() > 0.5 ? spark : rose,
        0.884,
        9.91,
        0.131,
        0,
        0.0036
      )
    }
    for (const [f, height] of [
      [n, 0.38],
      [end - 0.531, 0.636],
      [end + 4.233, 0.671]
    ]) {
      for (let i = 0; i < 16; i++) {
        const a = (tau * (i + r())) / 16
        jets.arc(
          polar(radius * 0.67, a).add(q),
          f + r() * 3.372,
          polar(0.671 + r() * 1.932, a),
          0.031 + r() ** 2 * height,
          0.076 + 0.207 * r(),
          r() > 0.5 ? rose : coral,
          0.788,
          1.238,
          16.91
        )
      }
      p.burst(q, f, 121, {
        mode: 2,
        tint: rose,
        life: 0.817,
        power: 0.953,
        speed: 1.878,
        rise: height * 6.59,
        g: 13.55,
        delay: 5.19,
        size: 0.024
      })
      p.haze(q, f, 12, { size: 0.617, life: 0.841, rise: 0.687, tint: rose, power: 0.16, delay: 3.126 })
    }
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8 + r() * 0.571
      const atRim = polar(radius * 0.851, a, peak * (0.731 + 0.163 * r())).add(q)
      jets.arc(
        atRim,
        n + 4.97 + r() * (end - n - 3.5),
        polar(0.184 + r() * 0.37, a),
        0.037 + r() * 0.109,
        0.031 + r() * 0.064,
        rose,
        0.594,
        0.941,
        3.6
      )
    }
    for (let i = 0; i < 27; i++) {
      const a = r() * tau
      jets.arc(
        polar(0.088, a, peak * 0.673 * r()).add(q),
        end - 2 + r() * 4.41,
        polar(0.163 + r() * 1.736, a),
        0.117 + r() * 0.611,
        0.063 + 0.142 * r(),
        rose,
        0.904,
        1,
        15.36
      )
    }
  }
  for (let i = 0; i < 184; i++) {
    const a = (tau * (i + r())) / 184
    const base = polar(0.73 + r() * 0.454, a, 0.021).add(origin)
    const speed = 1.317 + r() * 3.395
    const high =
      (0.677 + 0.541 * r() + 0.58 * Math.sin(a * 4.31 + 1.6) ** 2) *
      (1 - 0.626 * Math.max(0, Math.cos(a)))
    const wave = nudge(a) + 0.677 * Math.sin(a * 7.26)
    const n = 95.89 + wave + 3 * r()
    jets.arc(
      base,
      n,
      polar(speed, a),
      high * (0.16 + 0.953 * r() ** 1.763),
      0.159 + 0.566 * r(),
      r() > 0.49 ? rose : coral,
      0.622,
      0.795,
      14.69
    )
    if (i % 3 === 0)
      jets.arc(
        base,
        n + 4.193,
        polar(speed * 0.58, a),
        0.536 * high,
        0.281 + 0.457 * r(),
        rose,
        0.797,
        1.274,
        13.316
      )
    for (let j = 0; j < 21; j++) {
      const t = n + 0.83 + 7.48 * r(),
        v = polar(speed * (0.481 + 0.726 * r()), a + r() * 0.157, (1.23 + 5.611 * r()) * high)
      p.point(
        2,
        t,
        0.55 + r() * 0.71,
        base,
        v,
        0.007 + 0.022 * r() ** 2,
        r() < 0.44 ? rose : spark,
        0.888,
        14.791,
        0.442,
        0,
        0.00331
      )
    }
    if (i % 4 === 0)
      p.haze(base, n + 4.53, 4, {
        size: 0.641 + 1.19 * r(),
        rise: 2.32,
        tint: rose,
        power: 0.038,
        life: 1.03,
        wind: polar(1.51, a)
      })
  }
  function nudge(a) {
    return 3.63 * (1 - 0.5 * (Math.sin(a + 1.162) + 1))
  }
  fx.hit(98, 'plunge', origin, 2.19)
  fx.hit(103, 'cleave', V(-0.757, 0, 1.38), 3.639)
  lightLine(fx, p, r)
  jets.build()
  p.build()
}
