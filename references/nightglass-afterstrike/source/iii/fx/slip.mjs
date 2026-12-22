import { V, seed, bell, mix, smooth, windowed, kick, spline, ramp } from './math.mjs'
import { spray, flare, mint, cream, magenta } from './particles.mjs'
import { seam, toWorld } from './seam.mjs'
import { cuts } from './scars.mjs'
import { yarn, needlePath } from './needle.mjs'
const punches = [
  [0.24, 0.712],
  [0.404, 0.753],
  [0.343, 0.643],
  [0.511, 0.684],
  [0.445, 0.572],
  [0.589, 0.601],
  [0.522, 0.499],
  [0.662, 0.528],
  [0.592, 0.438],
  [0.714, 0.476],
  [0.666, 0.386],
  [0.747, 0.44]
]
const times = [28, 42, 44, 45.3, 47.4, 48.8, 51.3, 53.8, 55.8, 57.7, 59.2, 61]
function rip(t) {
  return 94.63 - 12.74 * t
}
function gash(fx, p) {
  const r = seed(862),
    breaks = cuts(fx, mint, 628)
  const { m, move } = seam(fx)
  const across = toWorld(1, 0, 0).sub(toWorld(0, 0, 0))
  const line = (t) => toWorld(0, 0.017, 5.98 - t * 13.76)
  const shake = Array.from({ length: 169 }, () => r() - 0.5)
  for (let j = 0; j < 38; j++) {
    const u = (j + 0.45) / 38
    const a = line(u).setY(0.074),
      f = rip(u)
    const q = a.clone().addScaledVector(across, (r() - 0.5) * 1.97)
    if (j % 2 === 1) breaks.cut(a, q, f, 2.13, 0.156 + r() * 0.123, 0.113)
    p.chips(a, f, 8, { speed: 1.548, rise: 3.38 + r() * 3.61, size: 0.129, life: 1.742 })
    p.burst(a, f, 19, { speed: 1.533, rise: 4.696, size: 0.011, life: 0.851, tint: mint, power: 1.38 })
    if (j % 4 === 0)
      p.haze(a, f, 9, {
        tint: [0.249, 0.483, 0.396],
        size: 0.758,
        power: 0.316,
        delay: 2.14,
        speed: 0.76,
        rise: 1.19
      })
  }
  const scars = breaks.create()
  fx.on((f) => {
    m.visible = f > 28
    m.u.power.value = 0.039 + 1.391 * smooth(81, 89, f) - 0.419 * smooth(97, 120, f)
    scars.u.intensity.value = 0.841 + 1.21 * bell(f - 94, 8.366)
    move((u, j) => {
      const born = 61 - 33 * (1 - u),
        pre = smooth(born - 5, born + 2, f)
      const through = smooth(rip(u) - 0.42, rip(u) + 2.83, f)
      const progress = (0.043 * pre + 0.154 * through) * windowed(0.012, 0.19, 0.88, 1, u)
      const q = line(u).addScaledVector(
        across,
        (shake[j] + 0.33 * Math.sin(u * 72)) * (0.014 + through * 0.061)
      )
      const width = Math.max(0.0005, progress * (0.982 + 0.49 * shake[j]))
      return {
        center: q,
        normal: across,
        width,
        y: progress < 0.001 ? -0.19 : -0.011 + through * 0.094,
        depth: 0.23 + 0.57 * through
      }
    })
    if (f > 80)
      for (let i = 0; i < 9; i++) {
        const t = (i + 0.46) / 9
        const v = smooth(rip(t) - 1, rip(t) + 3, f)
        fx.lamp(
          i,
          line(t).add(V(0, 0.169, 0)),
          1.91,
          mint,
          v * (0.691 + 0.814 * kick(f - rip(t), 6.9) - 0.29 * smooth(95, 120, f))
        )
      }
  })
}
export function slip(fx) {
  const { at } = fx.view,
    p = spray(fx, 531),
    r = seed(887)
  const holes = punches.map(([x, y]) => at(x, y, 0.052))
  const { flight, decoy } = needlePath(fx, holes, times)
  const start = at(0.394, 0.516, 0.034)
  const thread = yarn(fx, 396, 0.032, 136),
    stray = yarn(fx, 286, 0.0069, 102, 1)
  const tail = yarn(fx, 106, 0.03, 44)
  const free = Array.from({ length: 5 }, (_, i) =>
    yarn(fx, 224, i === 0 ? 0.053 : 0.0104, 96 + i * 17, i === 0 ? 0 : 1)
  )
  const flare0 = flare(fx, mint, 0.748, 0, false)
  const holeGlow = holes.map((a, j) => {
    const f = times[j]
    fx.hit(f, 'stitch', a, 0.364)
    p.burst(a, f - 0.241, 65, {
      speed: 1.74,
      rise: 2.198,
      power: 1.96,
      life: 0.649,
      size: 0.014,
      tint: cream,
      delay: 1.33
    })
    p.burst(a, f, 31, {
      speed: 0.85,
      rise: 2.24,
      power: 1.27,
      life: 0.49,
      size: 0.013,
      tint: magenta,
      delay: 1.44
    })
    p.chips(a, f, 9, { size: 0.062, speed: 1.264, life: 1.761, rise: 2.97 })
    p.burst(a, rip(j / 11), 41, {
      speed: 1.047,
      rise: 3.694,
      power: 1.453,
      life: 0.671,
      size: 0.013,
      tint: magenta
    })
    return flare(fx, [1, 0.21, 0.076], 0.815, -0.311, false)
  })
  for (const [a, n] of [
    [start, 18.2],
    [decoy, 33]
  ]) {
    p.burst(a, n - 0.33, 109, {
      speed: 0.851,
      rise: 2.607,
      power: 2.6,
      tint: mint,
      size: 0.016,
      life: 0.66
    })
    p.chips(a, n, 12, { size: 0.083, rise: 4.49, speed: 1.26, life: 1.31 })
  }
  fx.hit(33, 'feint', decoy, 0.619)
  for (let i = 0; i < 6; i++) fx.hit(83.23 + i * 2.13, 'split', toWorld(0, 0, -5 + i * 1.933), 1.14)
  const final = [
    [0.183, 0.47, 2.1],
    [0.237, 0.369, 2.31],
    [0.389, 0.293, 2.47],
    [0.494, 0.314, 2.38],
    [0.59, 0.401, 1.978],
    [0.644, 0.363, 2.03],
    [0.597, 0.244, 2.39],
    [0.63, 0.169, 2.276],
    [0.719, 0.173, 1.98],
    [0.813, 0.211, 1.672],
    [0.887, 0.162, 1.576]
  ].map((q) => at(...q))
  const opening = [
    at(0.075, 0.817, 0.064),
    at(0.12, 0.742, 0.287),
    at(0.203, 0.692, 0.39),
    at(0.157, 0.558, 0.776),
    at(0.164, 0.467, 1.411)
  ]
  function escape(t, f) {
    const q = spline(final, t)
    const time = (f - 95) / 24
    q.y += 0.116 * Math.sin(13.46 * t - f * 0.223) + time * 0.46
    q.x += 0.19 * Math.sin(f * 0.187 + 17.24 * t) + time * 0.17
    q.z += 0.336 * Math.sin(f * 0.193 + 11.24 * t)
    return q
  }
  for (let i = 0; i < 506; i++) {
    const t = r(),
      f = rip(t) + 1.86 + r() * 8.23
    const pos = escape(t, f)
    p.burst(pos, f, 1, {
      tint: magenta,
      power: 2.031,
      size: 0.012,
      speed: 0.843,
      rise: 0.716,
      life: 0.601,
      g: 3.44,
      delay: 0.72,
      spread: 0.149,
      stretch: 0.017
    })
  }
  fx.on((f) => {
    const { n, eye } = flight(f)
    flare0(f < 30 ? start : decoy, 2.73 * (kick(f - 18, 5.36) + kick(f - 33, 4.27)), 1.328)
    const taken = Math.min(10, n)
    const active = windowed(26.94, 28.45, 93, 96, f)
    const tension = smooth(60, 69, f)
    function segment(j, t, out = V()) {
      const a = holes[j],
        b = holes[j + 1]
      const u = 4 * t * (1 - t)
      const next = times[j + 1]
      const amp =
        0.217 + 0.051 * Math.sin(j * 14.9) + 0.087 * kick(f - next, 6.01) * Math.sin((f - next) * 1.339)
      const q = out.copy(a).lerp(b, t)
      q.y += amp * u * (1 - 0.286 * tension)
      q.x += 0.094 * Math.sin(5 * t + j) * u * (1 - tension)
      q.z += 0.076 * Math.sin(4 * t + j) * u
      return q
    }
    function rope(t, out) {
      const k = t * 11,
        j = Math.min(10, Math.floor(k)),
        u = k - j
      const q = segment(j, u, out)
      if (j >= n && n < 11) {
        const s = n === 0 ? smooth(35, 42, f) : smooth(times[j], times[j + 1], f)
        if (j === n) {
          const pin = holes[n].clone().lerp(eye, u)
          pin.y += u * (1 - u) * 0.34
          q.lerp(pin, 1 - s)
        } else {
          const s0 = n === 0 ? smooth(35, 42, f) : smooth(times[n], times[n + 1], f)
          q.copy(eye).lerp(holes[n + 1], s0)
        }
      }
      const up = smooth(rip(t) - 0.49, rip(t) + 3.79, f)
      if (up > 0) {
        q.lerp(escape(t, f), up)
        q.y += 0.42 * Math.sin(Math.PI * up)
      }
      return q
    }
    const radius = (t) =>
      smooth(0.0, 0.012, t) *
      smooth(1, 0.991, t) *
      smooth(0.0, 0.025, taken + 1 - t * 11) *
      mixRadius(t)
    function mixRadius(t) {
      return f > 81 ? 1 : smooth(10.05, 9.997, t * 11)
    }
    thread(rope, active, radius)
    stray(
      (t, out) => {
        rope(t, out)
        out.x += 0.018 * Math.sin(t * 143 + f * 0.147)
        out.y += 0.022 * Math.cos(t * 92 - f * 0.308)
        out.z += 0.028 * Math.sin(t * 135)
        return out
      },
      active * 0.768,
      radius
    )
    const end = eye.clone().add(V(0.893, 0.204, -0.228))
    const initial = [...opening, eye]
    const extra = [
      eye,
      eye.clone().add(V(0.446, 0.177, 0.093)),
      end,
      end.clone().add(V(0.443, -0.315, 0.301))
    ]
    const guide =
      n >= 10
        ? holes[10]
        : n === 0
          ? mix(eye, holes[1], smooth(35, 42, f))
          : mix(eye, holes[n + 1], smooth(times[n], times[n + 1], f))
    const loose = windowed(18, 18.01, 80, 83, f)
    const tailFx = f < 18.1 ? 1 : loose
    tail(
      (t, out) => {
        const u = smooth(25.75, 29.29, f)
        const q = spline(initial, t, out)
        const lead = spline(extra, 1 - t)
        q.lerp(lead, u)
        if (f > 27.61) {
          const s = f < 61 ? 0.779 : 0.751
          const v = ramp(0, s, t)
          const front = guide.clone().lerp(eye, v)
          front.y += 4 * v * (1 - v) * (0.267 + 0.105 * Math.cos(f * 0.69))
          if (t >= s) {
            const h = ramp(s, 1, t)
            front.copy(spline(extra, h))
            front.y -= h * (1.073 + 0.252 * Math.sin(f * 0.551))
            front.x -= h * (1.164 + 0.268 * Math.sin(f * 0.31))
          }
          q.lerp(front, smooth(27.62, 28.82, f))
        }
        if (f < 28) q.x += 0.38 * Math.sin(12.41 * t + f * 0.461) * Math.sin(t * Math.PI)
        return q
      },
      tailFx,
      (t) => smooth(f < 28 ? 0 : 1, f < 28 ? 0.16 : 0.886, t)
    )
    for (let k = 0; k < free.length; k++) {
      const show = windowed(80.5, 84, 104 - k * 0.521, 117 - k * 0.423, f) * (k === 0 ? 1 : 0.773)
      free[k](
        (t, out) => {
          const q = escape(t, f)
          const s = smooth(rip(t) - 1.32, rip(t) + 4.32, f)
          const anchor = segment(Math.min(10, Math.floor(t * 11)), t === 1 ? 1 : (t * 11) % 1, out)
          if (s < 1) {
            q.lerp(anchor, 1 - s)
            q.y += 0.32 * Math.sin(Math.PI * s)
          }
          if (k) {
            const z = 0.045 + 0.177 * (0.5 + 0.5 * Math.sin(t * 12.24 + k * 33.62 + f * 0.146)) ** 2
            q.x += z * Math.cos(t * 19.153 + k * 23.12 + f * 0.241)
            q.y += z * Math.sin(t * 35.72 + k * 39.14 + f * 0.19)
            q.z += z * Math.sin(t * 41.731 + k * 18.29)
          }
          return q
        },
        show,
        (t) =>
          windowed(0.0, 0.08, 0.82, 1, t) *
          smooth(rip(t) - 1.44, rip(t) + 2.36, f) *
          smooth(118 - 18 * (1 - t), 101 - 17 * (1 - t), f)
      )
    }
    holes.forEach((a, j) => {
      const pin = windowed(times[j] - 0.36, times[j] + 0.19, rip(j / 11), rip(j / 11) + 1.74, f)
      const q = pin * (0.591 + kick(f - times[j], 3.41) * 1.757 + 0.133 * bell(f - rip(j / 11), 1.831))
      holeGlow[j](a, q, 0.781)
      fx.lamp(j, a.clone().add(V(0, 0.151, 0)), 1.291, [1, 0.062, 0.073], q * 0.63)
    })
    if (f < 40)
      fx.lamp(11, f < 30 ? start : decoy, 1.36, mint, 1.9 * (kick(f - 18, 5.36) + kick(f - 33, 4.27)))
  })
  gash(fx, p)
  p.build([0.221, 0.557, 0.426], 0.241)
}
