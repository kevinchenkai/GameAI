import * as T from 'three'
import { V, seed, tau, polar, mix, bell, kick, ramp, smooth, lerp } from './math.mjs'
import { group } from './core.mjs'
import { metal, grid, batch, revolve } from './geometry.mjs'
import { surge } from './surge.mjs'
import { spray, flare } from './particles.mjs'
const ink = [0.018, 0.046, 0.581],
  brine = [2.35, 2.66, 3.113],
  gold = [1, 0.779, 0.31]
const positions = [
  [0.382, 0.148],
  [0.619, 0.246],
  [0.301, 0.391],
  [0.728, 0.536],
  [0.356, 0.811]
]
function disc(fx, i, centers, splatter) {
  const { at } = fx.view,
    r = seed(1311 + i * 74)
  const disk = group(fx.root, 'Sun disc ' + (i + 1))
  disk.scale.setScalar(0.917)
  const shell = revolve(
    [
      [0.001, -0.064],
      [0.236, -0.063],
      [0.629, -0.034],
      [0.739, -0.021],
      [0.751, -0.012],
      [0.754, 0],
      [0.751, 0.012],
      [0.739, 0.021],
      [0.629, 0.034],
      [0.236, 0.063],
      [0.001, 0.064]
    ],
    112
  )
  shell.rotateX(Math.PI * 0.5)
  metal(fx, disk, shell, 'dark', { defines: { DISC: 1 }, wear: 0.238, hot: gold })
  const rim = metal(fx, disk, new T.TorusGeometry(0.75, 0.022, 8, 112), 'gold', {
    glow: 4.41,
    wear: 0.26,
    hot: gold
  })
  const rimglow = metal(fx, disk, new T.TorusGeometry(0.728, 0.005, 6, 112), 'gold', {
    glow: 1.061,
    wear: 0.3,
    hot: gold
  })
  const edge = flare(fx, gold, 0.69, -0.34)
  const initial = at(0.344, 0.803, 0.03)
  const [a, b, c, d, e] = centers
  const paths = [
    [
      [8, initial],
      [22, d, 1.236],
      [35, c, 0.942],
      [44, b, 0.649],
      [53, a, 0.358]
    ],
    [
      [11, initial],
      [25, d, 0.919],
      [37, c, 0.76],
      [46, d, 0.767],
      [51, e, 0.476],
      [59, e, 0.231]
    ],
    [
      [14, initial],
      [30, d, 0.792],
      [41, c, 0.637],
      [52, d, 1.212],
      [62, d.clone().add(V(0.04, 0, 0.24)), 0.389]
    ]
  ]
  const path = paths[i],
    last = path[path.length - 1][0],
    launch = path[0][0]
  function pose(f) {
    const e = smooth(launch - 1, launch + 5, f)
    const side = i === 0 ? 0 : i === 1 ? -1 : 1
    let tilt = side * 0.645
    let pitch = i === 0 ? -0.26 : 0.516
    const start = initial
      .clone()
      .add(V(side * (0.563 + 0.141 * smooth(0, 6, f)), 0, i === 0 ? -0.586 : 0.177))
    const p = start.clone()
    let extra = 0,
      heading = 0
    for (let k = 1; k < path.length; k++) {
      const [n0, A] = path[k - 1],
        [n1, B, h] = path[k]
      const u = ramp(n0, n1, f)
      if (f >= n0) {
        p.copy(k === 1 ? start : A).lerp(B, u)
        extra = 4 * h * u * (1 - u)
        heading = Math.atan2(B.z - A.z, B.x - A.x)
      }
    }
    const sink = ramp(last, last + 4.779, f)
    const w = f - launch
    tilt = lerp(tilt, 0.45 * Math.sin(w * 0.268 + i * 1.822) + 0.12 * Math.sin(heading), e)
    pitch = lerp(pitch, 0.247 * Math.cos(w * 0.218 + i * 4.63), e)
    const yaw = lerp(
      side * 0.441,
      0.208 * Math.sin(f * 0.116) + 1.368 * Math.sin(w * 0.253 + i * 2.113),
      e
    )
    const rotation = new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, tilt, 'ZXY'))
    const normal = V(0, 0, 1).applyQuaternion(rotation)
    if (e < 1) {
      const spread = smooth(1, launch - 2, f)
      const axis =
        i === 0
          ? V(0.19, 0.353, 1)
          : V(-side * (0.791 - 0.41 * spread), 0.631 + 0.297 * spread, -0.093).normalize()
      const init = new T.Quaternion().setFromUnitVectors(V(0, 0, 1), axis.normalize())
      rotation.slerpQuaternions(init, rotation.clone(), e)
      normal.set(0, 0, 1).applyQuaternion(rotation)
    }
    const minHeight = Math.sqrt(Math.max(0.003, 1 - normal.y * normal.y)) * 0.685
    p.y = minHeight + 0.016 + extra - 1.796 * sink
    return { p, rotation, normal }
  }
  fx.on((f) => {
    const { p, rotation, normal } = pose(f)
    disk.visible = f < last + 4.66
    disk.position.copy(p)
    disk.quaternion.copy(rotation)
    disk.rotateZ(-f * 0.416)
    const tint = 0.69 + 0.24 * Math.sin(f * 0.54 + i * 0.23) ** 2
    rim.u.edgeGlow.value = 7.83 * tint
    rimglow.u.edgeGlow.value = 1.067 * tint
    const q = V(0.22, 0.823, 0).projectOnPlane(normal).normalize().multiplyScalar(0.687).add(p)
    edge(q, disk.visible ? 0.524 + 0.957 * Math.pow(Math.max(0, Math.cos(f * 0.716 + i)), 6) : 0, 0.549)
    fx.lamp(i, p, 0.91, gold, disk.visible ? 0.46 : 0)
  })
  const goldFlash = flare(fx, gold, 1.41, 0.11)
  fx.on((f) => {
    goldFlash(initial, 1.51 * bell(f - launch, 1.87), 1.548)
  })
  for (let k = 1; k < path.length; k++) {
    const [n, q] = path[k]
    splatter(q, n, k === path.length - 1 ? 1.23 : 0.864)
    fx.hit(n, 'skip', q, 0.73)
  }
  for (let j = 0; j < 123; j++) {
    const f = launch + r() * (last - launch)
    const { p, rotation } = pose(f)
    const ray = V(Math.cos(j), Math.sin(j), 0).applyQuaternion(rotation).multiplyScalar(0.742)
    splatter.gold(p.add(ray), f)
  }
  return pose
}
function shard(fx, p, q, f, h, r, reverse) {
  const root = group(fx.root, 'Cobalt tooth')
  const along = q.clone().sub(p).normalize()
  const across = V(-along.z, 0, along.x)
  const base = 0.337 + 0.083 * r()
  const lean = h * (0.447 + r() * 0.207)
  const shift = 0.061 * (r() - 0.5)
  const tip = V(reverse * lean, h, 0.091 * (r() - 0.5)).addScaledVector(along, 0.148 * h)
  const pts = [
    [-1, 0.064],
    [-0.677, -0.71],
    [-0.074, -0.947],
    [0.829, -0.62],
    [1.11, 0.146],
    [0.379, 0.94],
    [-0.591, 0.724]
  ]
  const foot = pts.map(([x, y]) =>
    along
      .clone()
      .multiplyScalar(x * base)
      .addScaledVector(across, y * base * 0.673)
      .setY(-0.087)
  )
  const mid = foot.map((v) =>
    v
      .clone()
      .lerp(tip, r() * 0.17 + 0.194)
      .addScaledVector(across, shift)
      .addScaledVector(along, 0.041)
  )
  const bands = []
  for (let j = 0; j < foot.length; j++) {
    const k = (j + 1) % foot.length
    const g = grid(1, 2, (u, v, x, y) => {
      const a = x ? k : j
      return y === 2 ? tip : y === 1 ? mid[a] : foot[a]
    }).toNonIndexed()
    g.computeVertexNormals()
    bands.push(g)
  }
  root.position.copy(p)
  const body = fx.draw(batch(bands), 'mesh.vert', 'fin.frag', {}, 'solid', { parent: root })
  fx.on((n) => {
    const x = n - f
    root.visible = x > -0.268
    if (!root.visible) return
    const u = 1 - (1 - ramp(-0.268, 4.63, x)) ** 2
    const s = Math.max(0.001, u + 0.066 * kick(x - 3.24, 3.8) * Math.sin((x - 3.24) * 0.951))
    root.scale.set(0.6 + 0.4 * s, s, 0.63 + 0.37 * s)
    root.position.copy(p).addScaledVector(tip, -0.14 * (1 - u))
  })
  return body
}
export function razor(fx) {
  const { at } = fx.view,
    p = spray(fx, 345),
    r = seed(7272)
  const centers = positions.map(([x, y]) => at(x, y, 0.018))
  const water = surge(fx, 234)
  function splash(a, n, k = 1) {
    for (let j = 0; j < Math.round(12 * k); j++) {
      const v = polar(0.492 + r() * 2.74, r() * tau)
      const h = 0.062 + (j % 3 === 0 ? 0.826 : 0.466) * r() ** 1.42
      water.arc(
        a,
        n - 1.26 + r() * 2,
        v,
        h,
        0.087 + 0.263 * r(),
        j % 3 === 0 ? ink : brine,
        0.98,
        j % 3 === 0 ? 0.21 : 1
      )
    }
    p.burst(a, n - 0.492, Math.round(k * 184), {
      mode: 2,
      tint: brine,
      power: 0.831,
      size: 0.024,
      spread: 0.193,
      speed: 3.02,
      rise: 5.6,
      life: 0.668,
      delay: 1.69,
      g: 19.14,
      stretch: 0.0062
    })
    p.burst(a, n - 0.2, Math.round(k * 59), {
      mode: 2,
      tint: ink,
      power: 1,
      size: 0.023,
      spread: 0.132,
      speed: 2.536,
      rise: 4.73,
      life: 0.714,
      delay: 1.61,
      g: 14.57,
      stretch: 0.0041
    })
    p.haze(a, n, 7, {
      power: 0.527,
      size: 0.691,
      tint: [1.58, 1.46, 1.35],
      speed: 1.371,
      rise: 1.028,
      life: 0.596,
      g: 1.83,
      delay: 2.36
    })
    p.chips(a, n, Math.round(k * 22), {
      size: 0.065,
      spread: 0.158,
      rise: 3.727,
      speed: 2.2,
      life: 1.58
    })
  }
  splash.gold = (a, n) =>
    p.burst(a, n, 1, {
      power: 2.66,
      tint: gold,
      size: 0.014,
      speed: 0.358,
      rise: 0.67,
      g: 3.11,
      life: 0.21,
      delay: 0.1
    })
  for (let j = 0; j < 3; j++) disc(fx, j, centers, splash)
  const starts = [53, 44, 35, 22, 51],
    erect = [77, 86, 93.5, 103, 112]
  const strips = []
  const launch = at(0.344, 0.803, 0.023)
  for (let i = 0; i < 14; i++) {
    const a = polar(r() * 0.741, r() * tau).add(launch)
    p.burst(a, -0.91, 8, {
      mode: 2,
      tint: ink,
      power: 0.93,
      size: 0.036,
      spread: 0.137,
      speed: 0.691,
      rise: 1.242,
      delay: 8.44,
      life: 0.427,
      g: 7.648
    })
  }
  p.chips(launch, 7, 28, { speed: 2.61, rise: 2.13, size: 0.084, spread: 0.663 })
  splash(centers[4], 63, 0.904)
  for (let i = 0; i < 4; i++) {
    const a = centers[i],
      b = centers[i + 1]
    const across = V(a.z - b.z, 0, b.x - a.x).normalize()
    const count = Math.round(a.distanceTo(b) / 0.657)
    strips.push(
      grid(1, 56, (u, v, x, y, attr) => {
        attr.push(i === 3 ? 46 : starts[i], starts[i + 1], erect[i], erect[i + 1])
        return mix(a, b, v)
          .addScaledVector(across, (u - 0.5) * 1.416)
          .setY(0.0065)
      })
    )
    for (let j = 0; j < count; j++) {
      const u = (j + 0.023 * r()) / count
      const q = mix(a, b, u),
        start = lerp(erect[i], erect[i + 1], u)
      const h = 0.513 + r() * 0.557 + (j % 4 === 0 ? 0.487 : 0) + (j === 0 ? 0.347 : 0)
      const sign = i % 2 ? 1 : -1
      shard(fx, q, b, start, h, r, sign)
      splash(q, start, 0.619)
      if (j % 3 === 0) fx.hit(start, 'tooth', q, 1.17)
      const s = i === 3 ? lerp(46, 51, u) : lerp(starts[i], starts[i + 1], u)
      p.burst(q, s, 33, {
        mode: 2,
        tint: ink,
        power: 0.97,
        size: 0.02,
        spread: 0.209,
        speed: 2.128,
        rise: 3.329,
        delay: 1.45,
        life: 0.42,
        g: 13.88
      })
      p.burst(q, s, 24, {
        mode: 2,
        tint: brine,
        power: 0.94,
        size: 0.022,
        spread: 0.156,
        speed: 1.667,
        rise: 2.983,
        delay: 1.33,
        life: 0.391,
        g: 14.8
      })
    }
  }
  fx.draw(batch(strips), 'mesh.vert', 'brine.frag', {}, 'blend', {
    order: 4,
    reflect: false,
    defines: { USE_ATTR: 1 }
  })
  const last = centers[4]
  shard(fx, last, centers[3], 112, 2.16, r, 1)
  splash(last, 112, 1.96)
  p.chips(last, 112, 64, { size: 0.109, rise: 4.31, speed: 2.66 })
  fx.hit(112, 'break', last, 1.34)
  water.build()
  p.build([0.694, 0.657, 0.568], 0.08)
}
