import { Mesh, SRGBColorSpace, Vector3, WebGLRenderTarget, type Scene } from 'three'
import { FIELD_H, FIELD_W, type SimSnapshot } from '../../src/contract'
import type { createRange } from '../../src/render/range'

type Inspection = ReturnType<typeof createRange>['inspection']
const width = 220,
  height = 164
const target = new WebGLRenderTarget(width, height, { colorSpace: SRGBColorSpace })
const pixels = new Uint8Array(width * height * 4)

// The isolated alpha mask includes the entire ship even when its nose has crossed
// the viewport edge. Retain material colours and the exact in-game camera rays.
export function inspectHull({ active, renderer, camera }: Inspection, s: SimSnapshot, errors: string[]) {
  const ship = s.entities.find((e) => e.kind === 'gunship')
  if (!ship) return
  const obj = active.get(ship.id)!
  const core = s.entities.find((e) => e.kind === 'core' && e.parent === ship.id)
  if (!core || !obj.userData.variant) throw Error('Missing gunship or socket at ' + s.tick)
  const socket = obj.getObjectByName('CoreSocket')!
  const offset = socket.getWorldPosition(new Vector3()).project(camera)
  const drift = Math.hypot(((1 + offset.x) * FIELD_W) / 2 - core.x, ((1 - offset.y) * FIELD_H) / 2 - core.y)
  if (drift > 2) errors.push('G1 socket ' + drift)
  const tier = ship.hp * 3 <= ship.hpMax ? 3 : ship.hp * 3 <= ship.hpMax * 2 ? 2 : 1
  const armor = (obj.getObjectByName('Armor') as Mesh).geometry
  if (armor.drawRange.count !== armor.userData.ends[tier - 1]) errors.push('G7 tier')
  const strut = obj.getObjectByName('Strut')
  if (strut && strut.visible !== core.targetable) errors.push('G1 strut deployment')
  const scene = obj.parent as Scene
  const view = camera.clone()
  view.setViewOffset(FIELD_W, FIELD_H, ship.x - width / 2, ship.y - height / 2, width, height)
  const hidden = scene.children.filter((child) => child !== obj && child.visible && !('isLight' in child))
  const shadows = renderer.shadowMap.enabled
  const fog = scene.fog
  const previous = renderer.getRenderTarget()
  try {
    hidden.forEach((o) => (o.visible = false))
    scene.fog = null
    renderer.shadowMap.enabled = false
    renderer.setRenderTarget(target)
    renderer.render(scene, view)
    renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels)
  } finally {
    renderer.setRenderTarget(previous)
    renderer.shadowMap.enabled = shadows
    scene.fog = fog
    hidden.forEach((o) => (o.visible = true))
  }
  let area = 0,
    inside = 0,
    min = width,
    max = 0,
    clearance = Infinity,
    cyan = 0,
    hot = 0
  const purple = new Set<number>()
  for (let i = 0; i < width * height; i++) {
    if (!pixels[4 * i + 3]) continue
    const u = i % width,
      x = u + 0.5 - width / 2,
      y = height / 2 - Math.floor(i / width) - 0.5
    const d = Math.hypot(x + ship.x - core.x, y + ship.y - core.y)
    clearance = Math.min(clearance, d)
    const r = pixels[4 * i],
      g = pixels[4 * i + 1],
      b = pixels[4 * i + 2]
    if (g >= r * 1.25 && b >= r * 1.25 && g >= b * 0.78 && g > 65) cyan++
    if (b >= 204 && b > r && r > g && r - g >= (b - g) * 0.45 && b - g > 35) purple.add(i)
    if (r >= 141 && r >= g && g >= b && b <= 0.45 * r && g - b <= 0.75 * (r - b)) hot++
    min = Math.min(min, u)
    max = Math.max(max, u)
    area++
    if (Math.hypot(x, y) <= ship.radius) inside++
  }
  let largest = 0
  for (const i of purple) {
    const stack = [i]
    purple.delete(i)
    for (let j = 0; j < stack.length; j++) {
      const n = stack[j]
      for (const k of [n + 1, n - 1, n + width, n - width]) if (purple.delete(k)) stack.push(k)
    }
    largest = Math.max(largest, stack.length)
  }
  if (clearance < 20) errors.push('G2 clearance ' + clearance.toFixed(2))
  if (cyan || largest > 9 * Math.PI) errors.push('G3 cyan ' + cyan + ' violet ' + largest)
  if (hot) errors.push('G4 warm ' + hot)
  const mass = inside / area,
    span = max - min + 1
  if (!area || mass < 0.7 || span > 150) errors.push('G6 ' + mass + ' width ' + span)
  let tris = 0,
    batches = 0
  obj.traverseVisible((child) => {
    if (child instanceof Mesh) {
      tris +=
        Math.min(
          child.geometry.drawRange.count,
          child.geometry.index?.count ?? child.geometry.attributes.position.count,
        ) / 3
      batches++
    }
  })
  if (tris > 20000 || batches > 4) errors.push('G9 mesh budget')
  return { variant: obj.userData.variant, tier, tris, batches, drift, mass, span, clearance }
}
