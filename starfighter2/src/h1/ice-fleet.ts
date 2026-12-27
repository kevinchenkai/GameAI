import {
  BoxGeometry, Float32BufferAttribute, OctahedronGeometry, Color, Group, InstancedMesh, MathUtils, Mesh, MeshStandardMaterial, Object3D,
  type BufferGeometry, type OrthographicCamera, type Scene, type WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { EntityView, StageId, H1Role } from '../contract'
import { burstDelay, type Kill } from '../engine/vfx'
import { uploadInstances } from '../render/instances'
import { fleetUrl, type StageDownloads } from './stage-downloads'

const first = { skim: 'Skim', crook: 'Crook', shutter: 'Shutter', mooring: 'Mooring', guard: 'Guard' }
const ice = { ...first, breaker: 'Breaker', socket: 'SocketBody' }
const corona = {
  glider: 'Glider', scribe: 'Scribe', chord: 'Chord', relay: 'Relay', seal: 'Seal', petal: 'Petal',
  eclipse: 'Eclipse', left: 'WingL', right: 'WingR', powerL: 'PowerL', powerR: 'PowerR', socket: 'SocketBody',
}
type Part = keyof typeof ice | keyof typeof corona | 'shards'

// Keep cold metal readable against the cliff shadow. The recessed violet channels
// are identified by their vertex paint, so doors and hull use the same program.
function iceAlloy() {
  const surface = new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.28 })
  surface.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float bevel = pow(1.0-abs(dot(normal,normalize(vViewPosition))), 3.0);
      float vein = smoothstep(.50,.9,diffuseColor.b)*(1.-smoothstep(.07,.22,diffuseColor.g));
      outgoingLight += .21 * diffuseColor.rgb + bevel*vec3(.12,.10,.22) + vein*vec3(.46,.065,.76);
      outgoingLight = min(outgoingLight, vec3(.67,.69,.96));
      #include <opaque_fragment>`)
  }
  return surface
}

export function iceFleet(source: Group) {
  return stageFleet(source, 'ice-v1')
}

