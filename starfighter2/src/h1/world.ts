import {
  AmbientLight,
  BoxGeometry,
  BufferGeometry,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  Scene,
  Shape,
  WebGLRenderer,
  MathUtils,
  InstancedMesh,
  Object3D,
  Color,
} from 'three'
import type { EntityView, H1Role, SimSnapshot, StageId } from '../contract'
import type { Kill } from '../engine/vfx'
import { phases, stageLight } from './lighting'
import { StageDownloads } from './stage-downloads'
import { stageScenery } from './scenery'
import type { ModelView } from '../ui/showcase'
import { stageAssets } from './ice-fleet'
import { loadSwift, animateJets } from '../render/swift'
import { measureBleed, observeLayout } from '../render/bleed'

// Screen-aligned blockouts. Local X points right, Y up; all dimensions in field units.
type Role = H1Role | 'player'
const steel = 0x7082ac,
  dark = 0x222748,
  trim = 0xb7c8e0,
  light = 0xc77bfa
const hull = new Map<string, BufferGeometry>()
const cube = new BoxGeometry()
function model(role: Role) {
  const g = new Group()
  const mats = new Map<number, MeshStandardMaterial>()
  function material(color: number) {
    let m = mats.get(color)
    if (!m) {
      m = new MeshStandardMaterial({ color, roughness: 0.64, metalness: 0.18 })
      if (color === light) m.emissive.setHex(0x631ea0)
      mats.set(color, m)
    }
    return m
  }
  function box(x: number, y: number, z: number, w: number, h: number, color: number, d = 3, parent = g) {
    const m = new Mesh(cube, material(color))
    m.position.set(x, -y, z)
    m.scale.set(w, h, d)
    parent.add(m)
    return m
  }
  function plate(points: number[], color: number, z = 0, depth = 4, parent = g) {
    const key = points.join(',') + '/' + depth
    let shape = hull.get(key)
    if (!shape) {
      const path = new Shape()
      path.moveTo(points[0], -points[1])
      for (let i = 2; i < points.length; i += 2) path.lineTo(points[i], -points[i + 1])
      path.closePath()
      shape = new ExtrudeGeometry(path, { depth, bevelThickness: 1, bevelSize: 0.7, bevelSegments: 1 })
      hull.set(key, shape)
    }
    const m = new Mesh(shape, material(color))
    m.position.z = z
    parent.add(m)
    return m
  }
  const sides = [-1, 1]
  if (role === 'breaker' || role === 'eclipse') {
    const ice = role === 'breaker'
    plate([-43, -27, -21, -44, 21, -44, 43, -27, 34, 12, 0, 31, -34, 12], dark, 0, 9)
    for (const d of sides) {
      const wing = new Group()
      wing.name = 'wing' + d
      wing.scale.x = d
      g.add(wing)
      if (ice) {
        plate([8, -35, 51, -31, 70, -6, 43, 61, 26, 54, 29, 11], steel, 8, 6, wing)
        plate([40, -25, 54, -12, 43, 29, 36, 35], trim, 16, 3, wing)
        box(116, 0, 0, 156, 9, dark, 4, wing)
        box(116, 0, 4, 156, 2, light, 1, wing)
        for (const x of [84,168]) {
          box(x, 10, 3, 54, 16, trim, 4, wing)
          for (const dx of [-24,0,24]) box(x + dx, 20, 6, 6, 20, steel, 3, wing)
        }
        box(24, 20, 9, 5, 20, steel, 3, wing)
        if (d > 0) box(0, 20, 9, 5, 20, steel, 3, wing)
      } else {
        plate([6, -33, 50, -26, 89, 4, 113, 48, 106, 66, 78, 25, 34, 10], steel, 4, 7, wing)
        plate([29, -22, 64, -6, 97, 24, 69, 10, 36, 3], dark, 13, 2, wing)
        plate([60, -4, 85, 8, 106, 43, 80, 17], trim, 15, 2, wing)
        // The independent conduit and emitter can go dark on just one side.
        const conduit = new Group()
        conduit.name = 'power' + d
        wing.add(conduit)
        plate([11, -15, 57, -5, 93, 22, 56, 0, 14, -8], light, 16, 1, conduit)
        box(92, 22, 13, 11, 16, light, 4, conduit)
      }
      for (let k = 0; k < 3; k++) box(14 + k * 7, -31, 16, 4, 9, trim, 2, wing)
    }
    plate([-18, -26, 0, -36, 18, -26, 12, 9, 0, 22, -12, 9], steel, 13, 6)
    plate([-8, -17, 0, -24, 8, -17, 0, 10], dark, 21, 1)
  } else if (role === 'shutter') {
    for (const d of sides) {
      const arm = new Group()
      arm.name = 'arm' + d
      arm.scale.x = d
      g.add(arm)
      plate([3, -7, 25, -12, 27, 7, 21, 13, 20, -2, 5, 5], steel, 0, 3, arm)
      box(24, 9, 4, 5, 12, trim, 3, arm)
    }
    plate([-12, -10, 0, -16, 12, -10, 8, 9, 0, 16, -8, 9], dark, 2)
    box(0, 1, 9, 7, 19, light)
  } else if (role === 'crook') {
    plate([-7, -22, 6, -9, 6, 4, 22, 4, 9, 15, -10, 13], steel)
    box(-3, -2, 6, 6, 29, light)
    box(4, 9, 6, 20, 5, trim)
  } else if (role === 'skim') {
    plate([-21, -13, 1, -6, 12, -13, 6, 10, 0, 16, -5, 3], trim)
    plate([-9, -6, 1, -4, 2, 10], dark, 5)
  } else if (role === 'glider') {
    plate([0, -21, 15, 2, 0, 20, -15, 2], steel)
    plate([0, -16, 11, 1, 0, 12, -3, 0], light, 5)
  } else if (role === 'chord') {
    // Two open arms end at the actual muzzle positions (±36, +16).
    plate([-19, -13, 0, -21, 19, -13, 15, 3, 0, 12, -15, 3], dark)
    plate([-12, -11, 0, -17, 12, -11, 0, 5], trim, 6)
    for (const d of sides) {
      box(d * 25, -7, 2, 22, 6, steel)
      box(d * 36, 1, 3, 7, 26, trim)
      box(d * 36, 12, 6, 5, 8, light)
    }
  } else if (role === 'scribe') {
    plate([-12, -15, 0, -6, 12, -15, 7, 11, 2, 1, -2, 1, -7, 11], trim)
    box(0, 0, 5, 5, 35, light)
  } else if (role === 'mooring' || role === 'relay' || role === 'socket') {
    if (role === 'relay') {
      for (const d of sides) box(d * 15, 1, 4, 5, 21, trim)
      box(0, -14, 4, 19, 6, steel)
    }
    if (role === 'mooring') plate([-18, 0, -9, -16, 9, -16, 18, 0, 9, 16, -9, 16], steel)
    else box(0, 0, 0, 24, 24, steel, 5).rotation.z = role === 'socket' ? Math.PI / 4 : 0
    box(0, 0, 6, 17, 17, dark, 3)
    box(0, 0, 10, 9, 9, light, 2).rotation.z = Math.PI / 4
  } else {
    plate([0, -34, 10, -2, 32, 13, 12, 17, 0, 12, -12, 17, -32, 13, -10, -2], trim)
    box(0, 0, 6, 12, 27, dark)
    for (const d of sides) box(d * 10, 21, 0, 5, 15, 0x37ccdb)
  }
  return g
}

