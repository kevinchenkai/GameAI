import { Color, MathUtils, Mesh, MeshStandardMaterial, type Group, type AmbientLight, type DirectionalLight } from 'three'
import type { StageId } from '../contract'

export function phases(t: number, defeatedAt?: number, menu = false) {
  const smooth = MathUtils.smoothstep
  const middle = menu ? 0 : smooth(t, 3260, 3840)
  const exit = menu ? 0 : smooth(t, 6870, 7540)
  const release = menu || defeatedAt === undefined ? 0 : smooth(t - defeatedAt, 0, 324)
  const wake = menu || defeatedAt === undefined ? 0 :
    smooth(t, defeatedAt + 324, Math.max(10350, defeatedAt + 564))
  return { middle, exit, release, wake }
}

// One reflected band on the lit bevels, shared by the player and the instanced
// fleet. Keep the studio reflections, paint, damage flash and their light caps.
export function stageLight(sun: DirectionalLight, fill: AmbientLight) {
  const rim = new Color(0)
  const base = sun.color.clone(), ambient = fill.color.clone()
  function bind(root: Group, player = false) {
    const bound = new Set<MeshStandardMaterial>()
    root.traverse(node => {
      if (!(node instanceof Mesh)) return
      const mat = node.material
      if (!(mat instanceof MeshStandardMaterial) || mat.name === 'Reactor' || bound.has(mat)) return
      bound.add(mat)
      const key = mat.customProgramCacheKey()
      const studio = mat.onBeforeCompile.bind(mat)
      mat.customProgramCacheKey = () => key + '/sf2-rim-' + (player ? 'swift' : 'fleet')
      mat.onBeforeCompile = (shader, renderer) => {
        studio(shader, renderer)
        shader.uniforms.skyRim = { value: rim }
        shader.fragmentShader = 'uniform vec3 skyRim;\n' + shader.fragmentShader.replace(
          '#include <opaque_fragment>', `
          float grazing = 1. - abs(normal.z);
          float skyEdge = smoothstep(.18,.98,normal.y + .34*normal.x);
          outgoingLight += skyRim * (skyEdge * (.21+.79*grazing) + .19*grazing*grazing);
          outgoingLight = min(outgoingLight, ${player ? 'vec3(.48,.62,.73)' : 'vec3(.67,.69,.96)'});
          #include <opaque_fragment>`)
      }
    })
  }
  function update(stage?: StageId, light?: ReturnType<typeof phases>) {
    if (!stage || !light) {
      sun.color.copy(base)
      fill.color.copy(ambient)
      rim.setRGB(0,0,0)
      return
    }
    const { middle, exit, release, wake } = light
    const cave = middle - exit
    if (stage === 'ice') {
      sun.color.setRGB(.62 - .13*cave + .2*exit, .78 - .15*cave + .09*exit, 1)
      fill.color.setRGB(.43 - .09*cave, .65 - .18*cave, 1)
      rim.setRGB(.07+.08*exit,.29+.12*exit,.49).multiplyScalar(1-.42*cave+.26*release)
    } else {
      sun.color.setRGB(.81, .66, 1)
      fill.color.setRGB(.59, .49, .98)
      rim.setRGB(.36, .16+.12*release, .6).multiplyScalar(1+.16*middle+.22*wake)
    }
  }
  return { bind, update }
}
