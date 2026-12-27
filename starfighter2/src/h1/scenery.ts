import {
  DoubleSide, Group, InstancedMesh, LinearFilter, Mesh, Object3D, PlaneGeometry,
  MirroredRepeatWrapping, ShaderMaterial, Texture, Vector2, type OrthographicCamera, type Scene, type WebGLRenderer,
} from 'three'
import { phases } from './lighting'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { StageId } from '../contract'
import { skyVertex, skyFragment, cliffVertex, cliffFragment, mirrorVertex, mirrorFragment } from './scenery-shaders'
import { sceneryUrls, type StageDownloads } from './stage-downloads'

export function mirrorCount(quality: string | null) {
  return quality === 'high' ? 48 : quality === 'low' ? 14 : 28
}

// Derive every pose from replay time, including jumps and half-speed rendering.
export function environment(source: Group, plate: Texture, id: StageId, count: number, frost?: Texture) {
  const cold = id === 'ice'
  const node = source.getObjectByName(cold ? 'Rift' : 'Heliostat')
  if (!(node instanceof Mesh) || !node.geometry.attributes.color) throw Error('Missing terrain')
  const geometry = node.geometry.clone().rotateX(Math.PI / 2)
  const root = new Group()
  const uniforms = {
    tick: { value: 0 }, middle: { value: 0 }, exitLight: { value: 0 }, release: { value: 0 },
    wake: { value: 0 }, orbit: { value: 0 }, drift: { value: new Vector2() }, plate: { value: plate },
    frost: { value: frost },
  }
  const sky = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    vertexShader: skyVertex, fragmentShader: skyFragment,
    uniforms, defines: cold ? { RIFT: 1 } : count === 14 ? { SIMPLE: 1 } : {},
  }))
  const field = new InstancedMesh(geometry, new ShaderMaterial({
    uniforms, vertexColors: true, side: DoubleSide,
    defines: frost ? { FROST: 1 } : {},
    vertexShader: cold ? cliffVertex : mirrorVertex,
    fragmentShader: cold ? cliffFragment : mirrorFragment,
  }), cold ? 3 : count)
  field.frustumCulled = sky.frustumCulled = false
  field.name = node.name
  // Draw these opaque layers after gameplay meshes for early depth rejection.
  field.renderOrder = 1
  sky.renderOrder = 2
  root.add(sky, field)
  const pose = new Object3D()
  function update(t: number, defeatedAt?: number, menu = false, phase = phases(t, defeatedAt, menu)) {
    const { middle, exit, release, wake } = phase
    uniforms.wake.value = wake
    uniforms.tick.value = t
    uniforms.middle.value = middle
    uniforms.exitLight.value = exit
    uniforms.release.value = release
    const drift = uniforms.drift.value
    drift.set(11 * Math.sin(.00084*t), -28 + (menu ? 0 : .007*t) + 9*Math.sin(.0007*t))
    if (cold) return
    const radius = 343 - 48 * middle - 44 * exit + 104 * release + 65 * wake
    uniforms.orbit.value = radius
    // Scale against the inner edge of the ring, including the chamfer.
    const width = Math.min(1.32, .88 * 2 * (radius - 36) * Math.tan(Math.PI / count) / 40)
    for (let i = 0; i < count; i++) {
      const angle = i * 2 * Math.PI / count + .00065 * t
      const depth = Math.sin(i * Math.PI/2 + t*.001)
      const track = radius + 8*depth
      pose.position.set(240 + drift.x + Math.cos(angle) * track, 44 - drift.y + Math.sin(angle) * track, -205 + 42*depth)
      pose.rotation.set(.54 * Math.sin(t * .004 + i * 2) + release * .9 + .26 * wake, .15, angle, 'ZXY')
      pose.scale.set(1 + .09*depth, width*(1+.024*depth), 1)
      pose.updateMatrix()
      field.setMatrixAt(i, pose.matrix)
    }
    field.instanceMatrix.needsUpdate = true
  }
  function dispose() {
    root.removeFromParent()
    field.dispose()
    geometry.dispose()
    field.material.dispose()
    sky.geometry.dispose()
    sky.material.dispose()
    plate.dispose()
    frost?.dispose()
  }
  return { root, field, update, dispose }
}

export function stageScenery(canvas: HTMLCanvasElement, renderer: WebGLRenderer, scene: Scene,
  camera: OrthographicCamera, refresh: () => void, downloads: StageDownloads) {
  let current: StageId | undefined, pending: AbortController | undefined
  let active: ReturnType<typeof environment> | undefined
  let timing: Record<string, number> = {}
  const quality = new URLSearchParams(location.search).get('quality')
  const count = mirrorCount(quality)
  async function select(id?: StageId) {
    if (id === current && pending) return
    pending?.abort()
    pending = undefined
    active?.dispose()
    active = undefined
    current = id
    canvas.dataset.scenery = id ? 'loading' : 'off'
    if (!id) return
    const marks: Record<string, number> = { requested: performance.now() }
    timing = marks
    const request = pending = new AbortController()
    const { signal } = request
    let next: ReturnType<typeof environment> | undefined
    const urls: string[] = []
    try {
      const paths = sceneryUrls(id, quality === 'low')
      const [model, ...images] = await Promise.all(paths.map(path => downloads.read(path, signal, marks)))
      marks.downloaded = performance.now()
      const [sky, detail] = await Promise.all(images.map(async blob => {
        const image = new Image()
        image.src = URL.createObjectURL(blob)
        urls.push(image.src)
        await image.decode()
        return image
      }))
      if (signal.aborted) return
      const { scene: source } = await new GLTFLoader().parseAsync(await model.arrayBuffer(), '')
      try {
        if (signal.aborted) return
        marks.parsed = performance.now()
        const plate = new Texture(sky)
        plate.flipY = false
        if (quality === 'low') {
          plate.generateMipmaps = false
          plate.minFilter = LinearFilter
        }
        plate.needsUpdate = true
        const frost = detail && new Texture(detail)
        if (frost) {
          frost.wrapS = frost.wrapT = MirroredRepeatWrapping
          frost.needsUpdate = true
        }
        next = environment(source, plate, id, count, frost)
        renderer.initTexture(plate)
        if (frost) renderer.initTexture(frost)
      } finally {
        source.traverse(m => {
          if (m instanceof Mesh) {
            m.geometry.dispose()
            for (const mat of [m.material].flat()) mat.dispose()
          }
        })
      }
      await renderer.compileAsync(next.root, camera, scene)
      if (signal.aborted) return
      scene.add(next.root)
      active = next
      next = undefined
      marks.ready = performance.now()
      canvas.dataset.scenery = 'ready'
      refresh()
    } catch {
      if (signal.aborted) return
      request.abort()
      pending = undefined
      marks.failed = performance.now()
      canvas.dataset.scenery = 'fallback'
    } finally {
      for (const url of urls) URL.revokeObjectURL(url)
      next?.dispose()
    }
  }
  return { select, get active() { return active }, get timing() { return timing } }
}
