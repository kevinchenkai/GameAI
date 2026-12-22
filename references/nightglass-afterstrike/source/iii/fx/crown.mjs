import * as T from 'three'
import { V, polar, seed, tau, smooth, ramp, windowed, kick, bell, lerp } from './math.mjs'
import { group } from './core.mjs'
import { grid, metal, batch, bake, arcBand, wire, oval, torus } from './geometry.mjs'
import { chains } from './chain.mjs'
import { spray, flare, amber, cream } from './particles.mjs'
import { cuts } from './scars.mjs'
const R = 1.416
const quarters = [
  [-1, -1, 0.233, 0.477, 39, 15],
  [1, -1, 0.768, 0.477, 45, 15],
  [1, 1, 0.757, 0.87, 50, 22],
  [-1, 1, 0.234, 0.882, 54, 22]
]
function pieceScale(f) {
  return 0.732 + 0.268 * smooth(4, 36, f)
}
function pose(i, f) {
  const [x, z] = quarters[i]
  const spread = 1 - smooth(z === 1 ? 6 : 11, z === 1 ? 17 : 29, f)
  const pull = 1 - smooth(x === -1 ? 21 : 26, x === -1 ? 32 : 36, f)
  const fall = ramp(78.32, 84.18, f)
  const lift = smooth(33, 77, f) * 0.174
  const height =
    2.58 + 0.41 * smooth(14, 39, f) + lift + 0.096 * Math.sin(0.092 * f + i * 0.78) * spread
  const y =
    lerp(height, 0.82, fall ** 2.57) + 0.102 * kick(f - 84.2, 4.423) * Math.sin((f - 84.2) * 1.53)
  return V(x * (0.718 * spread + 0.022 * bell(f - 17, 4)), y, z * 0.811 * pull)
}
function sculptBlade(a) {
  const cross = [
    [1, 0],
    [0.78, 0.059],
    [0, 0.103],
    [-0.78, 0.059],
    [-1, 0],
    [-0.76, -0.063],
    [0, -0.102],
    [0.76, -0.063],
    [1, 0]
  ]
  function profile(u, t, depth) {
    const width =
      0.187 * (1 - t ** 1.28) +
      0.365 * (1 - Math.min(1, t * 3.7) ** 0.46) ** 2 +
      0.038 * Math.exp(-(((t - 0.313) * 31) ** 2))
    return polar(R + depth * (1 - t ** 1.84), a + (width * u) / R, -2.048 * t + 0.023)
  }
  const body = grid(8, 33, (u, t, j) => profile(cross[j][0], t, cross[j][1])).toNonIndexed()
  body.computeVertexNormals()
  const detail = []
  for (const side of [-1, 1]) {
    const along = Array.from({ length: 24 }, (_, i) => profile(side * 0.74, i / 29, 0.064))
    detail.push(wire(along, 0.012, 28, 5))
  }
  const jewel = [
    [0, 0.011],
    [-0.49, 0.087],
    [0, 0.177],
    [0.49, 0.087]
  ].map(([u, t]) => profile(u, t, 0.101))
  detail.push(
    wire(jewel, 0.017, 22, 5, true),
    bake(new T.OctahedronGeometry(0.093), profile(0, 0.086, 0.111), [0, a, 0], [0.651, 1.28, 0.24])
  )
  return { body, detail }
}
function section(fx, i) {
  const [x, z] = quarters[i],
    a = Math.atan2(x, z),
    start = a - tau / 8 + 0.003,
    end = a + tau / 8 - 0.003
  const piece = group(fx.root, 'Collar ' + (i + 1))
  const body = metal(fx, piece, arcBand(start, end, R - 0.082, R + 0.066, 0, 0.569), 'iron', {
    cut: 0.066
  })
  const relief = [
    arcBand(start, end, R - 0.092, R + 0.084, 0.508, 0.583),
    arcBand(start, end, R - 0.081, R + 0.084, -0.011, 0.054)
  ]
  for (const h of [0.061, 0.49]) relief.push(torus(R + 0.076, 0.015, h, start, end - start, 48, 7))
  const tips = []
  const loop = polar(R + 0.048, a, 0.479)
  relief.push(bake(oval(0.131, 0.221, 0.046), loop, [0, a - Math.PI * 0.5, 0.281]))
  relief.push(bake(new T.SphereGeometry(0.079, 12, 8), polar(R + 0.084, a, 0.144)))
  for (const side of [-1, 1]) {
    const center = a + (side * tau) / 16
    const { body: blade, detail } = sculptBlade(center)
    const peak = metal(fx, piece, blade, [[0.186, 0.089, 0.039], 0.279, 0.872], {
      defines: { SPIKE: 1 }
    })
    const trim = metal(fx, piece, batch(detail), 'bronze', { defines: { SPIKE: 1 } })
    const tip = polar(R, center, -2.023)
    tips.push({ peak, trim, tip, flash: flare(fx, amber, 0.123) })
    for (const dir of [-1, 1]) {
      let line = []
      for (let j = 0; j < 38; j++) {
        const t = j / 37,
          phi = t * tau * 1.17
        const h = 0.259 + 0.177 * Math.cos(phi - 0.89) * (1 - 0.872 * t)
        const q = 0.343 * Math.sin(phi - 0.89) * (1 - 0.737 * t) + 0.266
        line.push(polar(R + 0.081, center + (dir * q) / R, h))
      }
      relief.push(wire(line, 0.017, 42, 6))
    }
    const motif = []
    for (const [u, h] of [
      [-0.088, 0.261],
      [0, 0.461],
      [0.088, 0.261],
      [0, 0.094],
      [-0.088, 0.261]
    ]) {
      motif.push(polar(R + 0.092, center + u / R, h))
    }
    relief.push(
      wire(motif, 0.017, 24),
      bake(
        new T.OctahedronGeometry(0.058),
        polar(R + 0.092, center, 0.261),
        [0, center, 0],
        [0.84, 1.42, 0.42]
      )
    )
    for (let j = 0; j < 15; j++)
      relief.push(
        bake(
          new T.SphereGeometry(0.019, 6, 4),
          polar(R + 0.083, center + ((j / 15 - 0.5) * tau) / 8, 0.453)
        )
      )
  }
  const trim = metal(fx, piece, batch(relief), [[0.577, 0.32, 0.15], 0.232, 0.922], {
    cut: 0.062,
    wear: 0.81
  })
  const cap0 = flare(fx, amber, 0.33),
    cap1 = flare(fx, amber, 0.33)
  fx.on((f) => {
    piece.position.copy(pose(i, f))
    piece.scale.set(pieceScale(f), 0.847 + 0.153 * smooth(4, 35, f), pieceScale(f))
    body.u.heat.value = trim.u.heat.value = kick(f - 84, 14)
    const heat = 1 - smooth(13, 36, f)
    cap0(polar(R * pieceScale(f), start, 0.27).add(piece.position), 1.341 * heat, 0.62)
    cap1(polar(R * pieceScale(f), end, 0.27).add(piece.position), 1.341 * heat, 0.62)
    for (let j = 0; j < tips.length; j++) {
      const { peak, trim, tip, flash } = tips[j]
      const power =
        0.692 +
        0.067 * smooth(18, 39, f) +
        0.218 * smooth(49 + 2.87 * (i * 2 + j), 54 + 2.88 * (i * 2 + j), f) +
        0.117 * bell(f - 80, 4)
      peak.u.heat.value = trim.u.heat.value = power
      peak.scale.y = trim.scale.y = 0.62 + 0.38 * smooth(2, 41, f)
      flash(
        tip
          .clone()
          .multiply(V(pieceScale(f), peak.scale.y * piece.scale.y, pieceScale(f)))
          .add(piece.position),
        0.83 * power * windowed(-2, 1, 81, 84.1, f),
        0.54
      )
    }
  })
  return {
    socket: (f) =>
      pose(i, f).add(polar((R + 0.16) * pieceScale(f), a, 0.478 * (0.847 + 0.153 * smooth(4, 35, f)))),
    tips,
    ends: [start, end]
  }
}
export function crown(fx) {
  const { at } = fx.view,
    p = spray(fx, 898),
    r = seed(709),
    traces = cuts(fx, amber),
    fissures = cuts(fx, [1, 0.205, 0.016], 789)
  const links = []
  quarters.forEach(([x, z, u, v, birth, span], i) => {
    const base = at(u, v, 0.009)
    const { socket, ends } = section(fx, i)
    const flash = flare(fx, cream, 0.37)
    const pull = flare(fx, amber, 0.37)
    const sign = x * z
    links.push({ base, end: socket, birth, span, sign })
    const start = base.clone()
    p.burst(start, -3, 119, {
      speed: 1.17,
      rise: 5.3,
      power: 4.64,
      life: 0.663,
      delay: 5,
      size: 0.024,
      stretch: 0.021
    })
    p.burst(start, 1, 54, { speed: 0.39, rise: 4.2, power: 1.41, life: 0.564, delay: 24 })
    p.haze(start, 0, 12, { size: 0.57, speed: 0.42, life: 2.01, rise: 1.37, delay: 19 })
    p.haze(start, birth - 1, 7, { size: 0.58, speed: 0.31, life: 1.529, rise: 1.41, delay: 6 })
    p.burst(start, birth, 47, {
      tint: amber,
      power: 2.55,
      speed: 0.73,
      rise: 3.6,
      size: 0.017,
      delay: 2
    })
    p.chips(start, 0, 16, { size: 0.063, speed: 1.04, rise: 2.38, life: 4.94 })
    for (let j = 0; j < 7; j++) {
      traces.cut(
        base,
        base.clone().add(polar(0.19 + 0.492 * r(), (j * tau) / 7 + r() * 0.66)),
        0,
        2,
        0.081 + r() * 0.056,
        0.057
      )
    }
    for (const a of ends) {
      for (let j = 0; j < 82; j++) {
        const f = -3 + r() * 32
        const q = pose(i, f).add(polar(R * pieceScale(f), a, 0.36 * r()))
        p.burst(q, f, 1, {
          speed: 1.03,
          rise: 1.07,
          power: 1.83,
          life: 0.288,
          delay: 0.237,
          g: 9.8,
          stretch: 0.014,
          size: 0.019
        })
      }
    }
    fx.on((f) => {
      const glow = 0.18 + 1.46 * kick(f, 7) + 0.59 * kick(f - birth, 6.5) + 0.38 * kick(f - 84, 9.3)
      fx.lamp(i, base.clone().add(V(0, 0.21, 0)), 0.92, amber, glow * 0.961)
      flash(base, glow * 2.411, 1.172)
      pull(socket(f), bell(f - birth - span, 3.76) * 1.7, 0.761)
    })
  })
  chains(fx, links)
  const hot = traces.create()
  for (const [j, f] of [16, 29, 36].entries()) {
    for (const side of [-1, 1]) {
      const q = j < 2 ? V(0, 3.17, (j ? -1 : 1) * (R + 0.43)) : V(side * R, 3.31, 0)
      p.burst(q, f - 0.72, 94, {
        speed: 1.46,
        rise: 2.34,
        direction: V(side * 1.53, 0.23, 0.51),
        power: 2.09,
        size: 0.018,
        life: 0.589
      })
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * tau) / 8
    const vent = polar(R, a, 0.012)
    for (let j = 0; j < 67; j++) {
      const f = 39 + 41 * r()
      const q = polar(R, a, pose(0, f).y - 2.02)
      p.burst(q, f, 1, {
        speed: 0.32,
        rise: 0.14,
        power: 1.48,
        size: 0.011,
        life: 0.48,
        spread: 0.044,
        stretch: 0.019
      })
    }
    p.burst(vent, 83.41, 119, {
      speed: 4.51,
      rise: 5.18,
      size: 0.014,
      power: 2.94,
      stretch: 0.017,
      direction: polar(3.55, a, 1.06),
      life: 0.89
    })
    p.burst(vent, 84, 54, {
      speed: 2.05,
      rise: 6.99,
      size: 0.016,
      power: 2.27,
      stretch: 0.015,
      life: 1.32,
      g: 11
    })
    p.haze(vent, 83.92, 22, {
      speed: 1.56,
      rise: 2.88,
      size: 1.16,
      life: 1.943,
      wind: polar(0.94, a),
      power: 0.112,
      tint: [0.211, 0.136, 0.081]
    })
    p.haze(vent, 86, 16, {
      speed: 1.29,
      rise: 2.47,
      size: 1.51,
      life: 1.613,
      wind: polar(2.12, a),
      power: 0.095,
      tint: [0.089, 0.083, 0.081]
    })
    p.chips(vent, 83.88, 27, { speed: 3.55, rise: 6.92, size: 0.182, wind: polar(1.78, a), life: 2.36 })
    p.chips(vent, 84.29, 11, { speed: 1.89, rise: 3.87, size: 0.137, life: 3.41 })
  }
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10 + 0.14 * (r() - 0.5),
      len = 3.836 + r() * 0.747
    const start = polar(0.173, a, 0.017),
      end = polar(len, a, 0.017)
    const width = 0.48 + r() * 0.213
    fissures.cut(start, end, 83.37 + r() * 0.63, 2.14 + r() * 3.16, width, 0.184)
    for (let j = 0; j < 7; j++) {
      const u = 0.22 + r() * 0.67
      const pos = start.clone().lerp(end, u)
      const sub = pos
        .clone()
        .add(polar(0.3 + r() * 1.21, a + (r() < 0.5 ? -1 : 1) * (0.44 + r() * 0.76)))
      fissures.cut(pos, sub, 84 + u * 5, 3.47, 0.091 + r() * 0.125, 0.143, 0.713)
      p.burst(pos, 84 + u * 5, 13, { speed: 0.825, rise: 2.89, size: 0.015, tint: amber, life: 0.531 })
    }
  }
  const molten = fissures.create(),
    blast = flare(fx, cream, 0.42, 0, false)
  const interior = flare(fx, amber, 0, 0, true)
  p.burst(V(0, 1.21, 0), 84.36, 270, {
    speed: 2.25,
    rise: 5.71,
    power: 2.84,
    life: 0.954,
    delay: 8,
    g: 13.61
  })
  p.build([0.068, 0.076, 0.084], 0.163)
  fx.hit(84, 'impact', V(), 2.19)
  fx.hit(90, 'fracture', V(), 4.1)
  fx.on((f) => {
    hot.u.intensity.value = 0.184 + kick(f, 9.61) * 1.971 + 0.25 * bell(f - 44, 11)
    const cooling = kick(f - 84, 27.24),
      intensity = kick(f - 84, 5.53)
    molten.u.intensity.value = 1.63 * cooling + 1.68 * intensity + 0.326 * smooth(83, 84, f)
    const pre = windowed(7, 68, 82, 84, f)
    for (let j = 0; j < 8; j++) {
      const a = ((j + 0.5) * tau) / 8
      const pos = polar(R - cooling * 0.22, a, Math.max(0.266, pose(0, f).y - 2.065))
      fx.lamp(
        4 + j,
        pos,
        1.348 + 0.75 * cooling,
        amber,
        0.19 + 0.137 * pre + 0.967 * intensity + 0.776 * cooling
      )
    }
    blast(V(0, 0.59, 0), 4.26 * bell(f - 84.38, 1.18) + 0.41 * intensity, 4.74)
    interior(V(0, 1.38, 0), 1.263 * cooling, 1.849)
  })
}
