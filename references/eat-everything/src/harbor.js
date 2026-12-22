import * as T from 'three'
import { bake, ball, box, tube, hoop, mesh, batch, instance, plain } from './mesh.js'
import { PI } from './island.js'

const navy = 0x142653, red = 0xff373d, gold = 0xffbe0e, cream = 0xfff9de

// Bow points along local +Z. All the painted pieces travel as a single mesh.
function tug(p) {
  const hull = new T.Shape()
  hull.moveTo(0, -3.76)
  hull.bezierCurveTo(1.12, -3.53, 1.66, -2.1, 1.66, -0.3)
  hull.lineTo(1.66, 2.23)
  hull.quadraticCurveTo(1.66, 3.32, 0, 3.32)
  hull.quadraticCurveTo(-1.66, 3.32, -1.66, 2.23)
  hull.lineTo(-1.66, -0.3)
  hull.bezierCurveTo(-1.66, -2.1, -1.12, -3.53, 0, -3.76)
  const shell = new T.ExtrudeGeometry(hull, {
    depth: 1, bevelEnabled: false, curveSegments: 7,
  })
  for (const [paint, y, height, size] of [
    [red, -0.42, 1.24, 0.96],
    [cream, 0.81, 0.18, 0.985],
    [navy, 0.98, 0.27, 1.04],
    [gold, 1.24, 0.09, 0.96],
    [0xffdb8b, 1.32, 0.04, 0.85],
  ]) {
    const layer = mesh(p, shell, paint, 0, y, 0)
    layer.rotation.x = -PI / 2
    layer.scale.set(size, size, height)
  }
  box(p, cream, 0, 1.84, 0.28, 2.51, 1.06, 3.34, 0.18)
  box(p, navy, 0, 2.74, 0.36, 2.39, 0.98, 2.63, 0.24)
  box(p, 0x209ae3, 0, 2.84, 0.36, 2.42, 0.64, 2.67, 0.15)
  box(p, red, 0, 3.27, 0.36, 2.72, 0.32, 2.98, 0.13)
  box(p, gold, 0, 3.48, 0.36, 2.44, 0.15, 2.69, 0.07)
  tube(p, navy, 0, 3.68, 0.98, 0.26, 0.27)
  ball(p, 0xfffa9e, 0, 3.86, 0.98, 0.21, 0.26, 0.21)
  for (const s of [-1, 1]) {
    box(p, cream, s * 0.46, 2.79, 1.7, 0.12, 0.9, 0.12)
    box(p, cream, s * 1.21, 2.79, 0.34, 0.11, 0.89, 0.14)
    for (const z of [-1.98, 0.86])
      hoop(p, navy, s * 1.66, 0.89, z, 0.39, 0.12, 12).rotation.y = PI / 2
    hoop(p, red, s * 1.28, 1.86, -0.51, 0.37, 0.12, 16).rotation.y = PI / 2
    for (const j of [-1, 1]) {
      box(p, cream, s * 1.28, 1.86 + j * 0.37, -0.51, 0.26, 0.255, 0.15)
      box(p, cream, s * 1.28, 1.86, -0.51 + j * 0.37, 0.26, 0.15, 0.255)
    }
  }
  tube(p, navy, 0, 1.55, -2.1, 0.76, 0.49)
  tube(p, red, 0, 2.52, -2.1, 0.57, 1.82, 0.5)
  tube(p, cream, 0, 2.88, -2.1, 0.565, 0.41, 0.54)
  tube(p, navy, 0, 3.49, -2.1, 0.62, 0.33)
  tube(p, 0x0f1632, 0, 3.67, -2.1, 0.44, 0.04)
  tube(p, navy, 0, 1.61, 2.59, 0.19, 0.55)
  box(p, navy, 0, 1.83, 2.59, 0.88, 0.15, 0.19)
}

// Every quarter-lap combines a straight with a tangent turn. Varying the
// radius follows the square city, round islands and clipped Antarctic coast.
const offshore = 39
export function seaLane(map) {
  if (map > 3) return null
  const radius = [8, offshore, 16, offshore][map]
  const half = offshore - radius
  const side = 2 * half + radius * PI / 2
  const length = side * 4
  function sample(distance, out) {
    const d = ((distance % length) + length) % length
    const i = Math.floor(d / side)
    const along = d - i * side
    const turn = Math.max(0, along - 2 * half) / radius
    const x = Math.min(along - half, half) + radius * Math.sin(turn)
    const z = -half - radius * Math.cos(turn)
    const sign = i < 2 ? 1 : -1
    out.x = sign * (i % 2 ? -z : x)
    out.z = sign * (i % 2 ? x : z)
    out.yaw = (1 - i) * PI / 2 - turn
    return out
  }
  return { length, sample }
}

export function harbor(scene, material) {
  const lanes = [0, 1, 2, 3].map(seaLane)
  const fleet = 8, ripples = 14, speed = 4.8
  const ships = batch(scene, bake(tug), material, fleet, false)
  const foam = batch(scene, new T.SphereGeometry(1, 8, 5), plain(0xf1ffff), fleet * (ripples * 2 + 3), false)
  const bounds = new T.Sphere(new T.Vector3(), 12)
  const pos = {}, trail = {}
  return (map, t, frustum, quiet) => {
    ships.count = foam.count = 0
    const lane = lanes[map]
    if (!lane) return
    for (let i = 0; i < fleet; i++) {
      const d = (i + 0.34) * lane.length / fleet + speed * t
      lane.sample(d, pos)
      bounds.center.set(pos.x, 0, pos.z)
      if (!frustum.intersectsSphere(bounds)) continue
      const bob = quiet ? 0 : Math.sin(2.8 * t + i)
      const roll = quiet ? 0 : Math.cos(2.1 * t + i)
      instance(ships, pos.x, -0.84 + bob * 0.091, pos.z, 1, bob * 0.034, pos.yaw, roll * 0.057)
      if (quiet) continue
      // Follow the hull's previous path so the foam bends around the corners.
      for (let j = 0; j < ripples; j++) {
        const age = (j + (t * speed / 0.75) % 1) / ripples
        lane.sample(d + 2.25 - age * ripples * 0.75, trail)
        const size = (1 - age) * 0.33 + 0.04
        for (let s = -1; s <= 1; s += 2) {
          const span = s * (1.22 + age * 1.62 + 0.1 * Math.sin(j * 3 + s + i))
          instance(foam, trail.x + span * Math.cos(trail.yaw), -0.81,
            trail.z - span * Math.sin(trail.yaw), size, 0, trail.yaw, 0, size * 0.47, size * 1.96)
        }
      }
      for (let j = 0; j < 3; j++) {
        const age = (t * 0.85 + i * 0.39 + j / 3) % 1
        lane.sample(d - 2.1 - age * 3.6, trail)
        const radius = 0.49 * Math.sin(PI * age)
        instance(foam, trail.x, 2.84 + age * 2.3, trail.z, radius)
      }
    }
    ships.instanceMatrix.needsUpdate = foam.instanceMatrix.needsUpdate = true
  }
}