export function createWorld(canvas: HTMLCanvasElement, refresh: () => void, shared?: WebGLRenderer, downloads = new StageDownloads()) {
  const renderer = shared ?? new WebGLRenderer({ canvas, alpha: true, antialias: true })
  const scene = new Scene(),
    camera = new OrthographicCamera(0, 480, 0, -720, 1, 1600)
  camera.position.z = 800
  const sun = new DirectionalLight(0xd3dcff, 2.7)
  sun.position.set(-3, 6, 5)
  const fill = new AmbientLight(0xc0d4ff, 1.55)
  scene.add(sun, fill)
  const light = stageLight(sun, fill)
  let selected: StageId | undefined
  let compact = false
  function resize() {
    const b = measureBleed(canvas)
    renderer.setDrawingBufferSize(canvas.clientWidth, canvas.clientHeight, Math.min(compact ? 1.5 : 2, devicePixelRatio))
    canvas.dataset.worldDpr = String(renderer.getPixelRatio())
    Object.assign(camera, { left: -b.left, right: 480 + b.right, top: b.top, bottom: -720 - b.bottom })
    camera.updateProjectionMatrix()
  }
  if (!shared) observeLayout(canvas, resize)
  resize()
  const swift: Record<string, number> = {}
  let player = model('player')
  scene.add(player)
  const { downloaded: playerDownload, model: swiftModel } = loadSwift(swift)
  void swiftModel
    .then(async (h) => {
      light.bind(h, true)
      await renderer.compileAsync(h, camera, scene)
      swift.ready = performance.now()
      scene.remove(player)
      player = h
      scene.add(h)
      canvas.dataset[shared ? 'stageModel' : 'model'] = 'swift'
      refresh()
    })
    .catch(() => {
      swift.failed = performance.now()
      canvas.dataset[shared ? 'stageModel' : 'model'] = 'fallback'
    })
  const assets = stageAssets(canvas, renderer, scene, camera, refresh, downloads, light.bind)
  const terrain = stageScenery(canvas, renderer, scene, camera, refresh, downloads)
  const ice = new InstancedMesh(cube, new MeshStandardMaterial({ color: 0x182939, roughness: 0.86 }), 42)
  const mirrors = new InstancedMesh(cube, new MeshStandardMaterial({ color: 0x403757, roughness: 0.82 }), 28)
  const dummy = new Object3D()
  ice.frustumCulled = mirrors.frustumCulled = false
  scene.add(ice, mirrors)
  function scenery(t: number, cold: boolean, stage: boolean) {
    const phase = (at: number) => (stage ? MathUtils.smoothstep(t, at - 240, at + 240) : 0)
    const middle = phase(3600),
      exit = phase(7200)
    ice.material.color.setRGB(
      0.009 + exit * 0.012,
      0.022 - middle * 0.012 + exit * 0.022,
      0.041 + exit * 0.024,
    )
    mirrors.material.color.setRGB(
      0.051 - middle * 0.026 + exit * 0.02,
      0.038 - middle * 0.016,
      0.095 - middle * 0.026,
    )
    const radius = 343 - 48 * middle - 44 * exit
    ice.visible = cold
    mirrors.visible = !cold
    const env = cold ? ice : mirrors
    for (let i = 0; i < env.count; i++) {
      const d = i % 2 ? 1 : -1
      if (cold) {
        const k = (i * 19) % 11
        const y = ((i * 79 + t * (0.45 + 0.04 * k)) % 1580) - 390
        dummy.position.set(240 + d * (267 + 21 * Math.sin(0.006 * y + i) + k * 3 + 12 * d), -y, -170 + k)
        dummy.rotation.set(0.42, 0.3 * d, 0.31 * d + 0.07 * Math.cos(i))
        dummy.scale.set(62 + k * 3, 114 + k * 13, 36)
      } else {
        const a = (i * Math.PI) / 14 + 0.00065 * t
        dummy.position.set(240 + Math.cos(a) * radius, -28 + Math.sin(a) * radius, -160)
        dummy.rotation.set(0.4, 0.65 * Math.sin(t * 0.008 + i), a)
        dummy.scale.set(60, Math.min(58, (radius - 32) * 0.2), 5)
      }
      dummy.updateMatrix()
      env.setMatrixAt(i, dummy.matrix)
    }
    env.instanceMatrix.needsUpdate = true
  }
  const pool = new Map<Role, Group[]>()
  const used = new Map<Role, number>()
  function get(role: Role) {
    const n = used.get(role) ?? 0
    used.set(role, n + 1)
    let list = pool.get(role)
    if (!list) {
      list = []
      pool.set(role, list)
    }
    if (!list[n]) {
      const m = model(role)
      scene.add(m)
      list.push(m)
    }
    const g = list[n]
    g.visible = true
    return g
  }
  const lerp = MathUtils.lerp
  function draw(s: SimSnapshot, t: number, cold: boolean, a: number, menu = false, defeated?: Kill, low = false, view?: Pick<ModelView, 'turn' | 'pitch' | 'unit'>) {
    if (compact !== low) {
      compact = low
      resize()
    }
    const stageTime = menu ? 400 + t : Math.max(0, t - 1 + a)
    const defeatedAt = defeated?.tick
    const phase = phases(stageTime, defeatedAt, menu)
    light.update(selected, phase)
    if (terrain.active) {
      ice.visible = mirrors.visible = false
      terrain.active.update(stageTime, defeatedAt, menu, phase)
    } else scenery(t, cold, !menu && (s.levelId === 'ice' || s.levelId === 'corona'))
    for (const list of pool.values()) for (const m of list) m.visible = false
    used.clear()
    const p = s.player
    player.visible = menu || p.invuln % 9 < 6
    if (menu) {
      player.position.set(view ? 240 : 351, view ? -352 : -54, 90)
      player.rotation.set(0.4 + (view?.pitch ?? 0), 0.36 * Math.sin(t * 0.012) + (view?.turn ?? 0), -0.55)
      player.scale.setScalar(view ? 2.95 : 2.14)
    } else {
      player.position.set(lerp(p.px, p.x, a), -lerp(p.py, p.y, a), 90)
      player.rotation.set(0.23, p.bank * 0.57, -p.bank * 0.12)
      player.scale.setScalar(1.04)
    }
    animateJets(player, t)
    const fleet = assets.fleet
    fleet?.begin()
    if (menu && view?.unit && fleet?.exhibit(view.unit[0], view.unit[1], t, view.turn, view.pitch))
      player.visible = false
    if (!menu) for (const e of s.entities) {
      if (!e.h1 || fleet?.place(e, t, a, s.entities)) continue
      pose(get(e.h1.role), e, s, t, a)
    }
    if (defeated && !menu) fleet?.shatter(defeated, stageTime, low)
    fleet?.finish()
    renderer.render(scene, camera)
  }
  function timings() {
    const { playerRequestMs, playerBytesMs, playerParsedMs, ...state } = swift
    return {
      swift: { requested: playerRequestMs, downloaded: playerBytesMs, parsed: playerParsedMs, ...state },
      fleet: assets.timing,
      scenery: terrain.timing,
    }
  }
  function select(fleet?: StageId, environment?: StageId) {
    selected = environment
    void assets.select(fleet)
    void terrain.select(environment)
  }
  return Object.assign(draw, { select, timings, resize, playerDownload })
}

