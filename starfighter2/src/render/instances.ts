import type { InstancedBufferAttribute, InstancedMesh } from 'three'

// Only [0, count) is drawn. Replace any range left by a skipped render or the first
// full buffer allocation. Three expects component counts, not bytes or instances.
function update(attribute: InstancedBufferAttribute, count: number) {
  attribute.clearUpdateRanges()
  attribute.addUpdateRange(0, count * attribute.itemSize)
  attribute.needsUpdate = true
}

export function uploadInstances(mesh: InstancedMesh, style: InstancedBufferAttribute) {
  update(mesh.instanceMatrix, mesh.count)
  update(style, mesh.count)
}
