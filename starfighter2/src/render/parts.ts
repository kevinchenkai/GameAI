import {
  BufferAttribute,
  BufferGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Shape,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export function solid(
  parent: Group,
  geometry: BufferGeometry,
  color: number,
  x = 0,
  y = 0,
  z = 0,
  lit = true,
) {
  const surface = lit
    ? new MeshStandardMaterial({ color, flatShading: true })
    : new MeshBasicMaterial({ color })
  const part = new Mesh(geometry, surface)
  part.position.set(x, y, z)
  parent.add(part)
  return part
}

export function plate(ship: Group, points: number[][], color: number, z = 0, depth = 2) {
  const shape = new Shape()
  points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)))
  shape.closePath()
  return solid(
    ship,
    new ExtrudeGeometry(shape, {
      depth,
      bevelThickness: 0.7,
      bevelSize: 0.6,
      bevelSegments: 1,
    }),
    color,
    0,
    0,
    z,
  )
}

// Bake static armor and lamps separately, retaining the facet normals and colors.
export function bake(group: Group, smooth = false) {
  const result = new Group()
  for (const lit of [true, false]) {
    const parts: BufferGeometry[] = []
    for (const child of group.children) {
      const mesh = child as Mesh<BufferGeometry, MeshBasicMaterial | MeshStandardMaterial>
      if (mesh.material instanceof MeshStandardMaterial !== lit) continue
      mesh.updateMatrix()
      const g = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry).applyMatrix4(mesh.matrix)
      const colors = new Float32Array(g.attributes.position.count * 3)
      for (let i = 0; i < colors.length; i += 3) mesh.material.color.toArray(colors, i)
      g.setAttribute('color', new BufferAttribute(colors, 3))
      parts.push(g)
    }
    if (parts.length)
      result.add(
        new Mesh(
          mergeGeometries(parts),
          lit
            ? new MeshStandardMaterial({
                vertexColors: true,
                flatShading: !smooth,
                roughness: smooth ? 0.34 : 0.61,
                metalness: smooth ? 0.29 : 0.14,
              })
            : new MeshBasicMaterial({ vertexColors: true }),
        ),
      )
  }
  return result
}