export function stageFleet(source: Group, stage: StageId | 'ice-v1') {
  const parts: Partial<Record<Part, string>> = stage === 'ice-v1' ? first : stage === 'ice' ? ice : corona
  source.rotation.x = Math.PI / 2
  source.updateMatrixWorld(true)
  const root = new Group(), surface = iceAlloy(), pose = new Object3D(), tint = new Color()
  const batches = {} as Record<Part, InstancedMesh<BufferGeometry, MeshStandardMaterial>>
  function batch(part: Part, geometry: BufferGeometry, capacity: number) {
    const mesh = new InstancedMesh(geometry, surface, capacity)
    mesh.name = part === 'shards' ? 'Shards' : parts[part]!
    mesh.frustumCulled = false
    mesh.setColorAt(0, tint)
    mesh.count = 0
    root.add(mesh)
    batches[part] = mesh
    return mesh
  }
  function dispose() {
    root.removeFromParent()
    for (const mesh of Object.values(batches)) {
      mesh.dispose()
      mesh.geometry.dispose()
    }
    surface.dispose()
  }
  for (const key of Object.keys(parts) as Exclude<Part, 'shards'>[]) {
    const node = source.getObjectByName(parts[key]!)
    if (!(node instanceof Mesh) || !node.geometry.attributes.color || !node.geometry.attributes.normal) {
      dispose()
      throw Error('Invalid fleet part ' + key)
    }
    batch(key, node.geometry.clone().applyMatrix4(node.matrixWorld), 12)
  }
  // Allocate with the fleet so an explosion cannot trigger shader compilation.
  if (stage !== 'ice-v1') {
    const pieces = stage === 'ice' ? new OctahedronGeometry(1) : new BoxGeometry(2,2,2)
    const rgb = new Float32Array(pieces.attributes.position.count*3).fill(1)
    pieces.setAttribute('color', new Float32BufferAttribute(rgb, 3))
    batch('shards',pieces,18)
  }
  function shatter(e: Kill, tick: number, low: boolean) {
    const age = Math.max(0, tick-e.tick)
    if (age >= 100 || !batches.shards) return
    const ice = stage === 'ice'
    const t = Math.max(0, age-burstDelay(e))
    // Retain the unpowered hull through the beam's flight. Never revive a socket.
    if (t < 11) {
      pose.position.set(e.x,-e.y,-2-t*2)
      pose.rotation.set(-t*.024,0,0)
      pose.scale.setScalar(1-.003*t*t)
      tint.setScalar(.38*(1-t/11))
      append(ice ? 'breaker' : 'eclipse')
      if (!ice) {
        pose.position.x -= t*2
        append('left')
        pose.position.x += t*4
        append('right')
      }
    }
    if (!t) return
    for (let i=0; i<(low ? 6 : 18); i++) {
      const d = i%2 ? -1 : 1, k = (i*7%19)/19
      const life = t/(50+40*k)
      if (life>=1) continue
      const x = d*((ice ? 158 : 94)*k + (2.1-k)*t)
      const y = (Math.sin(4.17*i)*1.64+.21)*t - .004*t*t
      const u = (1-life)**.74
      pose.position.set(e.x+x,-e.y+y,-6-2*t)
      pose.rotation.set(k*5+.068*t, t*k*.14, i*2.4+d*.039*t)
      pose.scale.set((ice?16:10)*u,(ice?4:6)*u,1.8*u)
      if (ice) tint.setRGB(.19,.42,.65)
      else tint.setRGB(.46,.27,.61)
      tint.multiplyScalar(.62*u)
      append('shards')
    }
  }
  // Use the combat meshes in the viewer. Restore the shared transform before flight.
  function exhibit(kind: H1Role, scale: number, t: number, turn: number, pitch: number) {
    if (!batches[kind]) return false
    root.position.set(240,-352,0)
    root.rotation.set(.27 + pitch, .29 * Math.sin(t * .012) + turn, -.18)
    root.scale.setScalar(scale)
    pose.position.set(0,0,0)
    pose.rotation.set(0,0,0)
    pose.scale.setScalar(1)
    tint.setScalar(1)
    append(kind)
    if (kind === 'eclipse') {
      append('left')
      append('right')
      append('powerL')
      append('powerR')
      for (const d of [-1,1]) {
        pose.position.set(d * 92,-42,0)
        append('socket')
      }
    } else if (kind === 'breaker') {
      pose.position.y = -52
      append('socket')
    } else if (kind === 'relay') {
      for (let i=0; i<3; i++) {
        pose.rotation.z = i * Math.PI * 2 / 3
        append('petal')
      }
    } else if (kind === 'shutter' || kind === 'scribe' || kind === 'chord') {
      pose.scale.x = kind === 'chord' ? 1.55 : 1
      for (const d of [-1,1]) {
        pose.position.x = d * 8 * pose.scale.x
        pose.rotation.z = d > 0 ? 0 : Math.PI
        append(kind === 'shutter' ? 'guard' : 'seal')
      }
    }
    return true
  }
  function begin() {
    root.position.set(0,0,0)
    root.rotation.set(0,0,0)
    root.scale.setScalar(1)
    for (const mesh of Object.values(batches)) mesh.count = 0
  }
  function append(part: Part) {
    let mesh = batches[part]
    if (mesh.count === mesh.instanceMatrix.count) {
      const old = mesh
      mesh = batch(part, old.geometry, old.count * 2)
      mesh.instanceMatrix.array.set(old.instanceMatrix.array)
      mesh.instanceColor!.array.set(old.instanceColor!.array)
      mesh.count = old.count
      root.remove(old)
      old.dispose()
    }
    pose.updateMatrix()
    mesh.setMatrixAt(mesh.count, pose.matrix)
    mesh.setColorAt(mesh.count++, tint)
  }
  function place(e: EntityView, tick: number, alpha: number, entities: readonly EntityView[] = []) {
    const u = e.h1!
    const kind = u.role
    if (!batches[kind]) return false
    const scale = 0.23 + 0.77 * e.trans
    pose.position.set(MathUtils.lerp(e.px, e.x, alpha), -MathUtils.lerp(e.py, e.y, alpha),
      e.band === 'below' ? -40 : 0)
    pose.scale.setScalar(scale)
    pose.rotation.set(0, 0, 0)
    const side = u.origin < 240 ? 1 : -1
    if (kind === 'skim') {
      pose.rotation.z = side * Math.min(.48, Math.abs(e.x - e.px) * .35)
      pose.rotation.y = side * .28
    }
    if (kind === 'crook') pose.rotation.z = side * Math.PI / 2 * MathUtils.clamp((tick - u.warnAt) / 18, 0, 1)
    if (kind === 'mooring') pose.rotation.z = tick * .012
    if (kind === 'glider') {
      // Keep the mirror broad enough to track even at the turn.
      const roll = MathUtils.clamp((tick - u.warnAt) / 48, 0, 1)
      pose.rotation.y = side * Math.sin(roll * Math.PI) * 1.03
      pose.rotation.z = side * (.32 - .64 * roll)
    }
    const light = e.hitFlash ? 2.1 : u.stopped ? .52 : 1
    tint.setScalar(light)
    append(kind)
    if (kind === 'eclipse') {
      for (const d of [-1, 1]) {
        const live = !u.stopped && entities.some(o => o.parent === e.id && o.h1?.side === d)
        tint.setScalar(live ? light : .23)
        append(d < 0 ? 'left' : 'right')
        if (live) append(d < 0 ? 'powerL' : 'powerR')
      }
    }
    if (kind === 'relay') {
      const open = MathUtils.smoothstep(tick - u.warnAt, 0, 18) *
        (1 - MathUtils.smoothstep(tick - u.fireAt, 0, 12))
      const { x, y } = pose.position
      for (let i = 0; i < 3; i++) {
        const angle = i * Math.PI * 2 / 3
        pose.rotation.z = angle
        pose.position.x = x - Math.sin(angle) * open * 5
        pose.position.y = y + Math.cos(angle) * open * 5
        append('petal')
      }
    }
    if ((kind === 'scribe' || kind === 'chord') && u.sealedUntil) {
      const slide = tick < u.sealedUntil ? 0 : 5 + 4 * MathUtils.smoothstep(tick - u.sealedUntil, 0, 7)
      const width = kind === 'chord' ? 1.55 : 1
      pose.scale.x *= width
      const centre = pose.position.x
      for (const d of [-1, 1]) {
        pose.position.x = centre + d * slide * scale * width
        pose.rotation.z = d > 0 ? 0 : Math.PI
        append('seal')
      }
    }
    if (kind === 'shutter') {
      // The central aperture opens on the simulation tick. The two plates
      // finish sliding over the shoulders while the recoil settles.
      const slide = u.stopped ? 10 : tick < u.sealedUntil ? 0 :
        6 + 4 * MathUtils.smoothstep(tick - u.sealedUntil, 0, 7)
      pose.position.x += slide * scale
      append('guard')
      pose.position.x -= 2 * slide * scale
      pose.rotation.z = Math.PI
      append('guard')
    }
    return true
  }
  function finish() {
    for (const mesh of Object.values(batches)) if (mesh.count) uploadInstances(mesh, mesh.instanceColor!)
  }
  return { root, begin, exhibit, place, finish, dispose, shatter }
}

