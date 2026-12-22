import * as T from 'three'
import { V, seed, tau, polar } from '../fx/math.mjs'
import { attribute } from '../fx/core.mjs'
export function blocks(randomSeed = 902) {
  const r = seed(randomSeed),
    positions = [],
    normals = [],
    values = [],
    uv = []
  const n = V(),
    s = V()
  function tri(a, b, c, d0, d1, d2, type, light, id, top = false) {
    n.crossVectors(s.subVectors(b, a), V().subVectors(c, a)).normalize()
    if (top && n.y < 0) n.negate()
    for (const p of [a, b, c]) {
      positions.push(p.x, p.y, p.z)
      normals.push(n.x, n.y, n.z)
      uv.push(p.x, p.z)
    }
    values.push(light, d0, type, id, light, d1, type, id, light, d2, type, id)
  }
  function patch(a, b, c, d, d0, d1, d2, d3, type, k, id) {
    tri(a, d, c, d0, d3, d2, type, k, id)
    tri(a, c, b, d0, d2, d1, type, k, id)
  }
  function block(x, y, z, w, h, d, type = 0, bevel = 0.044, k = 1, yaw = 0, detail = 1) {
    const tr = V(x, y, z),
      id = r(),
      u = V(Math.cos(yaw), 0, -Math.sin(yaw)),
      v = V(-u.z, 0, u.x)
    const b = Math.min(w * 0.145, d * 0.145, h * 0.31, bevel)
    const top = [],
      rim = [],
      wall = [],
      base = []
    const lum = k * (0.778 + 0.4 * r())
    const hw = w * 0.5,
      hd = d * 0.5
    const shear = (r() - 0.5) * 0.02,
      pitch = (r() - 0.5) * 0.025
    const local = (px, py, pz) =>
      tr
        .clone()
        .addScaledVector(u, px)
        .addScaledVector(v, pz)
        .addScaledVector(V(0, 1, 0), py + shear * px + pitch * pz)
    for (let j = 0; j < 4; j++) {
      const along = j % 2 === 0 ? hw : hd,
        cross = j % 2 === 0 ? hd : hw,
        sg = j < 2 ? 1 : -1
      const steps = detail <= 0 ? 1 : Math.min(9, 1 + Math.round(along * 4.1 * detail))
      const a = -along + b * (0.5 + r() * 0.91),
        last = along - b * (0.47 + r() * 0.92)
      for (let q = 0; q <= steps; q++) {
        const t = q === 0 ? 0 : q === steps ? 1 : (q + 0.64 * (r() - 0.5)) / steps
        const L = a + (last - a) * t
        const size = b * (0.53 + r() * 0.68 + (r() < 0.081 ? 1.11 : 0))
        const make = (inset, high) => {
          const m = L * (1 - inset / (along + 0.001)),
            f = cross - inset
          return j % 2 ? local(f * sg, high, m * sg) : local(m * sg, high, -f * sg)
        }
        const chip = r() ** 5
        const drop = -b * (0.43 * chip + 0.043 * r())
        top.push(make(size * 1.21, drop * 0.32))
        rim.push(make(size * 0.293, drop - size * 0.283))
        wall.push(make(0.003 * r(), drop - size * 0.97))
        base.push(make(0, -h))
      }
    }
    const center = tr.clone()
    for (let i = 0; i < top.length; i++) {
      const j = (i + 1) % top.length
      tri(center, top[j], top[i], 1, 0.875, 0.875, type, lum, id, true)
      patch(top[i], top[j], rim[j], rim[i], 0.875, 0.875, 0.814, 0.814, type, lum, id)
      patch(rim[i], rim[j], wall[j], wall[i], 0.814, 0.814, 0.566, 0.566, type, lum, id)
      patch(wall[i], wall[j], base[j], base[i], 0.566, 0.566, 0.186, 0.186, type, lum, id)
    }
  }
  function rock(x, y, z, w, h, d, type = 1, lum = 1, sides = 7, tier = 3) {
    const a = r() * tau,
      id = r()
    let ring = []
    for (let i = 0; i < tier; i++) {
      const row = [],
        f = i / (tier - 1)
      for (let j = 0; j < sides; j++) {
        const k = a + (tau * (j + r() * 0.32)) / sides
        const l = (0.74 + 0.32 * r()) * (1 - f ** 2 * (0.33 + r() * 0.42))
        row.push(
          V(
            x + Math.sin(k) * w * l,
            y + h * f + Math.min(h, w, d) * (-0.117 + r() * 0.217),
            z + Math.cos(k) * d * l
          )
        )
      }
      if (i)
        for (let j = 0; j < sides; j++) {
          const k = (j + 1) % sides
          patch(
            row[j],
            row[k],
            ring[k],
            ring[j],
            0.55 + 0.43 * f,
            0.55 + 0.43 * f,
            0.3 + 0.33 * f,
            0.3 + 0.33 * f,
            type,
            lum,
            id
          )
          if (i === tier - 1)
            tri(
              V(x, y + h + Math.min(h, w, d) * 0.042, z),
              row[j],
              row[k],
              1,
              0.87,
              0.87,
              type,
              lum,
              id,
              true
            )
        }
      ring = row
    }
  }
  function turning(x, y, z, profile, type = 1, sides = 12, lum = 1) {
    const id = r()
    for (let j = 1; j < profile.length; j++) {
      const [r0, h0] = profile[j - 1],
        [r1, h1] = profile[j]
      for (let i = 0; i < sides; i++) {
        const pt = (idx, rad, h) => polar(rad, (idx * tau) / sides, h + y).add(V(x, 0, z))
        const k = 0.35 + 0.63 * Math.min(1, h1 * 4)
        patch(
          pt(i, r1, h1),
          pt(i + 1, r1, h1),
          pt(i + 1, r0, h0),
          pt(i, r0, h0),
          k,
          k,
          k * 0.85,
          k * 0.85,
          type,
          lum,
          id
        )
      }
    }
  }
  function geometry() {
    const g = new T.BufferGeometry()
    attribute(g, 'position', positions)
    attribute(g, 'normal', normals)
    attribute(g, 'uv', uv, 2)
    attribute(g, 'data', values, 4)
    return g
  }
  return { r, tri, patch, block, rock, turning, geometry }
}
