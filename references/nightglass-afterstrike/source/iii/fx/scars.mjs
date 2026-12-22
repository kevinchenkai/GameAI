import { V, mix, seed } from './math.mjs'
import { grid, batch } from './geometry.mjs'
export function cuts(fx, tint, n = 100) {
  const pieces = [],
    r = seed(n)
  function cut(a, b, start, duration, width, jag = 0.15, weight = 1, detail = 1) {
    const len = b.distanceTo(a)
    const steps = Math.max(4, Math.floor((len / 0.087) * detail))
    const across = V(a.z - b.z, 0, b.x - a.x).normalize()
    const nodes = [a.clone()]
    const phase = r() * 23.41
    for (let i = 1; i < steps; i++) {
      const u = i / steps
      const d =
        0.42 * Math.sin(u * 17 + phase) +
        0.2 * Math.cos(42 * u + phase) +
        0.206 * Math.sin(29 * u) +
        0.454 * (r() - 0.5)
      const p = mix(a, b, u).addScaledVector(across, d * jag * Math.min(1, Math.sin(Math.PI * u) * 3))
      nodes.push(p)
    }
    nodes.push(b.clone())
    pieces.push(
      grid(1, steps, (u, v, x, y, attr) => {
        attr.push(start, duration, weight, phase)
        return nodes[y].clone().addScaledVector(across, (2 * u - 1) * width)
      })
    )
  }
  function create() {
    return fx.draw(
      batch(pieces),
      'mesh.vert',
      'scar.frag',
      { tint: V(...tint), intensity: 1 },
      'blend',
      { order: 3, reflect: false, defines: { USE_ATTR: 1 } }
    )
  }
  return { cut, create }
}
