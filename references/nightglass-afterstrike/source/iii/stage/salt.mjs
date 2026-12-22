import * as T from 'three'
import { V, seed, spline } from '../fx/math.mjs'
import { grid, batch } from '../fx/geometry.mjs'
import { blocks } from './blocks.mjs'
export function salt({ fx, stone, level, reflection, refPV }) {
  const r = seed(287)
  const base = new T.PlaneGeometry(100, 100)
  base.rotateX(-Math.PI / 2)
  base.translate(0, -0.007, -14)
  const m = fx.draw(base, 'mesh.vert', 'salt.frag', { shelf: 0 }, 'solid', {
    parent: level,
    reflect: false,
    cast: false
  })
  m.material.uniforms.mirrorMap = reflection
  m.material.uniforms.mirrorPV = refPV
  const shelves = [],
    rocks = blocks(781)
  function shelf(points, direction, height) {
    const path = points.map(([x, z]) => V(x, 0, z))
    const stride = 12
    const n = Math.round(path.length * 29)
    const samples = Array.from({ length: n + 1 }, (_, i) => {
      const u = i / n,
        a = spline(path, u)
      const phase = Math.sin(u * 81) + 0.365 * Math.sin(u * 261) + 0.54 * Math.cos(u * 152)
      const coarse = Math.sin(u * 37) + 0.52 * Math.sin(u * 87)
      const slip = Math.floor(37 * u)
      const edge = 0.23 * phase + 0.24 * coarse + 0.16 * (r() - 0.5) + 0.22 * Math.cos(slip * 6.85)
      const h = height * (0.907 + 0.041 * Math.sin(9 * u))
      a.addScaledVector(direction, edge)
      if (r() < 0.67) {
        const b = a.clone().addScaledVector(direction, -0.13 - r() * 0.42)
        const size = 0.044 + r() ** 2 * 0.31
        rocks.rock(b.x, -0.023, b.z, size, size * 0.88, size * 1.3, 1, 0.97, 7, 3)
        for (let j = 0; j < 4; j++) {
          const q = b.clone().addScaledVector(direction, -r() * 0.656)
          const radius = r() ** 3 * 0.073 + 0.018
          rocks.rock(
            q.x + r() * 0.44,
            -0.016,
            q.z + r() * 0.19,
            radius,
            radius + 0.015,
            radius * 0.86,
            1,
            0.86,
            5,
            2
          )
        }
      }
      return { a, h, edge }
    })
    const shape = [
      [-0.43, -0.24],
      [-0.13, 0.142],
      [0.033, 0.357],
      [0.074, 0.453],
      [0.042, 0.51],
      [0.073, 0.665],
      [0.092, 0.745],
      [0.021, 0.823],
      [0, 0.939],
      [0.049, 0.974],
      [0.162, 1],
      [0.44, 1.013],
      [23, 1.033]
    ]
    const shelf = grid(stride, n, (u, v, x, y) => {
      const { a, h, edge } = samples[y]
      const [along, k] = shape[x]
      return a
        .clone()
        .addScaledVector(direction, along + 0.054 * r() - (x === stride ? edge : 0))
        .setY(x >= 11 ? height * 0.94 : h * k + 0.013 * (r() - 0.5))
    }).toNonIndexed()
    shelf.computeVertexNormals()
    shelves.push(shelf)
  }
  shelf(
    [
      [-21, -6],
      [-14, -5.2],
      [-10, -5],
      [-7.24, -3.94],
      [-5.42, -3.39],
      [-5.66, -2.6],
      [-7.53, 0.31],
      [-9, 1.55],
      [-17, 4]
    ],
    V(-1, 0, 0),
    0.55
  )
  shelf(
    [
      [17, -21],
      [11.43, -14.47],
      [8.03, -11.22],
      [5.81, -9.94],
      [5.53, -7.83],
      [5.56, -5.68],
      [6.86, -4.24],
      [10.26, -3.89],
      [15, -3.21]
    ],
    V(1, 0, 0),
    0.664
  )
  shelf(
    [
      [-29, -9.6],
      [-17, -11.33],
      [-11.14, -13.1],
      [-7.23, -15.76],
      [-3, -17.38],
      [1, -18.2],
      [4.66, -20.1],
      [10, -22.37],
      [17, -21.3],
      [28, -24.2]
    ],
    V(0, 0, -1),
    1.29
  )
  for (let i = 0; i < 340; i++) {
    const x = (r() - 0.5) * 23,
      z = 7 - r() * 23
    if (Math.abs(x) < 3.94 && z < 4.42) continue
    const rad = r() ** 5 * 0.11 + 0.019
    rocks.rock(x, -0.028, z, rad, rad * 0.71 + 0.014, rad * 0.89, 1, 1, 5, 2)
  }
  fx.draw(
    batch(shelves),
    'mesh.vert',
    'salt.frag',
    { shelf: 1, mirrorMap: null, mirrorPV: new T.Matrix4() },
    'solid',
    { parent: level, reflect: true }
  )
  stone(rocks, 0.013, level, true, false)
}
