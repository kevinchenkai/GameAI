import * as T from 'three'
import { V, seed, smooth, kick } from '../fx/math.mjs'
import { group } from '../fx/core.mjs'
import { bridgeAngle } from '../fx/seam.mjs'
import { blocks } from './blocks.mjs'
function arch(b, cx, cy, cz, inner, outer, thickness, count, dir = 0) {
  for (let j = 0; j < count; j++) {
    const a = (Math.PI * (j + 0.006)) / count,
      t = (Math.PI * (j + 0.994)) / count
    const lum = 0.847 + 0.261 * b.r()
    const vertex = (edge, r, d) => {
      const x = cx + Math.cos(edge) * r,
        y = cy + Math.sin(edge) * r,
        z = cz + thickness * d * 0.5
      return dir ? V(z, y, x) : V(x, y, z)
    }
    const q = [
      vertex(a, inner, -1),
      vertex(t, inner, -1),
      vertex(t, outer, -1),
      vertex(a, outer, -1),
      vertex(a, inner, 1),
      vertex(t, inner, 1),
      vertex(t, outer, 1),
      vertex(a, outer, 1)
    ]
    for (const [x, y, z, w] of [
      [0, 1, 2, 3],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [2, 3, 7, 6],
      [0, 3, 7, 4],
      [1, 2, 6, 5]
    ]) {
      b.patch(q[x], q[y], q[z], q[w], 0.81, 0.89, 0.93, 0.891, 1, lum, j * 0.47)
    }
  }
}
export function crossing({ fx, stone, level }) {
  const bridge = group(level, 'The crossing')
  bridge.rotation.y = bridgeAngle
  const floor = blocks(303),
    archway = blocks(342),
    distant = blocks(743),
    detail = blocks(3452)
  const r = seed(7334)
  const side = 4.472
  for (let j = -32; j < 13; j++) {
    const z = j * 1.043
    for (let i = -4; i < 4; i++) {
      const strip = i >= -2 && i <= 1 && j >= -5 && j <= 6
      const b = strip ? blocks(i * 12 + j + 740) : floor
      const x = i + 0.5
      b.block(
        strip ? 0 : x,
        -r() * 0.021,
        strip ? 0 : z,
        0.974,
        0.831,
        1.022,
        strip ? 5 : 0,
        0.05,
        0.782 + 0.33 * r(),
        r() * 0.014,
        0.97
      )
      if (strip) {
        const m = stone(b, 0.23, bridge, true, false)
        const sign = x < 0 ? -1 : 1
        const inside = Math.abs(x) < 1
        const factor = smooth(6.63, 3.71, Math.abs(z))
        const hit = inside ? 83.21 + (sign > 0 ? 7.74 : 1.71) : sign > 0 ? 79.89 : 69.31
        const fire = hit + Math.abs(z - 1.08) * 1.43 + 2.83 * r()
        const drop = (inside ? 0.132 : 0.034) * (0.83 + r() * 1.112)
        const rise = (inside ? 0.074 + 0.407 * r() : 0.107 * r()) * (r() > 0.29 ? 1 : -1)
        const spin = (r() - 0.5) * 0.277
        fx.on((f) => {
          const u = smooth(fire - 1, fire + 5, f)
          const slow = smooth(88 + Math.abs(z) * 2, 102 + Math.abs(z) * 1.4, f)
          const impulse = kick(f - fire, 5.68) * Math.sin((f - fire) * 0.983)
          const heave = kick(f - 102 - Math.abs(z) * 0.14, 6.32) * Math.sin((f - 102) * 0.78)
          const move = inside ? -0.057 : 0.232
          m.position.set(
            x + factor * sign * move * (u + 0.151 * impulse),
            factor * (0.19 * impulse + heave * 0.103 + rise * u - drop * slow),
            z + spin * factor * (u + impulse) * 0.53
          )
          m.rotation.x = spin * factor * (u + impulse)
          m.rotation.z = sign * factor * (0.119 + 0.146 * spin) * (u + impulse + 0.71 * heave)
          m.rotation.y = 0.073 * factor * spin * u
        })
      }
    }
    for (const s of [-1, 1]) {
      floor.block(s * 4.266, 0.025, z, 0.514, 0.49, 1.016, 1, 0.037, 0.7, 0, 0.7)
      floor.block(s * 3.584, 0.101, z, 0.123, 0.162, 1.033, 1, 0.027, 0.949, 0, 0.56)
      const damaged = (j === -6 && s === -1) || (j === 1 && s < 0) || (j === 5 && s === 1)
      const high = damaged ? 0.209 : 0.551
      const x = side * s
      floor.block(x, high - 0.155, z, 0.384, 0.631, 1.03, 1, 0.059, 0.816, 0, 0.68)
      if (!damaged) floor.block(x, high, z, 0.427, 0.198, 1.033, 1, 0.046, 1.028, 0, 0.67)
      if ((j + 1) % 5 === 0) {
        floor.block(x, 0.897, z, 0.553, 1.21, 0.581, 1, 0.064, 0.883)
        floor.block(x, 0.976, z, 0.706, 0.151, 0.78, 1, 0.031, 1.23)
        floor.block(x, 1.016, z, 0.68, 0.074, 0.73, 1, 0.024, 1.2)
        floor.block(x, 0.214, z, 0.717, 0.281, 0.789, 1, 0.032)
        floor.block(x, 0.751, z, 0.596, 0.416, 0.358, 1, 0.047, 0.641)
      }
    }
  }
  floor.block(0, -0.85, 0, 8.83, 0.478, 55, 2, 0.072, 0.84, 0, 0.29)
  for (const s of [-1, 1]) {
    for (let j = -22; j < 7; j++)
      for (let k = 0; k < 4; k++) {
        const x = s * 4.348
        archway.block(x, -k * 0.399 - 0.171, j * 1.43, 0.41, 0.418, 1.414, 1, 0.048, 0.871, 0, 0.421)
      }
    for (let j = -3; j <= 2; j++) {
      const z = j * 7.47 + 1.823
      const x = 4.188 * s
      arch(archway, z, -4.884, x, 2.75, 3.437, 1.084, 21, 1)
      archway.block(x, -4.76, z + 3.77, 1.424, 7.68, 1.97, 1, 0.076)
      for (let h = 0; h < 6; h++)
        archway.block(x, -0.58 - h * 0.656, z + 3.77, 1.43, 0.68, 1.132 + h * 0.127, 1, 0.041)
      archway.block(x, -0.216, z + 3.77, 1.452, 0.412, 1.36, 1, 0.053)
    }
  }
  const gate = -13.181
  for (const s of [-1, 1]) {
    const x = s * 3.674
    for (let j = 0; j < 7; j++) {
      const y = (j + 1) * 0.51
      archway.block(x, y, gate, 1.569, 0.506, 2.153, 1, 0.027, 0.88 + r() * 0.23, 0, 0.33)
      for (const k of [-1, 1]) {
        archway.block(x + k * 0.61, y, gate + 1.117, 0.33, 0.5, 0.47, 1, 0.028, 1.16, 0, 0.378)
        archway.block(x + k * 0.327, y, gate + 1.119, 0.286, 0.501, 0.26, 1, 0.032, 0.784, 0, 0.19)
      }
      if (j < 7)
        archway.block(
          x + s * (0.91 + (6 - j) * 0.137),
          y,
          gate,
          0.94 + (6 - j) * 0.253,
          0.498,
          1.411,
          1,
          0.029,
          0.718,
          0,
          0.23
        )
    }
    for (const h of [0.223, 0.397, 1.025, 2.756, 2.931, 3.568]) {
      archway.block(x, h, gate, 1.879, 0.166, 2.821, 1, 0.036, 1.24, 0, 0.33)
    }
    for (let j = 0; j < 13; j++) {
      const z = gate - 1 + r() * 4.21,
        x1 = x * 0.79 + r() * 0.97
      const sz = 0.139 + 0.404 * r()
      detail.rock(x1, -0.086, z, sz, 0.833 * sz, sz * 1.16, 1, 0.733)
    }
  }
  for (let i = 0; i < 3; i++)
    arch(archway, 0, 3.53, gate, 2.852 + i * 0.381, 3.232 + i * 0.381, 2.819 - i * 0.38, 24)
  for (let i = 0; i < 475; i++) {
    const dir = r() > 0.5 ? 1 : -1
    const z = r() * 26 - 16
    const x = (4.14 - r() ** 3 * 0.971) * dir
    const s = 0.027 + 0.154 * r() ** 4
    detail.rock(x, -0.018, z, s, 0.021 + s * r(), s * 0.888, 1, 0.412 + r(), 6, 2)
  }
  for (let i = 0; i < 34; i++) {
    const sign = r() > 0.5 ? -1 : 1
    const x = (14 + r() * 22) * sign,
      z = 12 - r() * 57
    distant.rock(x, -27, z, 4.8 + 4.72 * r(), 9 + 11 * r(), 5.26 + 4.611 * r(), 1, 0.75, 12, 6)
  }
  for (let i = 0; i < 13; i++) {
    const x = (r() - 0.5) * 10,
      z = gate + 3 * r() - 1.5
    distant.rock(x, -25, z, 1.1 + r() * 3, 24.52 - r() * 0.692, 1.663 + r(), 1, 0.641, 12, 5)
  }
  const span = blocks(679)
  for (let j = 13; j < 36; j++) {
    const z = j * 1.043
    span.block(0, -0.031, z, 8.76, 0.869, 1.05, 1, 0.038, 0.737, 0, 0)
    for (const sign of [-1, 1]) {
      span.block(sign * 4.43, 0.513, z, 0.46, 1.677, 1.045, 1, 0.047, 0.932, 0, 0)
      span.block(sign * 4.43, 0.571, z, 0.519, 0.179, 1.041, 1, 0.031, 1.11, 0, 0)
      if ((j + 1) % 5 === 0)
        span.block(sign * 4.43, 1.02, z, 0.745, 0.832, 0.752, 1, 0.051, 0.872, 0, 0)
    }
  }
  stone(span, 0, bridge, false, false)
  stone(floor, 0.173, bridge, true, false)
  stone(archway, 0, bridge, true, true)
  stone(detail, 0, bridge, true, false)
  stone(distant, 0, bridge, false, false)
  const sky = fx.draw(
    new T.SphereGeometry(71, 32, 18),
    'mesh.vert',
    'cloud.frag',
    { fogBank: 0, drift: 0.119 },
    'solid',
    { parent: level, cast: false, reflect: false }
  )
  sky.position.y = 1.6
  for (let i = 0; i < 35; i++) {
    const x = (r() > 0.5 ? 1 : -1) * (7.8 + 8 * r()),
      y = -2.5 - 6.91 * r(),
      z = 4 - r() * 32
    const w = 9.4 + r() * 8
    const fog = fx.draw(
      new T.PlaneGeometry(w, w * 0.95),
      'mesh.vert',
      'cloud.frag',
      { fogBank: 0.537, drift: r() * 9 },
      'blend',
      { parent: bridge, order: 1, reflect: false }
    )
    fog.position.set(x, y, z)
    fog.rotation.set(-0.32, 0.51, 0, 'YXZ')
  }
}
