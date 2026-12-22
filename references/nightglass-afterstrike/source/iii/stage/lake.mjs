import { blocks } from './blocks.mjs'
import { V, seed, tau } from '../fx/math.mjs'
import { grid } from '../fx/geometry.mjs'
export function lake({ fx, stone, level, reflection, refPV }) {
  const r = seed(3514),
    edge = blocks(737)
  fx.lake.material.uniforms.mirrorMap = reflection
  fx.lake.material.uniforms.mirrorPV = refPV
  for (const [x, z, d, h] of [
    [-13.711, -14.64, 2.459, 1.097],
    [-11.016, -15.553, 1.074, 0.53],
    [-9.28, -14.91, 0.534, 0.197],
    [10.99, -8.891, 1.43, 0.739],
    [9.361, -9.68, 0.72, 0.341],
    [11.597, -7.144, 0.873, 0.516],
    [14.91, -10.181, 2.174, 0.816]
  ]) {
    edge.rock(x, -0.234, z, d, h + 0.239, d * 0.83, 1, 0.735, 15, 7)
    for (let j = 0; j < 34; j++) {
      const a = r() * 6.283,
        w = 0.78 + r() * 0.542
      const s = d * (0.076 + 0.39 * r() ** 4)
      edge.rock(
        x + d * Math.cos(a) * w,
        -0.083,
        z + 0.643 * d * w * Math.sin(a),
        s,
        0.084 + h * s * r() * 0.796,
        s * 0.731,
        1,
        0.741 + r() * 0.38,
        8,
        4
      )
    }
  }
  stone(edge, 0, level, true, true)
  for (let band = 0; band < 2; band++) {
    const rim = grid(530, 8, (u, v) => {
      const angle = u * tau
      const slope =
        1.32 +
        0.57 * Math.sin(8 * angle + band * 2.1) +
        0.28 * Math.sin(19 * angle + 1.51 * band) +
        0.225 * Math.cos(32 * angle - band * 3.87)
      const edge =
        0.31 * Math.sin(49 * angle + 1.94 * band) + 0.158 * Math.cos(79 * angle - 1.92 * band)
      const range = 39 + band * 10 + 2.5 * Math.sin(3 * angle + band) + 5.3 * v
      const y = -0.523 + (0.713 + 1.473 * band) * v * (slope + edge + 0.182 * r())
      return V(range * Math.cos(angle), y, range * Math.sin(angle))
    })
    fx.draw(rim, 'mesh.vert', 'island.frag', { bandIndex: band }, 'solid', {
      parent: level,
      cast: false,
      reflect: false
    })
  }
}
