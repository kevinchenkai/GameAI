import * as T from 'three'
import { V, seed, polar, tau, ramp } from './math.mjs'
import { instances } from './core.mjs'
export const amber = [1, 0.313, 0.046],
  cream = [1, 0.607, 0.252],
  magenta = [1, 0.04, 0.148],
  mint = [0.081, 1, 0.69]
export function flare(fx, color = cream, rays = 0.6, spin = 0, occlude = true) {
  const m = fx.draw(
    new T.PlaneGeometry(2, 2),
    'flare.vert',
    'flare.frag',
    { strength: 0, rays, spin, tint: V(...color) },
    'add',
    { order: 24 }
  )
  m.material.depthTest = occlude
  return function (p, amplitude, radius) {
    m.visible = amplitude > 0.0001
    if (!m.visible) return
    m.position.copy(p)
    m.scale.setScalar(radius)
    m.u.strength.value = amplitude
  }
}
export function spray(fx, n = 571) {
  const r = seed(n),
    items = [[], [], []],
    rocks = []
  function point(
    kind,
    start,
    life,
    p,
    v,
    size,
    color,
    gain,
    gravity = 15,
    drag = 0.46,
    bounce = 0,
    stretch = 0.009
  ) {
    items[kind].push([
      p.x,
      p.y,
      p.z,
      start,
      v.x,
      v.y,
      v.z,
      life,
      size,
      stretch,
      kind,
      r(),
      ...color,
      gain,
      gravity,
      drag,
      bounce
    ])
  }
  function burst(p, start, count, opt = {}) {
    const {
      mode = 0,
      tint = cream,
      power = 2.1,
      delay = 1.53,
      spread = 0.1,
      life = 0.62,
      speed = 4.26,
      rise = 5,
      size = 0.019,
      g = 14,
      drag = 0.39,
      bounce = mode === 0 ? 0.27 : 0,
      stretch = mode === 0 ? 0.011 : 0.002,
      direction,
      along,
      wind = V()
    } = opt
    for (let i = 0; i < count; i++) {
      const a = r() * tau,
        rr = r(),
        q = polar(spread * r(), a, r() * 0.02).add(p)
      if (along) q.addScaledVector(along, r() - 0.5)
      const v = polar(speed * (0.22 + 0.78 * r()), a, rise * (0.14 + 0.88 * r())).add(wind)
      if (direction) v.addScaledVector(direction, r() * 0.9 + 0.16)
      const color = tint.map((c) => c * (0.69 + 0.37 * r()))
      if (mode === 0) color[1] *= 0.625 + 0.57 * r()
      const mag = mode === 0 ? power * (0.31 + 1.63 * r()) : 1
      point(
        mode,
        start + delay * r(),
        life * (0.56 + r() * 0.73),
        q,
        v,
        size * (0.38 + rr * rr * 0.94),
        color.map((x) => x * mag),
        mode === 0 ? 1 : power,
        g,
        drag,
        bounce,
        stretch
      )
    }
  }
  function haze(p, start, count = 16, opt = {}) {
    burst(p, start, count, {
      mode: 1,
      delay: 6,
      life: 1.17,
      tint: [0.29, 0.26, 0.244],
      size: 1.12,
      power: 0.33,
      speed: 0.96,
      rise: 1.06,
      spread: 0.18,
      drag: 0.82,
      g: 0.36,
      stretch: 0,
      ...opt
    })
  }
  function chips(p, start, count, opt = {}) {
    const {
      spread = 0.153,
      speed = 4.15,
      rise = 5.51,
      delay = 1.71,
      size = 0.138,
      life = 2.5,
      wind = V(),
      gravity = 16.8,
      ground = 0
    } = opt
    for (let i = 0; i < count; i++) {
      const a = r() * tau,
        rad = size * (0.163 + 0.96 * r() ** 3)
      const pos = polar(r() * spread, a, rad * 0.36).add(p)
      const v = polar(speed * (0.17 + r() * 0.9), a, rise * (0.24 + 0.78 * r())).add(wind)
      const spin = V((r() - 0.5) * 13, r() * 11, r() * 12)
      rocks.push({
        pos,
        v,
        born: start + r() * delay,
        life: life * (0.82 + r() * 0.4),
        scale: V(rad, rad * (0.31 + 0.62 * r()), rad * (0.41 + 0.89 * r())),
        spin,
        gravity,
        ground
      })
    }
  }
  function build(rockColor = [0.099, 0.084, 0.079], gloss = 0.41) {
    for (const [i, arr] of items.entries()) {
      if (!arr.length) continue
      const layout = [
        ['origin', 4],
        ['startV', 4],
        ['style', 4],
        ['hue', 4],
        ['dynamics', 3]
      ]
      const g = instances(fx, new T.PlaneGeometry(2, 2), arr, layout, (row) => row[7])
      fx.draw(g, 'dust.vert', 'dust.frag', {}, i === 0 ? 'add' : 'blend', {
        order: i === 0 ? 21 : i === 1 ? 10 : 17,
        reflect: i !== 1
      })
    }
    if (!rocks.length) return
    const m = fx.material('mesh.vert', 'metal.frag', {
      albedo: V(...rockColor),
      rough: 0.713,
      metalness: gloss,
      heat: 0,
      edgeGlow: 0,
      cut: 0,
      filigree: 0,
      hot: V(1, 0.25, 0.012),
      wear: 1
    })
    const g = new T.IcosahedronGeometry(1, 1)
    const verts = g.attributes.position
    for (let i = 0; i < verts.count; i++) {
      const x = verts.getX(i),
        y = verts.getY(i),
        z = verts.getZ(i)
      const radius = 0.887 + 0.188 * Math.cos(x * 13.32 + y * 23.12 + z * 8.27)
      verts.setXYZ(i, x * radius + 0.34 * y, Math.min(0.62, y * radius), z * radius * 0.715 - 0.21 * x)
    }
    g.computeVertexNormals()
    const o = fx.attach(new T.InstancedMesh(g, m, rocks.length))
    o.instanceMatrix.setUsage(T.DynamicDrawUsage)
    const obj = new T.Object3D()
    fx.on((f) => {
      let k = 0
      for (const a of rocks) {
        const t = (f - a.born) / 24
        if (t < 0 || t > a.life) continue
        const floor = a.ground + a.scale.y * 0.81,
          g = a.gravity,
          v = a.v
        let height = Math.max(0.0, a.pos.y - floor),
          s = t,
          flight = 0,
          gain = 1,
          vy = v.y
        for (let j = 0; j < 4; j++) {
          const h = (vy + Math.sqrt(vy * vy + 2 * g * height)) / g
          if (s < h) {
            flight += s * gain
            height = Math.max(0, height + s * (vy - 0.5 * g * s))
            break
          }
          s -= h
          flight += h * gain
          vy = (g * h - vy) * 0.325
          gain *= 0.51
          height = 0
        }
        const d = (1 - Math.exp(-0.385 * flight)) / 0.385
        obj.position.set(a.pos.x + v.x * d, floor + height, a.pos.z + v.z * d)
        obj.rotation.set(a.spin.x * d, a.spin.y * d, a.spin.z * d)
        obj.scale.copy(a.scale).multiplyScalar(ramp(a.life, a.life - 0.185, t))
        obj.updateMatrix()
        o.setMatrixAt(k++, obj.matrix)
      }
      o.count = k
      o.instanceMatrix.needsUpdate = true
    })
  }
  return { point, burst, haze, chips, build }
}
