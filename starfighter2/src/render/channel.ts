import {
  BufferGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineSegments,
  Vector3,
  Vector4,
  BoxGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Scene,
} from 'three'
import type { DockPhase } from './dock'
import { bake, solid } from './parts'
import { DEPTH, type FieldProjection } from './projection'

// Build the two sides of one section in world coordinates. An unbroken rail
// runs through the shorter slabs, so the motion is readable even at the edges.
function deckSection() {
  const pair = new Group()
  for (const side of [-1, 1]) {
    function box(x: number, y: number, z: number, w: number, d: number, h: number, c: number, lamp = false) {
      return solid(pair, new BoxGeometry(w, d, h), c, side * x, y, z, !lamp)
    }
    // Recessed service trench behind the main rail, seen through the flying braces.
    box(363, 0, -77, 130, 220, 84, 0x101c32)
    box(269, 0, -106, 42, 220, 26, 0x0e192d)
    box(254, 0, -89, 3, 220, 5, 0x426c95, true)
    for (const d of [-1, 1]) {
      box(268, d * 54, -50, 8, 110, 9, 0x486583).rotation.x = d * 0.78
      box(263, d * 55, -50, 2, 80, 3, 0x567296, true).rotation.x = d * 0.78
      box(296, d * 60, -22, 46, 24, 24, 0x273c58)
      box(272, d * 60, -18, 3, 15, 5, 0x7495c4, true)
    }
    box(331, 0, -28, 89, 217, 38, 0x17293e)
    box(306, 0, 0, 68, 213, 20, 0x243854)
    box(288, 0, 11, 7, 220, 6, 0x4a647b)
    box(282, 0, 11, 2, 216, 2, 0x466994, true)
    box(339, 0, 6, 25, 220, 22, 0x101d30)
    box(338, 0, 18, 5, 220, 1, 0x39729c, true)
    for (const d of [-1, 1]) {
      box(309, d * 56, 11, 27, 95, 5, 0x3a4e68)
      box(309, d * 56, 14, 18, 79, 3, 0x132238)
      box(306, d * 56, 16, 2, 71, 1, 0x4c7599, true)
      box(321, d * 56, 15, 4, 82, 3, 0x6684a4)
      for (let j = 0; j < 4; j++) box(310, d * (29 + j * 9), 17, 8, 3, 2, 0x557394)
      box(270, d * 86, -3, 16, 23, 34, 0x384960)
      box(268, d * 86, 15, 6, 12, 3, 0x839fcc, true)
      box(288, d * 43, -39, 32, 6, 12, 0x315174).rotation.y = -side * 0.44
      box(295, d * 46, -75, 8, 74, 38, 0x213650)
      box(262, d * 19, -77, 30, 31, 34, 0x192a42)
    }
    box(315, 0, 12, 95, 14, 22, 0x51627b)
    box(305, 0, 24, 59, 8, 3, 0x243752)
    for (let j = -2; j <= 2; j++) box(308 + j * 8, 0, 26, 4, 7, 1, 0x789ab6, true)
    box(273, 0, -53, 9, 220, 8, 0x1b4055)
    box(269, 0, -49, 2, 220, 3, 0x2c7a9d, true)
    box(376, 0, 16, 42, 172, 46, 0x293e5b)
    box(372, 0, 45, 25, 126, 13, 0x0e1e36)
    for (let j = -3; j <= 3; j++) box(370, j * 16, 54, 15, 6, 5, 0x44607b)
  }
  return bake(pair)
}

