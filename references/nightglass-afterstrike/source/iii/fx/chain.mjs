import * as T from 'three'
import { V, up, front, tau, sat, bell } from './math.mjs'
import { oval, metal } from './geometry.mjs'
import { attribute } from './core.mjs'
import { flare, cream } from './particles.mjs'
function solve(start, end, n, sign, span) {
  const h = 1 / 120,
    substeps = 5
  const path = [],
    prev = [],
    out = []
  const side = V(end(0).z - start.z, 0, start.x - end(0).x)
    .normalize()
    .multiplyScalar(sign)
  for (let j = 0; j <= n; j++) {
    const u = j / n
    const p = start
      .clone()
      .lerp(end(0), u)
      .addScaledVector(side, 0.69 * Math.sin(tau * u) * Math.sin(Math.PI * u))
    p.y += 0.35 * Math.sin(Math.PI * u * 2.3) * Math.sin(Math.PI * u)
    path.push(p)
    prev.push(p.clone())
  }
  const snap = Math.floor(n * 0.47),
    d = V(),
    jerk = V()
  const length = span / n
  for (let k = 0; k <= 120 * substeps; k++) {
    const f = k / substeps
    const dest = end(f)
    const broken = f >= 84.2
    const rest = length * (1 + 0.061 * (1 - sat(f / 26)) - 0.018 * sat((f - 14) / 22))
    for (let j = 1; j < n; j++) {
      const p = path[j],
        last = prev[j],
        u = j / n
      d.subVectors(p, last).multiplyScalar(0.985)
      last.copy(p)
      if (k === 421) {
        const direction = j <= snap ? -1 : 1
        jerk
          .subVectors(dest, start)
          .setY(0)
          .normalize()
          .multiplyScalar(2.4 * direction)
        jerk.addScaledVector(side, sign * (j <= snap ? -3.7 : 3.1)).y = 5.53
        d.addScaledVector(jerk, h * bell(j - snap, 5.5))
      }
      if (f < 24) {
        d.addScaledVector(side, h * h * 19 * (1 - f / 24) * Math.sin(7.7 * u - f * 0.113))
      }
      p.add(d)
      p.y -= h * h * 12.9
    }
    path[n].copy(dest)
    for (let pass = 0; pass < 22; pass++) {
      for (let l = 0; l < n; l++) {
        const j = pass % 2 ? l : n - 1 - l
        if (broken && j === snap) continue
        const a = path[j],
          b = path[j + 1]
        d.subVectors(b, a)
        const t = (1 - rest / Math.max(0.0001, d.length())) * (j === 0 || j === n - 1 ? 1 : 0.5) * 0.954
        if (j !== 0) a.addScaledVector(d, t)
        if (j !== n - 1) b.addScaledVector(d, -t)
      }
      for (let j = 1; j < n; j++) {
        if (path[j].y < 0.065) {
          const p = path[j],
            last = prev[j]
          if (pass === 0) {
            last.x = 0.34 * last.x + 0.66 * p.x
            last.z = 0.34 * last.z + 0.66 * p.z
            last.y = 0.065 - (last.y - 0.065) * 0.177
          }
          p.y = 0.065
        }
      }
    }
    const data = new Float32Array((n + 1) * 3)
    path.forEach((p, j) => p.toArray(data, j * 3))
    out.push(data)
  }
  return { out, snap }
}
export function chains(fx, specs) {
  let total = 0
  const waves = specs.map(({ base, end, sign, birth, span }) => {
    const len = end(76).distanceTo(base) * 1.006
    const n = Math.round(len / 0.207)
    total += n
    return {
      ...solve(base, end, n, sign, len),
      n,
      birth,
      span,
      hot: flare(fx, cream, 0.52, -0.28, false)
    }
  })
  const geo = oval(0.082, 0.139, 0.028, 24, 8)
  const heat = attribute(geo, 'data', new Float32Array(total * 4), 4, true).getAttribute('data')
  const mat = metal(fx, fx.root, geo, [[0.336, 0.189, 0.087], 0.284, 0.843], {
    defines: { LINK: 1, USE_ATTR: 1 }
  })
  mat.removeFromParent()
  const chain = fx.attach(new T.InstancedMesh(geo, mat.material, total))
  chain.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const link = new T.Object3D()
  const dir = V(),
    right = V(),
    z = V(),
    basis = new T.Matrix4(),
    a = V(),
    b = V(),
    tmp = V()
  function orient(p, q, i, spin, s) {
    dir.subVectors(q, p).normalize()
    if (dir.lengthSq() < 0.1) dir.copy(up)
    right.crossVectors(dir, Math.abs(dir.z) > 0.994 ? up : front).normalize()
    z.crossVectors(right, dir)
    basis.makeBasis(right, dir, z)
    link.quaternion.setFromRotationMatrix(basis)
    link.rotateY(spin)
    link.position.copy(p).lerp(q, 0.5)
    link.scale.set(1, s, 1)
    link.updateMatrix()
    chain.setMatrixAt(i, link.matrix)
  }
  fx.on((f) => {
    let k = 0
    const sample = Math.min(599.999, f * 5),
      index = Math.floor(sample)
    for (const { n, out, snap, birth, span, hot } of waves) {
      const u = (f - birth) / span
      const get = (p, j) =>
        p.fromArray(out[index], j * 3).lerp(tmp.fromArray(out[index + 1], j * 3), sample - index)
      get(a, 0)
      let high = 0
      for (let j = 0; j < n; j++) {
        get(b, j + 1)
        const e = bell((j + 0.5) / n - u, 0.094)
        const d = bell(f - 84.5, 2.21) * 0.8 * bell(j - snap, 4)
        heat.setX(k, e + d)
        if (e > high) {
          high = e
          hot(a, e * 1.25, 0.63)
        }
        const idx = j === snap && f > 84.15 ? j - 1 : j
        if (idx !== j) get(b, j - 1)
        orient(
          a,
          b,
          k,
          j * Math.PI * 0.5 +
            0.271 +
            0.236 * Math.sin(0.83 * j + f * 0.078) +
            Math.max(0, f - 84) * 0.127 * Math.exp(-0.097 * Math.max(0, f - 84)) * Math.sin(j),
          Math.min(1.41, Math.max(0.74, a.distanceTo(b) / 0.203))
        )
        if (idx !== j) get(b, j + 1)
        a.copy(b)
        k++
      }
      if (high < 0.01) hot(a, 0, 0)
    }
    chain.instanceMatrix.needsUpdate = true
    heat.needsUpdate = true
  })
}
