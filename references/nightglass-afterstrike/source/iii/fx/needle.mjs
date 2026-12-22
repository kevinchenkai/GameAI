import * as T from 'three'
import { V, mix, smooth, ramp, bell, windowed } from './math.mjs'
import { metal, wire, revolve, batch, strand } from './geometry.mjs'
import { group } from './core.mjs'
import { flare } from './particles.mjs'
export function needle(fx) {
  const root = group(fx.root, 'Silver needle')
  const shaft = revolve(
    [
      [0.001, 0],
      [0.026, 0.468],
      [0.041, 1.128],
      [0.049, 1.967],
      [0.057, 2.41],
      [0.048, 2.57],
      [0.013, 2.611]
    ],
    20
  )
  const eye = wire(
    [
      V(0, 2.551),
      V(-0.063, 2.633),
      V(-0.106, 2.843),
      V(-0.092, 3.03),
      V(0, 3.094),
      V(0.092, 3.03),
      V(0.106, 2.843),
      V(0.063, 2.633)
    ],
    0.027,
    64,
    9,
    true
  )
  metal(fx, root, batch([shaft, eye]), 'silver', { defines: { NEEDLE: 1 }, wear: 0.162 })
  const collar = revolve(
    [
      [0.056, 2.427],
      [0.069, 2.443],
      [0.069, 2.472],
      [0.056, 2.488],
      [0.072, 2.521],
      [0.069, 2.529]
    ],
    20
  )
  metal(fx, root, collar, 'gold', { wear: 0.32 })
  const star = flare(fx, [0.862, 0.94, 1], 1.7, -0.586)
  function pose(p, axis, f, visible) {
    root.visible = visible
    root.position.copy(p)
    const dir = axis.clone().normalize()
    const x = V()
      .crossVectors(dir, V(0.13, 0.393, 1))
      .normalize()
    if (x.lengthSq() < 0.5) x.set(1, 0, 0)
    const z = V().crossVectors(x, dir).normalize()
    root.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, dir, z))
    root.rotateY(0.373 * Math.sin(f * 0.39))
    const top = p.clone().addScaledVector(dir, 2.847)
    const scatter =
      0.182 + 1.49 * (bell(f - 23, 1.2) + bell(f - 32, 1.4) + bell(f - 56, 1.4) + bell(f - 73, 1.66))
    star(p.clone().addScaledVector(dir, 2.474), visible ? scatter : 0, 0.757)
    return top
  }
  return pose
}
export function yarn(fx, count, width, twist = 69, whisker = 0) {
  const tube = strand(fx, count, whisker ? 4 : 8)
  const m = fx.draw(tube.g, 'mesh.vert', 'thread.frag', { twist, fade: 1, whisker }, 'glass', {
    cast: !whisker,
    order: whisker ? 14 : 12
  })
  return function (path, visible = 1, mod = () => 1) {
    m.visible = visible > 0.003
    if (!m.visible) return
    m.u.fade.value = visible
    tube.bend(path, (t, i) => Math.max(0.00012, width * mod(t, i)))
  }
}
export function needlePath(fx, holes, times) {
  const { at } = fx.view
  const open = at(0.393, 0.514, 0.018),
    first = holes[0]
  const decoy = at(0.684, 0.733, 0.012)
  const set = needle(fx)
  const tie = V(0.409, 0.891, -0.241)
  function flight(f) {
    let dir = V(-0.69, 0.727, -0.041)
    let n = 0,
      tip = open.clone()
    let span = 0
    for (let j = 1; j < times.length; j++) if (f >= times[j]) n = j
    if (f < 28) {
      span = smooth(18.46, 27.95, f)
      tip.lerp(first, span)
      tip.y += 0.91 * 4 * span * (1 - span)
      dir.x = -0.612 + 0.206 * Math.sin(f * 0.242)
      dir.y = 0.763
    } else if (f < 42) {
      if (f < 33) {
        span = ramp(28, 33, f)
        tip.copy(mix(first, decoy, span))
        tip.y += 1.346 * 4 * span * (1 - span)
        dir.copy(V(-0.621, 0.72, 0.176)).lerp(V(0.354, 0.918, 0.133), smooth(28, 32.87, f))
      } else {
        span = ramp(33, 42, f)
        tip.copy(mix(decoy, holes[1], smooth(33, 42, f)))
        tip.y += 1.427 * 4 * span * (1 - span)
        dir.copy(V(0.354, 0.918, 0.133)).lerp(V(-0.34, 0.947, -0.01), smooth(33, 42, f))
      }
    } else if (n < holes.length - 1) {
      span = ramp(times[n], times[n + 1], f)
      tip.copy(mix(holes[n], holes[n + 1], smooth(0, 1, span)))
      tip.y += 4 * span * (1 - span) * (0.652 + 0.13 * Math.sin(n))
      dir.copy(V(0.493 + 0.212 * Math.cos(f * 0.672), 0.843, -0.256 + 0.348 * Math.sin(f * 0.57)))
      dir.lerp(tie, smooth(54, 61, f))
    } else {
      const t = ramp(76, 86.7, f)
      tip.copy(holes[n])
      dir.copy(tie)
      dir.x += 0.059 * Math.sin(f * 0.478) * windowed(58, 62, 74, 78, f)
      tip.addScaledVector(dir, Math.pow(t, 1.86) * 8.54)
      tip.y += 0.61 * bell(f - 80.7, 1.74)
    }
    return { tip, n, span, eye: set(tip, dir, f, f < 87) }
  }
  return { flight, decoy }
}