// Open lattice with deep crossmembers. The clear gaps reveal the orbit below.
function bridge() {
  const g = new Group()
  const box = (x: number, y: number, z: number, w: number, d: number, h: number, c: number, lamp = false) =>
    solid(g, new BoxGeometry(w, d, h), c, x, y, z, !lamp)
  for (const side of [-1, 1]) {
    box(0, side * 35, -23, 525, 4, 4, 0x253650)
    for (let j = -2; j <= 2; j++) {
      box(j * 70, side * 47, 9, 15, 15, 10, 0x3b546e)
      box(j * 70, side * 47, 15, 9, 4, 1, 0x6a8eaf, true)
    }
    box(0, side * 48, -3, 670, 12, 22, 0x243955)
    box(0, side * 48, 10, 670, 4, 4, 0x485f7a)
    box(0, side * 41, 5, 630, 1.6, 2, 0x337e93, true)
    box(side * 243, 0, -4, 142, 120, 32, 0x273a4f)
    box(side * 244, 0, 15, 130, 104, 7, 0x344760)
    for (let j = 0; j < 6; j++) {
      box(side * (196 + j * 19), 0, 20, 15, 86, 5, 0x172b43)
      box(side * (196 + j * 19), 0, 23, 7, 48, 1, 0x364966)
    }
    box(side * 182, 0, 21, 13, 114, 9, 0x465975)
    for (let j = 0; j < 5; j++) box(side * 182, -36 + j * 18, 27, 8, 8, 2, 0x839fcc, true)
  }
  for (let j = -2; j <= 2; j++) {
    box(j * 70, 0, -10, 110, 8, 8, 0x253958).rotation.z = (j % 2 ? 1 : -1) * 0.91
    box(j * 70, 0, -8, 7, 17, 13, 0x445b78)
  }
  return bake(g)
}

function tower() {
  const g = new Group()
  for (const side of [-1, 1]) {
    const x = side * 359
    for (const h of [36, 105, 132]) {
      solid(g, new BoxGeometry(72, 76, 9), 0x364c6b, x, 0, h)
      solid(g, new BoxGeometry(68, 73, 2), 0x526fa1, x, 0, h - 6, false)
    }
    solid(g, new BoxGeometry(45, 46, 40), 0x20324f, x - side * 32, 0, 90)
    solid(g, new BoxGeometry(8, 43, 52), 0x486689, x - side * 53, 0, 90)
    solid(g, new BoxGeometry(3, 35, 3), 0x92aece, x - side * 58, 0, 107, false)
    solid(g, new BoxGeometry(65, 70, 128), 0x1a2940, x, 0, 60)
    solid(g, new BoxGeometry(52, 57, 145), 0x2b425a, x, 0, 80)
    solid(g, new BoxGeometry(66, 65, 18), 0x415875, x, 0, 152)
    solid(g, new BoxGeometry(49, 53, 9), 0x182941, x, 0, 163)
    for (let j = -2; j <= 2; j++) solid(g, new BoxGeometry(5, 42, 5), 0x364e69, x + j * 8, 0, 170)
    for (const d of [-1, 1]) {
      solid(g, new BoxGeometry(7, 4, 97), 0x132543, x + d * 17, -29, 80)
      solid(g, new BoxGeometry(3, 2, 83), 0x81a1cb, x + d * 17, -32, 80, false)
    }
    solid(g, new BoxGeometry(43, 3, 4), 0x839fcc, x, -34, 152, false)
  }
  return bake(g)
}

