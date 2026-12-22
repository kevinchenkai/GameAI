import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { clamp } from './island.js'
const materials = new Map(),
  shapes = new Map()
export const shiny = (color, gloss = 0x383034, shine = 44) =>
  new T.MeshPhongMaterial({ color, specular: gloss, shininess: shine })
export const plain = (color) => new T.MeshBasicMaterial({ color })
export const V = (...p) => new T.Vector3(...p)
export function material(c) {
  if (c.isMaterial) return c
  if (!materials.has(c)) materials.set(c, shiny(c, 0x100e11, 22))
  return materials.get(c)
}
export function place(p, o, x = 0, y = 0, z = 0) {
  p.add(o)
  o.position.set(x, y, z)
  return o
}
export const group = (p, ...v) => place(p, new T.Group(), ...v)
export function mesh(p, geo, c, ...v) {
  const m = place(p, new T.Mesh(geo, material(c)), ...v)
  m.castShadow = m.receiveShadow = !m.material.transparent
  return m
}
function cached(key, create) {
  if (!shapes.has(key)) shapes.set(key, create())
  return shapes.get(key)
}
export function box(p, c, x, y, z, w, h, d, r = 0, seg = 1) {
  const g = r
    ? cached([w, h, d, r, seg].join(), () => new RoundedBoxGeometry(w, h, d, seg, r))
    : cached('box', () => new T.BoxGeometry())
  const o = mesh(p, g, c, x, y, z)
  if (!r) o.scale.set(w, h, d)
  return o
}
export function ball(p, c, x, y, z, w, h = w, d = w, seg = 12) {
  const o = mesh(
    p,
    cached('s' + seg, () => new T.SphereGeometry(1, seg, Math.ceil(seg * 0.68))),
    c,
    x,
    y,
    z,
  )
  o.scale.set(w, h, d)
  return o
}
export function tube(p, c, x, y, z, r, h, top = r, seg = 14) {
  const g = cached('t' + [top / r, seg], () => new T.CylinderGeometry(top / r, 1, 1, seg))
  const o = mesh(p, g, c, x, y, z)
  o.scale.set(r, h, r)
  return o
}
export function hoop(p, c, x, y, z, r, width, n = 22) {
  return mesh(
    p,
    cached('h' + [r, width, n], () => new T.TorusGeometry(r, width, 8, n)),
    c,
    x,
    y,
    z,
  )
}
export function stroke(p, c, r, points) {
  const path = new T.CatmullRomCurve3(points.map((t) => V(...t)))
  return mesh(p, new T.TubeGeometry(path, points.length * 4, r, 8), c)
}
export function tex(w, h, fn) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  fn(canvas.getContext('2d'), w, h)
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
// Bake multi-piece models into one vertex-coloured mesh per kind for instanced rendering.
export function bake(make) {
  const root = new T.Group()
  make(root)
  root.updateMatrixWorld()
  const positions = [],
    normals = [],
    colors = [],
    decals = [],
    layers = [],
    indices = [],
    v = V(),
    n = V(),
    normal = new T.Matrix3()
  root.traverse((o) => {
    if (o.userData.biteLayer) layers.push(indices.length)
    if (!o.isMesh) return
    const { position, normal: ns } = o.geometry.attributes
    const start = positions.length / 3,
      c = o.material.color
    if (o.userData.decal) decals.push([start, o.geometry.attributes.uv])
    normal.getNormalMatrix(o.matrixWorld)
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld)
      n.fromBufferAttribute(ns, i).applyMatrix3(normal).normalize()
      positions.push(v.x, v.y, v.z)
      normals.push(n.x, n.y, n.z)
      const ao = 0.83 + 0.17 * clamp(v.y * 1.6)
      colors.push(c.r * ao, c.g * ao, c.b * ao)
    }
    const ix = o.geometry.index
    for (let i = 0; i < (ix ? ix.count : position.count); i++) indices.push(start + (ix ? ix.getX(i) : i))
  })
  const geo = new T.BufferGeometry()
  for (const [k, a] of Object.entries({ position: positions, normal: normals, color: colors }))
    geo.setAttribute(k, new T.Float32BufferAttribute(a, 3))
  if (decals.length) {
    // Unmarked vertices sample the atlas's white corner, retaining their paint.
    const uv = new Float32Array(geo.attributes.position.count * 2)
    for (const [start, coords] of decals) uv.set(coords.array, start * 2)
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
  }
  geo.setIndex(indices)
  if (layers.length) geo.userData.biteCuts = [0, ...layers, indices.length]
  return geo
}
let blob
export function softShadow() {
  if (!blob)
    blob = tex(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
      g.addColorStop(0, '#171140e0')
      g.addColorStop(0.44, '#210f47ab')
      g.addColorStop(0.75, '#24174940')
      g.addColorStop(1, '#29265c00')
      c.fillStyle = g
      c.fillRect(0, 0, 64, 64)
    })
  return new T.MeshBasicMaterial({ map: blob, transparent: true, opacity: 0.64, depthWrite: false })
}

const cast = new T.Object3D()
export function batch(parent, geometry, mat, count, shadow = true) {
  const obj = new T.InstancedMesh(geometry, mat, count)
  obj.frustumCulled = false
  obj.count = 0
  obj.castShadow = obj.receiveShadow = shadow
  obj.instanceMatrix.setUsage(T.DynamicDrawUsage)
  parent.add(obj)
  return obj
}
export function instance(target, x, y, z, s, rx = 0, ry = 0, rz = 0, sy = s, sz = s) {
  cast.position.set(x, y, z)
  cast.scale.set(s, sy, sz)
  cast.rotation.set(rx, ry, rz, 'YXZ')
  cast.updateMatrix()
  target.setMatrixAt(target.count++, cast.matrix)
}