export function stageAssets(canvas: HTMLCanvasElement, renderer: WebGLRenderer, scene: Scene,
  camera: OrthographicCamera, refresh: () => void, downloads: StageDownloads, bindLight?: (root: Group) => void) {
  let flight: AbortController | undefined
  let active: ReturnType<typeof stageFleet> | undefined
  let current: StageId | undefined
  let timing: Record<string, number> = {}
  async function select(stage?: StageId) {
    if (stage === current && flight) return
    current = stage
    flight?.abort()
    flight = undefined
    active?.dispose()
    active = undefined
    canvas.dataset.ice = 'off'
    canvas.dataset.corona = 'off'
    if (!stage) return
    const marks: Record<string, number> = { requested: performance.now() }
    timing = marks
    const request = new AbortController()
    flight = request
    canvas.dataset[stage] = 'loading'
    let next: ReturnType<typeof stageFleet> | undefined
    try {
      const file = await downloads.read(fleetUrl[stage], request.signal, marks)
      const bytes = await file.arrayBuffer()
      marks.downloaded = performance.now()
      const { scene: glb } = await new GLTFLoader().parseAsync(bytes, '')
      marks.parsed = performance.now()
      try {
        if (request.signal.aborted) return
        next = stageFleet(glb, stage)
      } finally {
        glb.traverse(o => {
          if (o instanceof Mesh) {
            o.geometry.dispose()
            for (const m of [o.material].flat()) m.dispose()
          }
        })
      }
      bindLight?.(next.root)
      await renderer.compileAsync(next.root, camera, scene)
      if (request.signal.aborted) return
      scene.add(next.root)
      active = next
      next = undefined
      marks.ready = performance.now()
      canvas.dataset[stage] = 'ready'
      refresh()
    } catch {
      if (!request.signal.aborted) {
        flight = undefined
        marks.failed = performance.now()
        canvas.dataset[stage] = 'fallback'
      }
    } finally {
      next?.dispose()
    }
  }
  return { select, get timing() { return timing }, get fleet() { return active } }
}
