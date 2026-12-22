import * as T from 'three'
import { V, tau, up, right, polar } from './math.mjs'
import { attribute } from './core.mjs'
export function bake(g, p, rotation, scale) {
  if (scale) g.scale(...scale)
  if (rotation?.isQuaternion) g.applyQuaternion(rotation)
  else if (rotation) g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...rotation)))
  if (p) g.translate(p.x, p.y, p.z)
  return g
}
export function batch(geos) {
  if (!geos.length) throw Error('Empty batch')
  const g = new T.BufferGeometry()
  const count = geos.reduce((n, o) => n + o.attributes.position.count, 0)
  const size = geos.reduce((n, o) => n + (o.index?.count ?? o.attributes.position.count), 0)
  const indices = count > 65535 ? new Uint32Array(size) : new Uint16Array(size)
  const pairs = Object.entries(geos[0].attributes)
  for (const [key, src] of pairs) {
    const array = new src.array.constructor(count * src.itemSize)
    g.setAttribute(key, new T.BufferAttribute(array, src.itemSize, src.normalized))
  }
  let v = 0,
    p = 0
  for (const part of geos) {
    for (const [key, src] of pairs)
      g.attributes[key].array.set(part.attributes[key].array, v * src.itemSize)
    if (part.index) {
      for (const index of part.index.array) indices[p++] = v + index
    } else {
      for (let i = 0; i < part.attributes.position.count; i++) indices[p++] = v + i
    }
    v += part.attributes.position.count
    part.dispose()
  }
  g.setIndex(new T.BufferAttribute(indices, 1))
  return g
}
export function axis(a, b) {
  return new T.Quaternion().setFromUnitVectors(a, b.clone().normalize())
}
export function rod(a, b, r, tip = r, count = 12) {
  return bake(
    new T.CylinderGeometry(tip, r, b.distanceTo(a), count),
    a.clone().lerp(b, 0.5),
    axis(up, b.clone().sub(a))
  )
}
export function revolve(profile, steps = 72, start = 0, length = tau) {
  return new T.LatheGeometry(
    profile.map(([r, h]) => new T.Vector2(r, h)),
    steps,
    start,
    length
  )
}
export function torus(r, t, y = 0, start = 0, length = tau, steps = 64, sides = 8) {
  const g = new T.TorusGeometry(r, t, sides, steps, length)
  g.rotateX(Math.PI * 0.5)
  g.rotateY(Math.PI * 0.5 + start - length)
  g.translate(0, y, 0)
  return g
}
export function wire(points, r, steps = points.length * 2, sides = 6, loop = false) {
  return new T.TubeGeometry(new T.CatmullRomCurve3(points, loop), steps, r, sides, loop)
}
export function oval(rx, ry, t = 0.024, n = 28, sides = 8) {
  const p = Array.from({ length: n }, (_, i) =>
    V(rx * Math.cos((i * tau) / n), ry * Math.sin((i * tau) / n), 0)
  )
  return wire(p, t, n, sides, true)
}
export function grid(cols, rows, fn, noNormal = false) {
  const p = [],
    uv = [],
    ix = [],
    data = []
  for (let y = 0; y <= rows; y++) {
    for (let x = 0; x <= cols; x++) {
      const u = x / cols,
        v = y / rows
      const a = fn(u, v, x, y, data)
      p.push(a.x, a.y, a.z)
      uv.push(u, v)
      const k = y * (cols + 1) + x
      if (x && y) ix.push(k - cols - 2, k - cols - 1, k - 1, k - cols - 1, k, k - 1)
    }
  }
  const g = new T.BufferGeometry()
  attribute(g, 'position', p)
  attribute(g, 'uv', uv, 2)
  if (data.length) attribute(g, 'data', data, 4)
  g.setIndex(ix)
  if (!noNormal) g.computeVertexNormals()
  return g
}
export function ribbon(fx, points, rows = 1) {
  const g = grid(rows, points, () => V(), true)
  const p = g.getAttribute('position')
  p.setUsage(T.DynamicDrawUsage)
  const dst = V()
  function set(fn) {
    for (let k = 0; k <= points; k++)
      for (let j = 0; j <= rows; j++) {
        const v = fn(k / points, j / rows, dst, k, j)
        p.setXYZ(k * (rows + 1) + j, v.x, v.y, v.z)
      }
    p.needsUpdate = true
  }
  fx.bin.add(g)
  return { g, set }
}
export function strand(fx, count, sides = 8) {
  const { g, set } = ribbon(fx, count, sides)
  const path = Array.from({ length: count + 1 }, () => V()),
    radii = new Float32Array(count + 1)
  const normal = V(),
    side = V(),
    t = V()
  function bend(fn, width) {
    for (let i = 0; i <= count; i++) {
      const a = fn(i / count, path[i], i)
      if (a && a !== path[i]) path[i].copy(a)
      radii[i] = typeof width === 'function' ? width(i / count, i) : width
    }
    set((s, u, out, i, j) => {
      if (j === 0) {
        t.subVectors(path[Math.min(count, i + 1)], path[Math.max(0, i - 1)]).normalize()
        if (i === 0) normal.copy(Math.abs(t.y) > 0.95 ? right : up)
        side.crossVectors(t, normal).normalize()
        normal.crossVectors(side, t).normalize()
      }
      return out
        .copy(path[i])
        .addScaledVector(normal, radii[i] * Math.cos(u * tau))
        .addScaledVector(side, radii[i] * Math.sin(u * tau))
    })
    g.computeVertexNormals()
  }
  return { g, bend, path }
}
export const finish = {
  bronze: [[0.52, 0.261, 0.105], 0.302, 0.89],
  gold: [[0.942, 0.587, 0.236], 0.216, 0.91],
  iron: [[0.112, 0.078, 0.058], 0.34, 0.79],
  silver: [[0.773, 0.812, 0.89], 0.162, 0.94],
  dark: [[0.025, 0.019, 0.031], 0.207, 0.8],
  copper: [[0.64, 0.232, 0.091], 0.299, 0.85],
  pearl: [[0.38, 0.41, 0.45], 0.17, 0.76]
}
export function metal(fx, parent, g, type = 'bronze', opt = {}) {
  const [c, rough, metalness] = Array.isArray(type) ? type : finish[type]
  const m = fx.draw(
    g,
    'mesh.vert',
    'metal.frag',
    {
      albedo: V(...c),
      rough,
      metalness,
      heat: 0,
      hot: V(...(opt.hot ?? [1, 0.267, 0.031])),
      wear: opt.wear ?? 1,
      edgeGlow: opt.glow ?? 0,
      cut: opt.cut ?? 0,
      filigree: opt.filigree ?? 0
    },
    'solid',
    { parent, defines: opt.defines, cast: opt.cast }
  )
  return m
}
export function arcBand(a, b, inner, outer, y0, y1, steps = 36) {
  const bevel = Math.min(0.025, (outer - inner) * 0.31, (y1 - y0) * 0.32)
  const path = [
    [inner + bevel, y0],
    [outer - bevel, y0],
    [outer, y0 + bevel],
    [outer, y1 - bevel],
    [outer - bevel, y1],
    [inner + bevel, y1],
    [inner, y1 - bevel],
    [inner, y0 + bevel],
    [inner + bevel, y0]
  ]
  const g = revolve(path, steps, a, b - a)
  const ends = [a, b].map((angle) =>
    bake(
      new T.BoxGeometry(outer - inner - 0.011, y1 - y0 - 0.011, 0.008),
      polar((inner + outer) * 0.5, angle, (y0 + y1) * 0.5),
      [0, angle, 0]
    )
  )
  return batch([g, ...ends])
}
