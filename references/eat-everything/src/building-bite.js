import { BufferGeometry } from 'three'
import { clamp, mix, biteDuration } from './island.js'
import { batch, instance } from './mesh.js'

function smooth(x) {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}

// Draw ranges share the standing model's vertex/index buffers. No triangle
// cutting or extra copies of textures as a block of buildings gets eaten.
export function biteLayers(parent, standing, all) {
  const source = standing.geometry
  const cuts = source.userData.biteCuts
  if (!cuts) return [standing]
  const layers = []
  for (let i = 1; i < cuts.length; i++) {
    const part = new BufferGeometry()
    part.setIndex(source.index)
    for (const [name, attr] of Object.entries(source.attributes)) part.setAttribute(name, attr)
    part.setDrawRange(cuts[i - 1], cuts[i] - cuts[i - 1])
    const layer = batch(parent, part, standing.material, 36, false)
    all.push(layer)
    layers.push(layer)
  }
  return layers
}

// The foundation folds first. The roof snack hangs for a beat, then follows
// the moving jaw. No sideways kicks, flips or rotations across the face.
export function drawBuildingBite(it, layers, mouth, height, quiet, shades, radius) {
  const time = clamp(it.age / biteDuration(it.tier))
  const last = layers.length - 1
  const stagger = last === 4 ? 0.49 : last === 1 ? 0.32 : 0
  const footprint = 1 - smooth(time / 0.48)
  if (footprint > 0) {
    const width = it.r * 3.72 * footprint
    instance(shades, it.x, 0.016, it.z, width, -Math.PI / 2, it.angle, 0, width, 1)
  }
  for (let i = 0; i <= last; i++) {
    const start = last ? stagger * i / last : 0
    const u = clamp((time - start) / (1 - stagger))
    if (u >= 1) continue
    const food = i === 1 && last === 1
    const pull = smooth(u)
    const squash = food || quiet ? 0 : smooth(u / 0.38) * (1 - smooth((u - 0.38) / 0.59))
    // Clear the eyes on a forward charge. The early crest brings the piece
    // around the near cheek before the last stretch into the open mouth.
    const arc = quiet ? 0 : 6.75 * pull * (1 - pull) ** 2
    const forward = clamp(mouth.z - it.z, 0, radius * 2.6)
    const x = mix(it.x, mouth.x, pull) + it.biteSide * radius * 0.52 * arc
    const z = mix(it.z, mouth.z, pull) + (radius * 0.64 + forward * 0.38) * arc
    const pop = food && !quiet ? 0.45 * Math.sin(Math.PI * smooth(time / 0.66)) : 0
    const lift = mouth.y * pull + radius * 0.98 * arc + pop
    const size = it.s * (1 - pull)
    const width = size * (1 + 0.045 * squash)
    const sy = size * height * (1 - (last === 4 ? 0.12 : 0.48) * squash)
    instance(layers[i], x, lift, z, width, 0, it.angle, 0, sy)
  }
}
