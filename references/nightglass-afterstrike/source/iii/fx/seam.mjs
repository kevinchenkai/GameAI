import { V } from './math.mjs'
import { grid } from './geometry.mjs'
export const vaultAngle = -0.769
export const vaultCenter = V(0.183, 0, 0.113)
export const bridgeAngle = -0.502
export function toWorld(x, y, z, angle = vaultAngle, center = vaultCenter) {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return V(x * c + z * s, y, -x * s + z * c).add(center)
}
export function seam(fx, count = 168) {
  const g = grid(6, count, () => V(), true)
  const m = fx.draw(g, 'mesh.vert', 'seam.frag', { power: 1 }, 'solid', {
    cast: false,
    reflect: false,
    order: 1
  })
  const p = g.getAttribute('position')
  const u = [-1.41, -1, -0.986, 0, 0.986, 1, 1.41],
    h = [-0.83, 0.015, -0.116, -0.297, -0.116, 0.015, -0.83]
  function move(fn) {
    for (let j = 0; j <= count; j++) {
      const { center, normal, width, y = 0, depth = 1 } = fn(j / count, j)
      for (let i = 0; i <= 6; i++) {
        const x = width * u[i]
        const solid = fx.u.uIntegrated.value > 0.5
        const channel = center.y + h[i] * depth + y
        const surface = 0.008 + Math.min(0.091, Math.max(0, center.y + y)) * (1 + h[i])
        const height = solid || width < 0.001 ? channel : surface
        p.setXYZ(j * 7 + i, center.x + normal.x * x, height, center.z + normal.z * x)
      }
    }
    p.needsUpdate = true
  }
  return { m, move }
}
