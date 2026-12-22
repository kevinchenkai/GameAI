import * as T from 'three'
import glsl from './shaders.mjs'
import { V, calibrate, seed } from './math.mjs'
import { makeGrain } from './grain.mjs'

const uni = (value) => ({ value })
export function attribute(g, k, values, count = 3, instanced = false) {
  const A = instanced ? T.InstancedBufferAttribute : T.BufferAttribute
  g.setAttribute(k, new A(values instanceof Float32Array ? values : new Float32Array(values), count))
  return g
}
export function instances(fx, base, rows, layout, lifetime) {
  const g = new T.InstancedBufferGeometry()
  g.index = base.index
  for (const [k, a] of Object.entries(base.attributes)) g.setAttribute(k, a)
  const last = fx.spec.sourceStart + fx.spec.count
  const bins = Array.from({ length: last + 1 }, () => [])
  const stride = rows[0].length
  const values = new Float32Array(rows.length * stride)
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    values.set(row, i * stride)
    const start = Math.max(0, Math.floor(row[3] - 0.001))
    const end = Math.min(last, Math.floor(row[3] + lifetime(row) * fx.spec.rate + 0.001))
    for (let frame = start; frame <= end; frame++) bins[frame].push(i)
  }
  const indices = bins.map((list) => new Uint32Array(list))
  const capacity = Math.max(1, ...indices.map((list) => list.length))
  const buffer = new T.InstancedInterleavedBuffer(new Float32Array(stride * capacity), stride)
  buffer.setUsage(T.DynamicDrawUsage)
  let offset = 0,
    previous = -1
  for (const [name, width] of layout) {
    g.setAttribute(name, new T.InterleavedBufferAttribute(buffer, width, offset))
    offset += width
  }
  fx.on((f) => {
    const frame = Math.floor(f)
    if (previous === frame) return
    previous = frame
    const visible = indices[frame]
    g.instanceCount = visible.length
    let dest = 0
    for (let j = 0; j < visible.length; j++) {
      const start = visible[j] * stride
      for (let k = 0; k < stride; k++) buffer.array[dest++] = values[start + k]
    }
    if (!dest) return
    buffer.clearUpdateRanges()
    buffer.addUpdateRange(0, dest)
    buffer.needsUpdate = true
  })
  return g
}
export const group = (parent, name = '') => {
  const g = new T.Group()
  g.name = name
  parent.add(g)
  return g
}
const palette = [
  [
    [0.54, 0.68, -0.88],
    [0.87, 0.97, 1.19],
    [0.164, 0.213, 0.276],
    [0.052, 0.043, 0.037],
    [0.119, 0.163, 0.209],
    [19, 39]
  ],
  [
    [-0.69, 0.78, -0.45],
    [1.97, 1.812, 1.62],
    [0.522, 0.654, 0.902],
    [0.72, 0.647, 0.52],
    [1.28, 1.45, 1.76],
    [30, 58]
  ],
  [
    [-0.64, 0.72, -0.93],
    [0.335, 0.512, 0.528],
    [0.069, 0.124, 0.133],
    [0.021, 0.028, 0.027],
    [0.039, 0.074, 0.081],
    [19, 43]
  ],
  [
    [0.49, 0.63, -0.73],
    [0.776, 0.836, 0.85],
    [0.33, 0.385, 0.437],
    [0.136, 0.14, 0.154],
    [0.409, 0.475, 0.512],
    [19, 43]
  ],
  [
    [0.76, 0.44, -0.65],
    [1.35, 0.923, 0.637],
    [0.473, 0.332, 0.385],
    [0.09, 0.063, 0.091],
    [0.401, 0.287, 0.373],
    [24, 62]
  ]
]
export function kit(spec, opt = {}) {
  const root = new T.Group(),
    bin = new Set(),
    tick = [],
    markers = []
  root.name = spec.title
  root.scale.setScalar(opt.scale ?? 1)
  const lights = Array.from({ length: 12 }, () => new T.Vector4(0, 0, 0, 0)),
    energy = lights.map(() => V())
  const grain = opt.grain ?? makeGrain()
  if (!opt.grain) bin.add(grain)
  const [sun, key, sky, bounce, haze, fog] = palette[spec.index]
  const u = {
    uIntegrated: uni(0),
    uFrame: uni(0),
    uTime: uni(0),
    uStage: uni(spec.index),
    uGrain: uni(grain),
    uGain: uni(opt.intensity ?? 1),
    uSun: uni(V(...sun).normalize()),
    uKey: uni(V(...key)),
    uSky: uni(V(...sky)),
    uBounce: uni(V(...bounce)),
    uHaze: uni(V(...haze)),
    uFog: uni(new T.Vector2(...fog)),
    uWorldScale: uni(1),
    uInverseRoot: uni(new T.Matrix4()),
    uReflecting: uni(0),
    uLights: uni(lights),
    uEnergy: uni(energy),
    uShadow: uni(0),
    uShadowPV: uni(new T.Matrix4()),
    uShadowMap: uni(null),
    uShadowPixel: uni(1 / 2048)
  }
  const defs = { ...glsl, ...opt.shaders }
  function shader(name) {
    if (!defs[name]) throw Error('Missing shader ' + name)
    const include = (src) => src.replace(/#include "([\w.-]+)"/g, (_, key) => include(defs[key]))
    return glsl.shared + '\n' + include(defs[name])
  }
  function material(vert, frag, params = {}, mode = 'solid', defines = {}) {
    const uniforms = { ...u }
    for (const [k, v] of Object.entries(params)) uniforms[k] = uni(v)
    const mat = new T.ShaderMaterial({
      vertexShader: shader(vert),
      fragmentShader: shader(frag),
      defines,
      uniforms,
      side: T.DoubleSide,
      transparent: mode !== 'solid',
      depthWrite: mode === 'solid' || mode === 'glass',
      blending: mode === 'add' ? T.CustomBlending : T.NormalBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
      forceSinglePass: true,
      toneMapped: false
    })
    mat.name = frag
    bin.add(mat)
    return mat
  }
  function attach(o, parent = root, order = 0, cast = !o.material.transparent, reflect = true) {
    o.frustumCulled = false
    o.renderOrder = order
    o.u = o.material.uniforms
    o.name = o.material.name
    if (cast) o.layers.enable(1)
    if (reflect) o.layers.enable(2)
    bin.add(o.geometry)
    if (o.isInstancedMesh) bin.add(o)
    parent.add(o)
    return o
  }
  function mesh(geo, mat, ...opts) {
    return attach(new T.Mesh(geo, mat), ...opts)
  }
  function draw(geo, vert, frag, params = {}, mode = 'solid', opts = {}) {
    return mesh(
      geo,
      material(vert, frag, params, mode, opts.defines),
      opts.parent,
      opts.order,
      opts.cast,
      opts.reflect
    )
  }
  function lamp(i, point, r, c, gain = 1) {
    const p = point.clone().applyMatrix4(root.matrixWorld)
    lights[i].set(p.x, p.y, p.z, r * u.uWorldScale.value)
    energy[i].set(...c).multiplyScalar(gain)
  }
  function on(fn) {
    tick.push(fn)
    return fn
  }
  function hit(frame, kind, point, radius) {
    const mark = { time: (frame - spec.sourceStart) / spec.rate, kind, position: point.clone(), radius }
    markers.push(mark)
    return mark
  }
  const fx = {
    spec,
    root,
    bin,
    displaceWater: opt.displaceWater ?? false,
    mesh,
    draw,
    material,
    attach,
    on,
    lamp,
    hit,
    markers,
    u,
    view: calibrate(spec),
    rng: seed(opt.seed ?? 3013 + spec.index * 909),
    time: 0,
    frame: spec.sourceStart,
    seek(t) {
      if (!Number.isFinite(t)) throw new RangeError('Time must be finite')
      const sec = Math.max(0, Math.min(spec.duration, t))
      this.frame = u.uFrame.value = spec.sourceStart + sec * spec.rate
      this.time = u.uTime.value = sec
      root.updateWorldMatrix(true, false)
      u.uInverseRoot.value.copy(root.matrixWorld).invert()
      const m = root.matrixWorld.elements
      u.uWorldScale.value = Math.hypot(m[0], m[1], m[2])
      for (const l of lights) l.w = 0
      for (const fn of tick) fn(this.frame, sec)
      return this
    },
    update(dt) {
      return this.seek(this.time + dt)
    },
    dispose() {
      root.removeFromParent()
      for (const o of bin) o.dispose()
      bin.clear()
      root.clear()
      tick.length = 0
    }
  }
  return fx
}