export function createChannel(
  scene: Scene,
  projection: FieldProjection,
  illuminate: (material: MeshStandardMaterial) => void,
  flash: { value: Vector4 },
) {
  const center = new Vector3()
  const carrier = new Group()
  const dust = createDust(scene, projection)
  const sections = deckSection().children.map((child) => {
    const src = child as Mesh
    const line = new InstancedMesh(src.geometry, src.material, 16)
    line.frustumCulled = false
    line.receiveShadow = src.material instanceof MeshStandardMaterial
    if (src.material instanceof MeshStandardMaterial) {
      src.material.color.multiplyScalar(0.51)
      illuminate(src.material)
    }
    scene.add(line)
    return line
  })
  const sill = bridge()
  const pair = tower()
  const spires = [pair, pair.clone(), pair.clone(), pair.clone()]
  for (const g of [sill, ...spires]) {
    for (const m of g.children) {
      const material = (m as Mesh).material
      m.receiveShadow = material instanceof MeshStandardMaterial
      if (material instanceof MeshStandardMaterial) illuminate(material)
    }
    scene.add(g)
  }
  return (
    scroll: number,
    layered: boolean,
    title: boolean,
    phase: DockPhase,
    blast?: { x: number; y: number; power: number },
  ) => {
    flash.value.w = 0
    if (layered && !title && blast?.power) {
      projection
        .place(center, blast.x, blast.y, DEPTH.plane)
        .applyMatrix4(projection.camera.matrixWorldInverse)
      flash.value.set(center.x, center.y, center.z, blast.power)
    }
    const unit = projection.unit
    const pitch = projection.camera.rotation.x
    const period = 220 * Math.cos(pitch)
    // Place entire spans, then let the perspective camera do the foreshortening.
    const travel = title ? scroll * 0.7 : scroll * 1.24
    dust(travel, layered && !title)
    const gap = layered ? phase.spread : 0
    // At 43° the far end is strongly foreshortened. Recycle beyond the extended
    // view, keeping the same slab and tower spacing through the playable area.
    const extended = layered && projection.bleed.top > 0
    const spans = extended ? 16 : 10
    let placed = 0
    for (let i = 0; i < spans; i++) {
      const station = Math.floor((travel + i*period)/(spans*period))*spans - i
      // Keep the broken spans attached to the same section as the buffers recycle.
      if (phase.story && layered && !title && station >= 47 && (station % 9 === 2 || station % 9 === 3)) continue
      projection.track(
        carrier.position,
        0,
        ((travel + i * period) % (spans * period)) - period * (extended ? 11 : 6),
        DEPTH.below + 58,
      )
      carrier.scale.set(unit * (1 + gap), unit, unit)
      carrier.updateMatrix()
      for (const m of sections) m.setMatrixAt(placed, carrier.matrix)
      placed++
    }
    for (const m of sections) {
      m.count = placed
      m.instanceMatrix.needsUpdate = true
    }
    for (let i = 0; i < spires.length; i++) {
      const tower = spires[i]
      tower.visible = gap < .32 && layered && (extended || i < 2)
      if (!tower.visible) continue
      const distance = extended
        ? ((travel + (i * 4 + 2) * period) % (16 * period)) - 11 * period
        : ((travel + i * 4 * period) % (8 * period)) - 5 * period
      projection.track(tower.position, 0, distance, DEPTH.below + 58)
      tower.scale.set(unit*(1+gap), unit, unit)
    }
    sill.visible = layered && !title && gap < .36
    const bridgeY = extended ? ((travel + 1450) % 2480) - 1760 : ((travel + 590) % 1540) - 900
    projection.track(sill.position, 0, bridgeY, DEPTH.below + 90)
    sill.scale.set(unit*(1+gap), unit, unit)
    sill.rotation.z = .19 * phase.breach
    sill.position.x += unit * 820 * phase.breach
  }
}

// Sparse ice grains in front of and below the flight plane. Their motion and
// apparent length come from the same perspective as the hulls and the rail.
function createDust(scene: Scene, projection: FieldProjection) {
  const count = 96
  const geometry = new BufferGeometry()
  const coordinates = new Float32BufferAttribute(new Float32Array(count * 6), 3)
  const tint = new Float32BufferAttribute(new Float32Array(count * 6), 3)
  for (let i = 0; i < count; i++) {
    tint.setXYZ(2 * i, 0.37, 0.65, 0.95)
    tint.setXYZ(2 * i + 1, 0.006, 0.02, 0.065)
  }
  geometry.setAttribute('position', coordinates)
  geometry.setAttribute('color', tint)
  const specks = new LineSegments(
    geometry,
    new LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.39,
      depthWrite: false,
    }),
  )
  specks.frustumCulled = false
  scene.add(specks)
  const point = new Vector3()
  return (travel: number, show: boolean) => {
    specks.visible = show
    if (!show) return
    for (let i = 0; i < count; i++) {
      const x = (i % 2 ? 1 : -1) * (85 + ((i * 73) % 300))
      const z = 630 + ((i * 107) % 855)
      const y = ((i * 317 + travel * 2.1) % 1470) - 906
      const size = z < 890 ? 12 : 4
      for (let j = 0; j < 2; j++) {
        projection.track(point, x, y - size * j, z)
        coordinates.setXYZ(i * 2 + j, point.x, point.y, point.z)
      }
    }
    coordinates.needsUpdate = true
  }
}
