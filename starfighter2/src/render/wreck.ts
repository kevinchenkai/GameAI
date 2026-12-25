import { Mesh, type Group, type MeshBasicMaterial, type MeshStandardMaterial } from 'three'

type Paint = MeshBasicMaterial | MeshStandardMaterial

// Each range has one fading hull. Retain its transparent material variants for as
// long as the corresponding ship templates live, including across flight resets.
export function wreckMaterials() {
  const variants = new WeakMap<Paint, Paint>()
  function apply(body: Group) {
    const paints: Paint[] = []
    body.traverse((part) => {
      if (!(part instanceof Mesh)) return
      const source: Paint = part.material
      let paint = variants.get(source)
      if (!paint) {
        paint = source.clone()
        paint.transparent = true
        paint.depthWrite = false
        if ('emissive' in paint) paint.emissive.setHex(0)
        variants.set(source, paint)
      }
      // Power tint is animated on the live deck. The previous wreck faded to zero.
      paint.color.copy(source.color)
      paint.opacity = 1
      part.material = paint
      part.castShadow = false
      paints.push(paint)
    })
    return paints
  }

  function preview(template: Group) {
    const copy = template.clone()
    apply(copy)
    return copy
  }
  return { apply, preview }
}
