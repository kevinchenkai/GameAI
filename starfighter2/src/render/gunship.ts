import type { EntityView } from '../contract'
import { chargeLevel, ceased } from './weapon'
import {
  Group,
  Mesh,
  MeshStandardMaterial,
  MeshBasicMaterial,
  BoxGeometry,
  Vector3,
  MathUtils,
  Object3D,
  type BufferGeometry,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import asset from '../assets/gunship-v2.glb?url'

export function armorTier(hp: number, max: number) {
  return hp * 3 <= max ? 3 : hp * 3 <= 2 * max ? 2 : 1
}

export function loadGunships() {
  return new GLTFLoader().loadAsync(asset).then((gltf) => prepareGunships(gltf.scene))
}

// Insert the command deck before all removable plates, sharing the armour shader
// and the same four draws as the external-core escort. Never mutate that escort.
export function commandVariant(escort: Group, crown: Mesh) {
  const model = escort.clone()
  const armor = model.getObjectByName('Armor') as Mesh<BufferGeometry>
  const base = armor.geometry
  const extra = crown.geometry.index!.count
  const merged = mergeGeometries([crown.geometry, base])
  merged.userData.ends = base.userData.ends.map((count: number) => count + extra)
  armor.geometry = merged
  return model
}

export function prepareGunships(scene: Group) {
  scene.rotation.x = Math.PI / 2
  scene.updateMatrixWorld(true)
  function part(name: string) {
    const obj = scene.getObjectByName(name)
    if (!obj) throw Error('Gunship missing ' + name)
    return obj
  }
  function geometry(name: string): BufferGeometry {
    const obj = part(name)
    if (!(obj instanceof Mesh)) throw Error('Gunship missing mesh ' + name)
    return obj.geometry.clone().applyMatrix4(obj.matrixWorld)
  }
  const hull = new MeshStandardMaterial({ vertexColors: true, metalness: 0.32, roughness: 0.39 })
  hull.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 eye = normalize(vViewPosition);
      vec3 reflected = reflect(-eye,normal);
      float glint = pow(max(0.,dot(reflected,normalize(vec3(-.5,.46,.72)))),35.);
      float fresnel = pow(1.-clamp(dot(normal,eye),0.,1.),3.);
      outgoingLight += glint * vec3(.28,.25,.36) + fresnel * vec3(.12,.085,.18);
      outgoingLight = min(outgoingLight,vec3(.43,.4,.54));
      outgoingLight.r=max(outgoingLight.r, .72*min(outgoingLight.g,outgoingLight.b));
      #include <opaque_fragment>`,
    )
  }
  const light = new MeshBasicMaterial({ vertexColors: true })
  const citadel = geometry('Citadel')
  const left = geometry('ShieldL'),
    right = geometry('ShieldR')
  const lights = mergeGeometries([geometry('Conduit'), geometry('Engine')])
  function variant(external: boolean) {
    const root = new Group()
    const deck = new Group()
    deck.name = 'Deck'
    root.add(deck)
    function plate(name: string, geo: BufferGeometry, material: MeshBasicMaterial | MeshStandardMaterial) {
      const obj = new Mesh(geo, material)
      obj.name = name
      obj.castShadow = true
      deck.add(obj)
    }
    // One armored draw. Discard trailing index ranges as the two plates break.
    // M0 only displays one ship at a time, including the hangar.
    const armor = mergeGeometries([citadel, geometry(external ? 'Ram' : 'Fork'), right, left])
    const full = armor.index!.count
    armor.userData.ends = [full, full - left.index!.count, full - left.index!.count - right.index!.count]
    plate('Armor', armor, hull)
    plate('Power', lights, light)
    // The locator frame follows the simulated centre. Only the physical deck banks.
    for (const name of ['CoreSocket', 'Muzzle', 'EngineL', 'EngineR', 'StrutRoot']) {
      const mount = new Object3D()
      mount.name = name
      part(name).getWorldPosition(mount.position)
      if (name.startsWith('Engine')) deck.add(mount)
      else root.add(mount)
    }
    const socket = root.getObjectByName('CoreSocket')!
    const start = root.getObjectByName('StrutRoot')!.position
    if (
      socket.position.distanceTo(new Vector3(0, -44, 0)) > 0.01 ||
      start.distanceTo(new Vector3(-34, -9, 0)) > 0.01 ||
      root.getObjectByName('Muzzle')!.position.distanceTo(new Vector3(0, -40, 0)) > 0.01
    )
      throw Error('Invalid weapon mounts')
    if (external) {
      socket.position.set(-80, -40, 0)
      const span = socket.position.clone().sub(start)
      const length = span.length() - 25
      const strut = new Mesh(new BoxGeometry(length, 4.6, 2), new MeshBasicMaterial({ color: 0x735193 }))
      strut.name = 'Strut'
      strut.rotation.z = Math.atan2(span.y, span.x)
      strut.position.copy(start).addScaledVector(span.normalize(), length / 2)
      // A narrow travelling chevron points back to the ship.
      const pulse = new Mesh(new BoxGeometry(5, 1.8, 1), new MeshBasicMaterial({ color: 0xb186db }))
      pulse.name = 'Flow'
      pulse.position.z = 1.2
      strut.add(pulse)
      root.add(strut)
    }
    root.userData.variant = external ? 'B' : 'A'
    return root
  }
  return { A: variant(false), B: variant(true) }
}

export function poseGunship(
  root: Group,
  tick: number,
  tier: number,
  trans: number,
  layered: boolean,
  hit: boolean,
  side: number,
  state?: EntityView,
) {
  const deck = root.getObjectByName('Deck')!
  const arrival = layered ? trans : 1
  deck.scale.setScalar(0.46 + 0.54 * arrival)
  deck.rotation.set(
    layered ? MathUtils.lerp(-0.9, -0.18, arrival) : 0,
    layered ? Math.sin(tick * 0.029) * 0.12 : 0,
    0,
  )
  const armor = root.getObjectByName('Armor') as Mesh<BufferGeometry, MeshStandardMaterial>
  armor.geometry.setDrawRange(0, armor.geometry.userData.ends[tier - 1])
  armor.material.emissive.setHex(hit ? 0x25202e : 0)
  const power = root.getObjectByName('Power') as Mesh<BufferGeometry, MeshBasicMaterial>
  const idle = tier === 3 ? 0.48 + 0.22 * Math.sin(tick * 0.73) : 0.66
  const q = state ? chargeLevel(state.fireIn) : 0
  const off = state && ceased(state)
  // The deck lights are blue-steel under load. Saturated violet belongs to the socket.
  if (off) power.material.color.setScalar(0.08)
  else power.material.color.setRGB(idle + 0.53 * q, idle + 1.94 * q, idle + 0.85 * q)
  const strut = root.getObjectByName('Strut')
  if (strut) {
    root.scale.x = Math.abs(root.scale.x) * (side > 0 ? -1 : 1)
    strut.visible = trans === 1
    strut.children[0].visible = !off
    strut.children[0].position.x = (0.5 - (q ? (q * 3) % 1 : (tick % 36) / 36)) * 24
  }
}
