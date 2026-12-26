import {
  Color,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Vector3,
  type BufferGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { FIELD_W, isFighter, type EntityKind, type EntityView } from '../contract'
import { uploadInstances } from './instances'
import { DEPTH, type FieldProjection } from './projection'
import asset from '../assets/units-v1.glb?url'
import wings from '../assets/wings-v1.glb?url'

const wingKinds = ['manta', 'pike', 'bastion'] as const
export const unitKinds = ['drone', 'dart', 'turret', 'mine', 'core', ...wingKinds] as const
export type UnitKind = (typeof unitKinds)[number]
export function isUnit(kind: EntityKind): kind is UnitKind {
  return unitKinds.some((k) => k === kind)
}
const nodes = {
  drone: 'Drone',
  dart: 'Dart',
  turret: 'Turret',
  mine: 'Mine',
  core: 'Core',
  manta: 'Manta',
  pike: 'Pike',
  bastion: 'Bastion',
}
type Library = Record<UnitKind, BufferGeometry>
export function readUnits(source: Group, extra: Group) {
  source.add(extra)
  source.rotation.x = Math.PI / 2
  source.updateMatrixWorld(true)
  const library = {} as Library
  for (const kind of unitKinds) {
    const mesh = source.getObjectByName(nodes[kind])
    if (!(mesh instanceof Mesh) || !mesh.geometry.attributes.color || !mesh.geometry.attributes.normal)
      throw Error('Missing unit mesh or attributes: ' + kind)
    library[kind] = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)
  }
  return library
}

export async function loadUnits() {
  const loader = new GLTFLoader()
  const [base, extra] = await Promise.all([loader.loadAsync(asset), loader.loadAsync(wings)])
  return readUnits(base.scene, extra.scene)
}

function alloy(fill = 0, threshold = 0.21) {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.34 })
  // The violet inlay is encoded in the paint. Keep the same single material on all facets.
  m.onBeforeCompile = (shader) => {
    // A cool fill on pale armor and tooth facets, leaving the bore and rail dark.
    shader.uniforms.armorFill = { value: fill }
    shader.uniforms.armorThreshold = { value: threshold }
    shader.fragmentShader =
      'uniform float armorFill, armorThreshold;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float lit = smoothstep(.54,.91,diffuseColor.b)*(1.-smoothstep(.08,.24,diffuseColor.g));
      float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      outgoingLight+=vec3(.12,.09,.19)*edge+lit*vec3(.42,.055,.78);
      // Cool strip reflections sweep the wing bevels as the craft banks.
      if(armorFill==0.){
        vec3 ray=reflect(-normalize(vViewPosition),normal);
        float glint=max(0.,dot(ray,vec3(-.48,.58,.657)));
        float stripe=smoothstep(.73,.85,ray.x)-smoothstep(.85,.95,ray.x);
        outgoingLight+=vec3(.24,.22,.39)*(glint*glint*glint*glint*glint*glint+.52*stripe)
          *smoothstep(.015,.2,diffuseColor.b);
      }
      outgoingLight+=armorFill*vec3(.96,.82,1.35)*smoothstep(.03,armorThreshold,diffuseColor.g);
      outgoingLight=min(outgoingLight,vec3(.56,.49,.91));
      #include <opaque_fragment>`,
      )
  }
  return m
}