const noGlow = new Color(0x000000)
function pose(m: Group, e: Readonly<EntityView>, s: SimSnapshot, t: number, a: number) {
  const u = e.h1!,
    role = u.role
  const sealed = t < u.sealedUntil
  m.position.set(MathUtils.lerp(e.px, e.x, a), -MathUtils.lerp(e.py, e.y, a), e.band === 'below' ? -40 : 0)
  m.rotation.set(0.08, 0, 0)
  m.scale.setScalar(0.23 + 0.77 * e.trans)
  if (role === 'glider') {
    m.rotation.y = Math.PI * MathUtils.clamp((t - u.warnAt) / 48, 0, 1)
    m.rotation.z = (e.x < 240 ? 1 : -1) * 0.13
  }
  if (role === 'crook')
    m.rotation.z = (((u.origin < 240 ? 1 : -1) * Math.PI) / 2) * MathUtils.clamp((t - u.warnAt) / 18, 0, 1)
  if (role === 'skim') m.rotation.z = (u.origin < 240 ? 1 : -1) * 0.48
  if (role === 'mooring') m.rotation.z = t * 0.012
  if (role === 'shutter')
    for (const d of [-1, 1]) {
      const arm = m.getObjectByName('arm' + d)!
      arm.scale.x = d * (u.stopped ? 0.26 : 0.32 + 0.68 * MathUtils.clamp((t - u.warnAt) / 20, 0, 1))
    }
  if (role === 'eclipse')
    for (const d of [-1, 1]) {
      const live = s.entities.some((o) => o.parent === e.id && o.h1?.side === d)
      m.getObjectByName('power' + d)!.visible = live && !u.stopped
      m.getObjectByName('wing' + d)!.rotation.z = live ? 0 : -0.18 * d
    }
  m.traverse((o) => {
    if (!(o instanceof Mesh)) return
    const mat = o.material as MeshStandardMaterial
    const glow = mat.color.getHex() === light
    if (e.hitFlash > 0) mat.emissive.setHex(0x805497)
    else if (role === 'crook' && glow) mat.emissive.setHex(0x9f63c7)
    else if (glow && !sealed && !u.stopped) mat.emissive.setHex(0x631ea0)
    else mat.emissive.copy(noGlow)
  })
}
