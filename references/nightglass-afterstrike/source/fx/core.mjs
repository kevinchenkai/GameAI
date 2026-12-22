import * as T from 'three'
import src from './shaders.mjs'
export const tau = Math.PI * 2,
  clamp = (x) => Math.min(1, Math.max(0, x))
export const step = (a, b, x) => {
  const f = clamp((x - a) / (b - a))
  return f * f * (3 - 2 * f)
}
export const env = (a, b, c, d, x) => step(a, b, x) * (1 - step(c, d, x)),
  pulse = (t, w) => Math.exp(-(t * t) / (w * w))
export function random(seed) {
  let s = seed | 0
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0
    return s / 4294967296
  }
}
export const v = (...a) => new T.Vector3(...a)
export function attribute(geo, name, arr, n = 3, instanced = false) {
  geo.setAttribute(
    name,
    new (instanced ? T.InstancedBufferAttribute : T.BufferAttribute)(new Float32Array(arr), n)
  )
}
export function instances(base, count, rng) {
  const geo = new T.InstancedBufferGeometry()
  geo.index = base.index
  for (const [name, attr] of Object.entries(base.attributes)) geo.setAttribute(name, attr)
  geo.instanceCount = count
  attribute(geo, 'seed', Array.from({ length: count * 4 }, rng), 4, true)
  return geo
}
const include = (source) => source.replace(/#include "([\w.-]+)"/g, (_, key) => include(src[key]))
const shared = include(src.shared) + '\n'
const shader = (name) => shared + include(src[name])

export function kit(name, opt, spec) {
  const root = new T.Group(),
    rng = random(opt.seed ?? 42),
    trash = new Set()
  root.name = name
  let time = 0
  const uniform = (value) => ({ value })
  const uni = {
    uTime: uniform(0),
    uHit: uniform(spec.hit),
    uGain: uniform(opt.intensity ?? 1),
    uTint: uniform(new T.Color(opt.tint ?? 0xffffff)),
    uHue: uniform(v(...spec.color))
  }
  function draw(geo, vert, frag, extras = {}, mode = 'add', order = 0, parent = root) {
    const uniforms = { ...uni }
    for (const key in extras) uniforms[key] = uniform(extras[key])
    const mat = new T.ShaderMaterial({
      vertexShader: shader(vert),
      fragmentShader: shader(frag),
      uniforms,
      side: T.DoubleSide,
      transparent: mode !== 'solid',
      depthWrite: mode === 'solid' || mode === 'glass',
      blending: mode === 'add' ? T.AdditiveBlending : T.NormalBlending,
      forceSinglePass: true,
      toneMapped: false
    })
    mat.name = name + ' ' + frag
    const obj = new T.Mesh(geo, mat)
    obj.frustumCulled = false
    obj.renderOrder = order
    obj.name = mat.name
    obj.u = uniforms
    parent.add(obj)
    trash.add(mat)
    trash.add(geo)
    return obj
  }
  const lights = Array.from({ length: 6 }, () => ({ p: new T.Vector4(), c: v() }))
  const lamp = (i, x, y, z, r, c, amp = 1) => {
    const a = lights[i]
    a.p.set(x, y, z, r)
    if (Array.isArray(c)) a.c.set(...c)
    else a.c.copy(c ?? uni.uHue.value)
    const tint = uni.uTint.value
    a.c.multiplyScalar(amp * uni.uGain.value)
    a.c.x *= tint.r
    a.c.y *= tint.g
    a.c.z *= tint.b
  }
  const flash = (hue = [1, 0.78, 0.39], spike = 1, angle = 0, parent = root) => {
    const m = draw(
      new T.PlaneGeometry(2, 2),
      'facing.vert',
      'sparkle.frag',
      { power: 0, spike, angle, hue: v(...hue) },
      'add',
      18,
      parent
    )
    m.material.depthTest = false
    return (x, y, z, amplitude, radius) => {
      m.visible = amplitude > 0.0001
      if (m.visible) {
        m.position.set(x, y, z)
        m.scale.setScalar(radius)
        m.u.power.value = amplitude
      }
    }
  }
  const fx = {
    root,
    uni,
    draw,
    flash,
    lights,
    lamp,
    rng,
    spec,
    light: 0,
    get time() {
      return time
    },
    seek(t) {
      time = Math.min(5, Math.max(0, t))
      uni.uTime.value = time
      root.visible = time > 0 && time < 5
      for (const light of lights) light.c.setScalar(0)
      fx.light = fx.animate(time, time - spec.hit) * uni.uGain.value
      return fx
    },
    update(dt) {
      return fx.seek(time + dt)
    },
    dispose() {
      root.removeFromParent()
      trash.forEach((o) => o.dispose())
      root.clear()
      trash.clear()
    }
  }
  root.scale.setScalar(opt.scale ?? 1)
  return fx
}
