import * as T from 'three'
import { random, attribute, tau } from '../fx/core.mjs'
import glsl from './shaders.mjs'
export function courtyard(root, uniforms) {
  const pos = [],
    colors = [],
    groups = [],
    r = random(61043)
  const slate = [0.102, 0.119, 0.148],
    brass = [0.35, 0.18, 0.058],
    iron = [0.064, 0.087, 0.108]
  let group = 0
  function add(g, x, y, z, color = slate, angle = 0, lean = 0) {
    g.rotateX(lean).rotateY(angle).translate(x, y, z)
    const p = g.index ? g.toNonIndexed() : g,
      a = p.attributes.position
    for (let i = 0; i < a.count; i++) {
      pos.push(a.getX(i), a.getY(i), a.getZ(i))
      colors.push(...color)
      groups.push(group)
    }
    g.dispose()
    p.dispose()
  }
  const box = (w, h, d, x, y, z, col = slate, angle = 0) =>
    add(new T.BoxGeometry(w, h, d), x, y, z, col, angle)
  const post = (x, z, h, w = 0.6) => {
    box(w, 0.15, w, x, 0.08, z)
    box(w * 0.81, 0.1, w * 0.81, x, 0.18, z, brass)
    box(w * 0.68, h, w * 0.68, x, 0.18 + h / 2, z)
    box(w * 0.77, 0.117, w * 0.77, x, 0.16 + h, z, brass)
    box(w, 0.135, w, x, 0.28 + h, z)
  }
  for (const side of [-1, 1]) {
    group = -1
    for (let k = 0; k < 6; k++)
      box(0.55, 0.23 + k * 0.18, 8.5, (7.7 + 0.51 * k) * side, 0.112 + k * 0.09, 0, slate)
    for (let j = 0; j < 22; j++) box(0.97, 0.214, 0.59, j - 10.5, 0.022, 5.13 * side, slate)
    for (let i = 0; i < 2; i++) {
      group = i === 0 ? -1 : 6
      for (const s of [-1, 1]) {
        const z = side * 5.36
        for (let j = 0; j < 3; j++) post(s * (3.03 + 2.47 * j), z, 0.85 + 0.37 * j, 0.6 + j * 0.12)
        for (let j = 0; j < 2; j++) {
          const x = s * (4.27 + 2.47 * j)
          box(2.51, 0.168, 0.32, x, 0.868, z)
          box(2.51, 0.05, 0.35, x, 0.782, z, brass)
          for (let n = 0; n < 5; n++) {
            add(new T.CylinderGeometry(0.063, 0.093, 0.72, 7), x + (n - 2) * 0.394, 0.423, z)
            add(new T.CylinderGeometry(0.082, 0.115, 0.116, 7), x + (n - 2) * 0.394, 0.66, z)
          }
        }
        const x = 5.48 * s
        if (i === 0) {
          box(0.38, 0.56, 0.38, x, 1.74, side * 5.11, iron)
          box(0.27, 0.38, 0.41, x, 1.74, side * 5.11, [3.22, 1.37, 0.33])
          box(0.41, 0.38, 0.27, x, 1.74, side * 5.11, [3.22, 1.37, 0.33])
          add(new T.CylinderGeometry(0.115, 0.41, 0.227, 4), x, 2.1, side * 5.11, brass, Math.PI / 4)
        } else post(x, side * 6.67, 2.46, 1.21)
      }
    }
    group = 2
    for (let j = -4; j <= 4; j++) {
      const x = j * 2.72
      box(2.72, 0.21, 0.41, x, 0.075, side * 5.68, iron)
      if (Math.abs(j) === 2) continue
      box(2.73, 0.064, 0.084, x, 1.18, side * 5.68, brass)
      for (let k = 0; k < 13; k++) box(0.032, 0.98, 0.043, x + 0.209 * (k - 6), 0.676, side * 5.68, iron)
      post(x - 1.36, side * 5.68, 1.01, 0.32)
    }
  }
  const stone = new T.DodecahedronGeometry(1)
  for (let i = 0; i < 820; i++) {
    const a = r() * tau,
      k = r(),
      d = 5.38 + 5.45 * r(),
      s = 0.015 + 0.126 * k ** 3
    group = i < 510 ? 0 : 4
    const size = group ? s * 4.34 : s
    add(
      stone.clone().scale(size * 1.4, size * 0.74, size),
      d * Math.cos(a),
      0.34 * size,
      d * Math.sin(a),
      slate,
      a,
      r()
    )
  }
  const leaf = new T.OctahedronGeometry(1).scale(0.96, 0.07, 0.42)
  for (let i = 0; i < 680; i++) {
    group = i % 2 === 0 ? 3 : 5
    const a = r() * tau,
      d = 4.8 + 5.4 * r(),
      s = 0.044 + 0.096 * r()
    add(
      leaf.clone().scale(s, s, s),
      d * Math.cos(a),
      0.044,
      d * Math.sin(a),
      group === 3 ? [0.44, 0.056, 0.027] : [0.23, 0.27, 0.047],
      a * 5,
      r() * 0.5
    )
  }
  for (let i = 0; i < 30; i++) {
    group = i % 2 === 0 ? 3 : 5
    const px = (r() > 0.5 ? -1 : 1) * (6.16 + 4.7 * r()),
      pz = (r() - 0.5) * 13,
      y = 0.06 + r() * 0.95
    for (let j = 0; j < 29; j++) {
      const a = r() * tau,
        d = r() * 0.76,
        s = 0.1 + 0.27 * r()
      add(
        leaf.clone().scale(s, s, s),
        px + Math.cos(a) * d,
        y + 0.45 * r(),
        pz + Math.sin(a) * d,
        group === 3 ? [0.186, 0.025, 0.04] : [0.075, 0.155, 0.034],
        a,
        r() * 1.6
      )
    }
  }
  leaf.dispose()
  stone.dispose()
  const geo = new T.BufferGeometry()
  attribute(geo, 'position', pos)
  attribute(geo, 'tint', colors)
  attribute(geo, 'groupID', groups, 1)
  const m = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms,
      vertexShader: glsl['terrain.vert'],
      fragmentShader: glsl['terrain.frag']
    })
  )
  m.rotation.y = 0.593
  root.add(m)
}