// The fixed rail moves with the launcher. Bake it into that batch, except in the hangar.
// Populate from the current snapshot so reusing a slot never inherits another unit's damage.
export function unitFleet(library: Library, support?: BufferGeometry) {
  let turret = library.turret
  let supportTriangles = 0
  if (support) {
    const rail = support.clone().deleteAttribute('uv')
    const paint = rail.attributes.color
    for (let i = 0; i < paint.count; i++)
      paint.setXYZ(i, paint.getX(i) * 0.76, paint.getY(i) * 0.76, paint.getZ(i) * 0.76)
    supportTriangles = rail.attributes.position.count / 3
    const mounted = mergeGeometries([turret.index ? turret.toNonIndexed() : turret, rail])
    if (!mounted) throw Error('Cannot combine turret and rail')
    turret = mounted
  }
  const root = new Group(),
    material = alloy(),
    scratch = new Object3D(),
    tint = new Color(),
    forward = new Vector3()
  const batches = {} as Record<UnitKind, InstancedMesh<BufferGeometry, MeshStandardMaterial>>
  for (const kind of unitKinds) {
    let surface = material
    if (kind === 'pike') surface = alloy(0.18)
    if (kind === 'mine') surface = alloy(0.31, 0.105)
    if (kind === 'turret') surface = alloy(0.23)
    if (kind === 'core') surface = alloy(0.25, 0.13)
    batches[kind] = makeBatch(kind, surface, 16)
  }
  function makeBatch(kind: UnitKind, surface: MeshStandardMaterial, capacity: number) {
    const mesh = new InstancedMesh(kind === 'turret' ? turret : library[kind], surface, capacity)
    mesh.name = kind
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.setColorAt(0, tint)
    mesh.instanceColor!.setUsage(DynamicDrawUsage)
    mesh.count = 0
    root.add(mesh)
    return mesh
  }
  function preview(kind: UnitKind) {
    const group = new Group()
    group.add(new Mesh(library[kind], batches[kind].material))
    return group
  }
  function begin() {
    for (const kind of unitKinds) batches[kind].count = 0
  }
  function append(kind: UnitKind, level: number) {
    let mesh = batches[kind]
    if (mesh.count >= mesh.instanceMatrix.count) {
      // WebGL buffers cannot be resized in place. Preserve the slots already filled this frame.
      const old = mesh
      mesh = batches[kind] = makeBatch(kind, old.material, old.count * 2)
      mesh.instanceMatrix.array.set(old.instanceMatrix.array)
      mesh.instanceColor!.array.set(old.instanceColor!.array)
      mesh.count = old.count
      root.remove(old)
      old.dispose()
    }
    const i = mesh.count++
    scratch.updateMatrix()
    mesh.setMatrixAt(i, scratch.matrix)
    mesh.setColorAt(i, tint.setScalar(level))
  }
  function place(
    e: EntityView,
    kind: UnitKind,
    position: Vector3,
    view: FieldProjection,
    tick: number,
    depth: boolean,
    size = 1,
  ) {
    const { camera, unit } = view
    const distance = position.dot(camera.getWorldDirection(forward))
    const arrival = depth && e.transKind === 1 ? e.trans : 1
    scratch.position.copy(position)
    // The narrow pike would disappear against the dock edge at half scale.
    const shrink = kind === 'pike' ? 0.22 : 0.54
    scratch.scale.setScalar(((unit * distance) / DEPTH.plane) * (1 - shrink * (1 - arrival)) * size)
    scratch.quaternion.copy(camera.quaternion)
    if (isFighter(kind)) {
      if (e.dash) scratch.rotateZ(Math.atan2(e.dash.vx, e.dash.vy))
      if (kind === 'dart') scratch.rotateZ(Math.atan2(e.x - e.px, e.y - e.py))
      if (depth) {
        const siege = kind === 'bastion'
        scratch.rotateX((siege ? -0.16 : -0.28) - (kind === 'pike' ? 0.12 : 0.65) * (1 - arrival))
        scratch.rotateY((siege ? 0.1 : 0.23) * Math.sin(e.id + tick * 0.055))
      }
    } else if (kind === 'core') {
      scratch.rotateZ(0.14 * Math.sin(tick * 0.025))
    } else {
      scratch.rotateX(depth ? (kind === 'mine' ? -0.19 : -0.58) : -0.1)
      if (kind === 'mine') scratch.rotateZ(tick * 0.018 + e.id)
      if (kind === 'turret' && e.x < FIELD_W / 2) scratch.rotateZ(Math.PI)
    }
    const damage = 0.72 + (0.28 * e.hp) / e.hpMax
    const active = kind === 'core' && !e.targetable ? 0.22 : 1
    append(kind, active * (damage + Math.min(e.hitFlash, 4) * 0.33))
  }
  function finish() {
    for (const kind of unitKinds) {
      const mesh = batches[kind]
      mesh.visible = mesh.count > 0
      if (mesh.visible) uploadInstances(mesh, mesh.instanceColor!)
    }
  }
  return { root, preview, begin, place, finish, batches, supportTriangles }
}
