import { isUnit, loadUnits, unitFleet } from './units'
import { createBreakup } from './breakup'
import { previewSettings } from '../engine/vfx'
import {
  HemisphereLight,
  PCFShadowMap,
  Fog,
  BoxGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  OctahedronGeometry,
  Scene,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three'
import { loadGunships, poseGunship, armorTier, commandVariant } from './gunship'
import { animateJets, loadSwift, type SwiftTiming } from './swift'
import { bake, plate, solid } from './parts'
import { swift, drone, dart, gunship } from './ships'
import { hullFinish } from './hull'
import { dockPhase, dockVictory, loadDock } from './dock'
import { createChannel } from './channel'
import type { ModelView } from '../ui/showcase'
import { isFighter, type EntityKind, type EntityView, type SimSnapshot, type Tuning } from '../contract'
import { CATALOG } from '../sim'
import { createOrbit } from './orbit'
import { Departures, observeLayout, measureBleed, unfold } from './bleed'
import { CameraPan, DEPTH, FieldProjection, WIDTH, HEIGHT } from './projection'

function model(kind: EntityKind) {
  if (kind === 'gunship') return gunship()
  if (kind === 'dart') return dart()
  if (kind === 'drone') return drone()
  const g = new Group()
  const size = CATALOG.kinds[kind].visualSize
  if (kind === 'manta' || kind === 'pike' || kind === 'bastion') {
    // Keep the committed heading and the two gun lanes readable even without GLBs.
    if (kind === 'bastion') {
      solid(g, new BoxGeometry(42, 17, 6), 0x626093)
      for (const side of [-1, 1]) {
        solid(g, new BoxGeometry(15, 32, 8), 0xa2a3cd, side * 14, 0, 1)
        solid(g, new BoxGeometry(4, 12, 2), 0xc643ff, side * 14, -8, 6, false)
      }
    } else {
      for (const s of [-1, 1])
        plate(
          g,
          kind === 'manta'
            ? [
                [0, -12],
                [13 * s, -5],
                [23 * s, 10],
                [7 * s, 4],
                [0, 10],
              ]
            : [
                [0, -20],
                [3 * s, -4],
                [12 * s, -12],
                [5 * s, 3],
                [6 * s, 20],
                [0, 10],
              ],
          kind === 'manta' ? 0x999bcf : 0xd888cc,
        )
    }
    solid(g, new BoxGeometry(5, 13, 3), 0x4a306e, 0, -1, 5)
    solid(g, new BoxGeometry(3, 7, 1), 0xce60ff, 0, -3, 7, false)
  } else if (kind === 'turret') {
    // Keep the centre dark so the hollow warning round remains visible over its emitter.
    solid(g, new CylinderGeometry(18, 21, 7, 8), 0x415580).rotation.x = Math.PI / 2
    solid(g, new CylinderGeometry(13, 13, 4, 8), 0x040e20, 0, 0, 5, false).rotation.x = Math.PI / 2
    for (const side of [-1, 1]) {
      solid(g, new BoxGeometry(5, 24, 6), 0xae91e4, side * 17, 0, 5, false)
      solid(g, new BoxGeometry(9, 4, 4), 0x8ca2be, 0, side * 16, 5)
    }
  } else {
    solid(g, new OctahedronGeometry(size * 0.48), kind === 'core' ? 0xd48bff : 0x996aca)
    solid(g, new TorusGeometry(size * 0.55, 1.8, 5, 8), 0xc5a2f2, 0, 0, 0, false)
  }
  return bake(g)
}

export function turretBase() {
  const g = new Group()
  solid(g, new BoxGeometry(145, 30, 11), 0x233754, 86, 0, -12)
  for (const s of [-1, 1]) {
    solid(g, new BoxGeometry(145, 4, 8), 0x425973, 86, s * 16, -6)
    solid(g, new BoxGeometry(80, 1.4, 2), 0x478ca5, 64, s * 13, -4, false)
  }
  for (let j = 0; j < 5; j++) solid(g, new BoxGeometry(6, 21, 8), 0x101f37, 38 + 14 * j, 0, -8)
  solid(g, new CylinderGeometry(30, 34, 11, 8), 0x344966, 0, 0, -9).rotation.x = Math.PI / 2
  solid(g, new TorusGeometry(25, 1.3, 4, 8), 0x5898a5, 0, 0, -2, false)
  return bake(g)
}

const lerp = MathUtils.lerp
export function entityDepth(
  e: Pick<EntityView, 'band' | 'trans' | 'transKind'> & Partial<Pick<EntityView, 'kind'>>,
  layered: boolean,
) {
  if (!layered) return DEPTH.plane
  if (e.transKind === 1) {
    // The outer launch lanes sit above the dock. Starting behind it hides the approach.
    const start = e.kind === 'pike' ? DEPTH.below - 90 : DEPTH.far
    return lerp(start, DEPTH[e.band], e.trans)
  }
  if (e.transKind === 2) return lerp(DEPTH.below, DEPTH.plane, e.trans)
  return DEPTH[e.band]
}

export function canMountSwift(s: SimSnapshot) {
  if (s.status !== 'playing') return false
  const p = s.player
  if (p.invuln % 9 >= 6) return true // Already invisible during hit protection.
  if (p.lockTotal) return false
  return !s.entities.some(
    (e) => (e.harmful || e.kind === 'flak') && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < (180 + e.radius) ** 2,
  )
}

export function createRange(canvas: HTMLCanvasElement, settings = previewSettings(location.search), shared?: WebGLRenderer) {
  const params = new URLSearchParams(location.search)
  const jobs = new Map<string, () => Promise<void>>()
  function register(key: string, disabled: string | undefined, prepare: () => Promise<void>) {
    if (disabled) {
      canvas.dataset[key] = disabled
      return
    }
    const run = async () => {
      canvas.dataset[key] = 'loading'
      try {
        await prepare()
      } catch (reason) {
        canvas.dataset[key] = 'fallback'
        console.warn(key + ' unavailable, using procedural fallback.', reason)
      }
    }
    jobs.set(key, run)
    return run()
  }
  function retryFailed() {
    for (const [key, run] of jobs) if (canvas.dataset[key] === 'fallback') void run()
  }

  let pending: Group | undefined
  let playerAdoptedAt: number | undefined
  let playerTiming: SwiftTiming = {}
  let playerDownload = Promise.resolve()
  // Fetch first. The continuation runs after synchronous scene setup.
  const swiftReady = register('model', params.get('model') === 'legacy' ? 'legacy' : undefined, async () => {
    playerTiming = {}
    const swift = loadSwift(playerTiming)
    playerDownload = swift.downloaded
    const model = await swift.model
    await renderer.compileAsync(model, projection.camera, scene)
    playerTiming.playerReadyMs = Math.round(performance.now())
    canvas.dataset.model = 'queued'
    pending = model
  })
  const renderer = shared ?? new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.shadowMap.enabled = settings.shadows
  renderer.shadowMap.type = PCFShadowMap
  const projection = new FieldProjection()
  const scene = new Scene()
  const fx = settings.enabled ? createBreakup(scene, projection, settings.quality) : undefined
  scene.fog = new Fog(0x13233f, 1120, 2580)
  const hull = hullFinish()
  const orbit = createOrbit(scene, projection, hull.coat)
  const channel = createChannel(scene, projection, hull.coat, hull.flash)
  const key = new DirectionalLight(0xe0edff, 3.1)
  key.target.position.set(0, 710, -850)
  key.position.set(-210, 92, 350)
  key.castShadow = true
  key.shadow.mapSize.set(512, 512)
  Object.assign(key.shadow.camera, { left: -510, right: 510, bottom: -745, top: 745, near: 10, far: 2600 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -0.0004
  const rim = new DirectionalLight(0x52dafa, 2.4)
  rim.position.set(4, 1, -1)
  let player = swift()
  const pods = new Group()
  for (const side of [-1, 1]) {
    solid(pods, new BoxGeometry(6, 19, 4), 0x355c80, side * 22, 1, 3)
    solid(pods, new BoxGeometry(4, 12, 3), 0xabc9df, side * 22, 9, 4)
    solid(pods, new BoxGeometry(2, 14, 2), 0x4ae7ee, side * 22, 11, 6, false)
  }
  const wingGuns = bake(pods)
  scene.add(wingGuns)
  let ships: Awaited<ReturnType<typeof loadGunships>> | undefined
  let incoming: typeof ships
  let command: Group | undefined
  function prepareCommand() {
    const library = incoming ?? ships
    if (library && dock) command = commandVariant(library.B, dock.crown)
  }
  const shipReady = register(
    'gunship',
    params.get('gunship') === 'legacy' ? 'legacy' : undefined,
    async () => {
      const models = await loadGunships()
      const variants = [models.A, models.B]
      if (fx) variants.push(fx.previewWreck(models.A), fx.previewWreck(models.B))
      await Promise.all(variants.map((model) => renderer.compileAsync(model, projection.camera, scene)))
      incoming = models
      prepareCommand()
    },
  )
  const debrisReady = register('debris', fx ? undefined : 'off', async () => {
    if (!fx) return
    if (!fx.debris) await fx.load()
    await renderer.compileAsync(fx.root, projection.camera, scene)
    canvas.dataset.debris = 'blender'
  })
  let dock: Awaited<ReturnType<typeof loadDock>> | undefined
  let victory: number | undefined
  const dockReady = register('dock', params.get('scenery') === 'legacy' ? 'legacy' : undefined, async () => {
    dock = await loadDock(scene, group => renderer.compileAsync(group, projection.camera, scene))
    prepareCommand()
    canvas.dataset.dock = 'ready'
  })
  const mount = turretBase()
  let fleet: ReturnType<typeof unitFleet> | undefined
  let queued: typeof fleet
  const unitReady = register('units', params.get('units') === 'legacy' ? 'legacy' : undefined, async () => {
    const library = await loadUnits()
    // Only keep the mount's structural metal. Its old luminous ring resembled a warning.
    const built = unitFleet(library, (mount.children[0] as Mesh).geometry)
    await renderer.compileAsync(built.root, projection.camera, scene)
    queued = built
  })
  let unitsAdoptedAt: number | undefined
  function adoptModel(flight?: SimSnapshot) {
    if (queued) {
      unitsAdoptedAt = flight?.tick ?? 0
      fleet = queued
      queued = undefined
      scene.add(fleet.root)
      canvas.dataset.units = 'blender'
      if (exhibit && exhibit.name !== 'swift') {
        scene.remove(exhibit)
        exhibit = undefined
      }
    }
    if (incoming && !flight?.entities.some((e) => e.kind === 'gunship')) {
      ships = incoming
      incoming = undefined
      canvas.dataset.gunship = 'gunship-v2'
      if (exhibit?.userData.previewShip) {
        scene.remove(exhibit)
        exhibit = undefined
      }
    }
    if (!pending || (flight && !canMountSwift(flight))) return
    playerAdoptedAt = flight?.tick ?? 0
    if (exhibit?.name === 'swift') {
      scene.remove(exhibit)
      exhibit = undefined
    }
    scene.remove(player)
    player = pending
    pending = undefined
    scene.add(player)
    canvas.dataset.model = 'swift-v2'
  }

  scene.add(key, key.target, rim, new HemisphereLight(0xc8e0ff, 0x6d5993, 1.4), player)
  // Match the live scene's light and shadow defines before preparing the level-four pods.
  const wingReady = renderer.compileAsync(wingGuns, projection.camera, scene).catch((reason) => {
    console.warn('Wing gun warm-up failed. Will compile on first use.', reason)
  })
  const ready = Promise.all([swiftReady, shipReady, debrisReady, unitReady, wingReady, dockReady])
  const strut = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ color: 0x956abc }))
  const struts = new Map<number, Mesh>()
  const axis = new Vector3(0, 1, 0)
  const delta = new Vector3()
  const point = new Vector3()
  const steering = new CameraPan()
  const templates = new Map<EntityKind, Group>()
  function make(kind: EntityKind) {
    if (fleet && isUnit(kind)) return fleet.preview(kind)
    let source = templates.get(kind)
    if (!source) {
      source = model(kind)
      templates.set(kind, source)
      if (kind === 'gunship' && fx) {
        // Only warm the procedural fallback if it actually appears.
        void renderer
          .compileAsync(fx.previewWreck(source), projection.camera, scene)
          .catch((reason) => console.warn('Fallback wreck warm-up failed.', reason))
      }
    }
    return source.clone()
  }
  let exhibit: Group | undefined
  const active = new Map<number, Group>()
  const seen = new Set<number>()
  // Keep the HUD at native scale. Throttle only the battle's multisampled 3D layer.
  let compact = false
  function resize() {
    const ratio = Math.min(devicePixelRatio, compact ? 1.5 : 2)
    renderer.setDrawingBufferSize(canvas.clientWidth, canvas.clientHeight, ratio)
    canvas.dataset.worldDpr = String(ratio)
    projection.setBleed(measureBleed(canvas))
  }
  resize()
  if (!shared) observeLayout(canvas, resize)
  const departures = new Departures()
  function clear() {
    victory = undefined
    adoptModel()
    unitsAdoptedAt = fleet ? 0 : undefined
    playerAdoptedAt = canvas.dataset.model === 'swift-v2' ? 0 : undefined
    fx?.clear()
    departures.clear()
    steering.reset()
    if (exhibit) scene.remove(exhibit)
    exhibit = undefined
    for (const obj of active.values()) scene.remove(obj)
    for (const obj of struts.values()) scene.remove(obj)
    struts.clear()
    active.clear()
  }
  function projectedCore() {
    const anchor = player.getObjectByName('Core') ?? player
    const q = anchor.getWorldPosition(new Vector3()).project(projection.camera)
    return { x: ((1 + q.x) * WIDTH) / 2, y: ((1 - q.y) * HEIGHT) / 2, named: anchor !== player }
  }
  function draw(s: SimSnapshot, t: Readonly<Tuning>, a: number, layered: boolean, view: ModelView | null) {
    const preview = view?.time ?? null
    const trail = s.tick > 0 ? 1 - a : 0
    // A mounted target must retain its anchor even with reduced parallax.
    const offset = preview ?? s.scroll.below - trail * t.scrollBelow

    const p = s.player
    const showcase = preview !== null
    const low = !showcase && settings.enabled && settings.quality.tier === 0
    if (compact !== low) {
      compact = low
      resize()
    }
    const pan = showcase ? 40 * Math.sin(preview * 0.012) : steering.sample(a)
    projection.setView(layered, pan)
    const unit = projection.unit
    const phase = dockPhase(s.levelId, s.tick - trail, victory, showcase)
    orbit(offset, pan, layered, showcase, phase)
    dock?.draw(projection, offset, phase, layered, showcase)
    // Modulate the existing key for the long shadow of the overhead service gates.
    const shade = phase.story && !showcase && layered
      ? (1 - phase.breach) * MathUtils.smoothstep(Math.cos(offset * .0048), .62, 1) : 0
    key.intensity = 3.1 - .64 * shade + .23 * phase.dawn
    rim.color.setRGB(.085 + .26*phase.dawn, .70 + .10*phase.release, .96)
    rim.intensity = 2.4 + .38 * phase.dawn

    if (view) adoptModel()
    else if (queued || incoming || pending) adoptModel(s)
    if (view && exhibit?.name !== view.id) {
      if (exhibit) scene.remove(exhibit)
      if (view.id === 'gunship' || view.id === 'gunshipB') {
        const external = view.id === 'gunshipB'
        exhibit = ships ? ships[external ? 'B' : 'A'].clone() : make('gunship')
        exhibit.userData.previewShip = true
        if (ships) {
          poseGunship(exhibit, 0, 1, 1, false, false, -1)
          const socket = exhibit.getObjectByName('CoreSocket')!
          const gem = make('core')
          if (external) {
            // In the hangar there is no lock marker, so extend the strut to the crystal.
            const support = exhibit.getObjectByName('Strut')!
            support.translateX(5)
            support.scale.x = 1.33
          }
          if (!fleet)
            for (const child of gem.children) if (child instanceof Mesh) child.material.color.setScalar(1)
          gem.position.copy(socket.position)
          exhibit.add(gem)
        }
      } else exhibit = view.id === 'swift' ? player.clone() : make(view.id)
      exhibit.visible = true
      exhibit.name = view.id
      scene.add(exhibit)
    }
    if (view && exhibit) {
      projection.place(
        exhibit.position,
        view.id === 'gunshipB' ? 262 : 240,
        350 + Math.sin(view.time * 0.04) * 4,
        DEPTH.plane,
      )
      exhibit.rotation.set(
        0.26 + view.pitch,
        0.43 * Math.sin(view.time * 0.036),
        -0.42 + 0.13 * Math.cos(view.time * 0.038) + view.turn,
      )
      exhibit.scale.setScalar(unit * view.size)
    }
    projection.place(player.position, lerp(p.px, p.x, a), lerp(p.py, p.y, a), DEPTH.plane)
    player.rotation.y = p.bank * 0.62
    player.rotation.z = -p.bank * 0.1
    player.rotation.x = layered ? 0.21 : 0.04
    // Leave a small size change with height, while keeping the 68-unit silhouette
    // close to 70 screen pixels even on the near edge.
    const distance = player.position.dot(projection.camera.getWorldDirection(delta))
    const apparentScale = layered ? 1.025 + (lerp(p.py, p.y, a) - 400) * 0.00016 : 1.025
    player.scale.setScalar((unit * apparentScale * distance) / DEPTH.plane)
    const jetTime = preview ?? s.tick + a
    animateJets(exhibit ?? player, jetTime)
    player.visible = !showcase && (p.invuln === 0 || p.invuln % 9 < 6)
    wingGuns.visible = player.visible && p.weaponLevel === 4
    if (wingGuns.visible) {
      wingGuns.position.copy(player.position)
      wingGuns.quaternion.copy(player.quaternion)
      wingGuns.scale.copy(player.scale)
    }
    seen.clear()
    fleet?.begin()
    for (const link of struts.values()) link.visible = false
    // Ships and sockets leave together. Search only the corresponding list for each pair.
    const live = s.entities.length
    for (let i = 0; i < live + departures.items.length; i++) {
      const units = i < live ? s.entities : departures.items
      const e = units[i < live ? i : i - live]
      if (e.kind === 'bullet' || e.kind === 'shot' || e.kind === 'flak') continue
      const y = lerp(e.py, e.y, a)
      const size = projection.bleed.top > 0 && (e.kind === 'turret' || e.kind === 'mine') ? unfold(y) : 1
      // Keep existing procedural objects until they leave. Only new IDs enter the GLB batch.
      if (fleet && isUnit(e.kind) && !active.has(e.id) && (e.kind !== 'core' || ships)) {
        projection.place(point, lerp(e.px, e.x, a), y, entityDepth(e, layered))
        fleet.place(e, e.kind, point, projection, s.tick, layered, size)
        continue
      }
      let obj = active.get(e.id)
      if (!obj) {
        if (ships && e.kind === 'gunship') {
          const socket = units.find((o) => o.kind === 'core' && o.parent === e.id)
          const variant = socket && Math.abs(socket.x - e.x) > 48 ? ships.B : ships.A
          obj = (socket?.flagship && command ? command : variant).clone()
        } else obj = make(e.kind)
        if (e.kind === 'turret') {
          const base = mount.clone()
          base.rotation.z = e.x < WIDTH / 2 ? Math.PI : 0
          obj.add(base)
        }
        scene.add(obj)
        active.set(e.id, obj)
      }
      seen.add(e.id)
      projection.place(obj.position, lerp(e.px, e.x, a), y, entityDepth(e, layered))
      if (obj.userData.variant || (ships && e.kind === 'core')) {
        // Camera-aligned mounting plane preserves the 44/80 px socket offset at any altitude.
        const distance = obj.position.dot(projection.camera.getWorldDirection(delta))
        obj.quaternion.copy(projection.camera.quaternion)
        obj.scale.setScalar((unit * distance) / DEPTH.plane)
        if (e.kind === 'core') {
          obj.rotateZ(s.tick * 0.018)
          obj.scale.multiplyScalar(e.targetable ? 1 + 0.04 * Math.sin((s.tick * Math.PI) / 24) : 0.87)
          for (const child of obj.children)
            if (child instanceof Mesh) child.material.color.setScalar(e.targetable ? 1 : 0.23)
        } else {
          const socket = units.find((o) => o.kind === 'core' && o.parent === e.id)
          poseGunship(
            obj,
            s.tick,
            armorTier(e.hp, e.hpMax),
            e.trans,
            layered,
            e.hitFlash > 1,
            (socket?.x ?? e.x) - e.x,
            fx ? e : undefined,
          )
        }
        continue
      }
      const craft = isFighter(e.kind) || e.kind === 'gunship'
      const hull = craft ? (layered ? 1.22 - (e.y - 160) * 0.00053 : 1.1) : 1
      const scale = hull * (layered && e.transKind === 1 ? 0.46 + 0.54 * e.trans : 1)
      obj.scale.setScalar(unit * scale * size * (e.hitFlash > 1 ? 1.045 : 1))
      const pitch = layered && craft ? 0.18 : 0
      obj.rotation.x = layered && e.transKind === 1 ? lerp(-0.9, pitch, e.trans) : pitch
      if (isFighter(e.kind)) obj.rotation.y = layered ? 0.23 * Math.sin(e.id + s.tick * 0.055) : 0
      if (e.kind === 'gunship') obj.rotation.y = layered ? Math.sin(s.tick * 0.029) * 0.12 : 0
      obj.rotation.z =
        e.kind === 'dart'
          ? Math.atan2(e.x - e.px, e.y - e.py)
          : e.kind === 'mine' || e.kind === 'core'
            ? s.tick * 0.018
            : e.dash
              ? Math.atan2(e.dash.vx, e.dash.vy)
              : -e.rot
      if (e.kind === 'core' && e.parent) {
        const parent = units.find((ship) => ship.id === e.parent)
        // While approaching, the unarmed core is behind the deck. Deploy the
        // outrigger when it becomes lockable, so it never ends in empty space.
        if (!parent || e.transKind === 1 || Math.abs(e.x - parent.x) <= 48) continue
        let link = struts.get(e.id)
        if (!link) {
          link = strut.clone()
          scene.add(link)
          struts.set(e.id, link)
        }
        const x = lerp(parent.px, parent.x, a) + Math.sign(e.x - parent.x) * 34
        const y = lerp(parent.py, parent.y, a) + 9
        projection.place(point, x, y, entityDepth(parent, layered))
        delta.subVectors(obj.position, point)
        link.visible = true
        link.position.lerpVectors(point, obj.position, 0.5)
        link.scale.set(4 * unit, delta.length(), 4 * unit)
        link.quaternion.setFromUnitVectors(axis, delta.normalize())
      }
    }
    for (const [id, obj] of active) {
      if (!seen.has(id)) {
        scene.remove(obj)
        active.delete(id)
        const link = struts.get(id)
        if (link) {
          scene.remove(link)
          struts.delete(id)
        }
      }
    }
    fleet?.finish()
    fx?.draw(s, layered, lerp(p.px, p.x, a), lerp(p.py, p.y, a), player)
    channel(offset, layered, showcase, phase, fx?.reflection)
    renderer.render(scene, projection.view)
  }
  return {
    draw,
    resize,
    clear,
    projectedCore,
    retryFailed,
    get playerDownload() { return playerDownload },
    get playerTiming() {
      return playerTiming
    },
    get playerAdoptedAt() {
      return playerAdoptedAt
    },
    get unitsAdoptedAt() {
      return unitsAdoptedAt
    },
    ready,
    advance(s: SimSnapshot, events: readonly import('../contract').SimEvent[]) {
      victory ??= dockVictory(s.levelId, events)
      steering.advance(s.player.x)
      departures.advance(s, events, projection.bleed)
      fx?.step(s, events, active)
    },
    restoreVictory(level: SimSnapshot['levelId'], prefix: readonly import('../contract').SimEvent[]) {
      victory = dockVictory(level, prefix)
    },
    inspection: {
      active,
      renderer,
      camera: projection.camera,
      fx,
      get fleet() {
        return fleet
      },
    },
  }
}
