import {
  AdditiveBlending,
  ConeGeometry,
  FrontSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  MeshBasicMaterial,
  Vector3,
  type Object3D,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import asset from '../assets/swift-v2.glb?url'

// Relative Vite URL includes the content hash in production, including subdirectory deployments.
export type SwiftTiming = {
  playerRequestMs?: number
  playerBytesMs?: number
  playerParsedMs?: number
  playerReadyMs?: number
}
async function downloadSwift(timing: SwiftTiming) {
  // This GLB is self-contained. Start the high-priority transfer before WebGL setup.
  timing.playerRequestMs = Math.round(performance.now())
  const response = await fetch(asset, { priority: 'high' })
  if (!response.ok) throw Error('Swift HTTP ' + response.status)
  const data = await response.arrayBuffer()
  timing.playerBytesMs = Math.round(performance.now())
  return data
}

export function loadSwift(timing: SwiftTiming) {
  const bytes = downloadSwift(timing)
  // Release the bandwidth gate on HTTP/network failure too. The model still
  // rejects normally so each renderer keeps its own procedural fallback.
  const downloaded = bytes.then(() => undefined, () => undefined)
  return { downloaded, model: bytes.then(data => parseSwift(data, timing)) }
}

async function parseSwift(data: ArrayBuffer, timing: SwiftTiming) {
  const gltf = await new GLTFLoader().parseAsync(data, '')
  const model = prepareSwift(gltf.scene)
  timing.playerParsedMs = Math.round(performance.now())
  return model
}

export function prepareSwift(scene: Group) {
  const hull = new Group()
  scene.rotation.x = Math.PI / 2
  hull.add(scene)
  hull.updateMatrixWorld(true)
  function anchor(name: string) {
    const node = scene.getObjectByName(name)
    if (!node) throw Error('Swift is missing ' + name)
    return node.getWorldPosition(new Vector3())
  }
  if (anchor('Core').length() > 0.01 || anchor('Nose').y <= 0) throw Error('Invalid Swift axes')
  scene.traverse((obj) => {
    if (!(obj instanceof Mesh)) return
    obj.castShadow = true
    const m = obj.material
    if (!(m instanceof MeshStandardMaterial)) throw Error('Expected PBR hull')
    m.side = FrontSide
    if (m.name === 'Reactor') {
      m.color.setRGB(0, 0.28, 0.37)
      m.metalness = 0
      m.roughness = 1
      return
    }
    m.onBeforeCompile = (shader) => {
      // Studio reflection strips on the bevels and canopy. Bound the steel highlights
      // below the white hit marker, including at grazing angles.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec3 viewDir = normalize(vViewPosition);
        vec3 reflection = reflect(-viewDir, normal);
        float edge = pow(1.-clamp(dot(viewDir,normal),0.,1.),3.);
        float streak = pow(max(0.,dot(reflection,normalize(vec3(-.65,.41,.69)))),42.);
        float rim = pow(max(0.,dot(reflection,normalize(vec3(.8,.35,.49)))),16.);
        outgoingLight += edge*vec3(.045,.14,.24) + streak*vec3(.46,.65,.78)+rim*vec3(.04,.17,.23);
        if (roughness < .2) {
          float sweep = dot(reflection, normalize(vec3(.66,.1,.8)));
          float band = smoothstep(.56,.58,sweep)-smoothstep(.59,.84,sweep);
          outgoingLight += band * vec3(.03,.15,.28)+vec3(.0,.024,.039);
        }
        outgoingLight = min(outgoingLight,vec3(.48,.62,.73));
        #include <opaque_fragment>`,
      )
    }
  })
  const pieces = ['JetL', 'JetR'].map((name) => {
    const { x, y, z } = anchor(name)
    if (Math.abs(y + 24) > 0.1) throw Error('Invalid exhaust mount')
    return new ConeGeometry(2.6, 1, 12).rotateZ(Math.PI).translate(x, -0.5, z)
  })
  const gas = new Mesh(
    mergeGeometries(pieces),
    new MeshBasicMaterial({
      color: 0x19ebfb,
      transparent: true,
      opacity: 0.56,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  )
  gas.material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying float plumeAge;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nplumeAge = -position.y;',
      )
    shader.fragmentShader =
      'varying float plumeAge;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      diffuseColor.a *= 1.0-smoothstep(.22,1.,plumeAge);
      outgoingLight = mix(vec3(.01,1.0,.93), vec3(.012,.30,1.),plumeAge);
      #include <opaque_fragment>
    `,
      )
  }
  for (const g of pieces) g.dispose()
  gas.name = 'Plumes'
  gas.position.y = -24
  hull.add(gas)
  return hull
}

export function animateJets(hull: Object3D, time: number) {
  const length = 16 + 2 * Math.sin(time * 1.7) + 1.3 * Math.sin(time * 0.69)
  for (const part of hull.children) if (part.name === 'Plumes') part.scale.y = length
}
