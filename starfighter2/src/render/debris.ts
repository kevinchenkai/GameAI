import {
  Float32BufferAttribute,
  Group,
  Mesh,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  type BufferGeometry,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import asset from '../assets/gunship-debris.glb?url'
import { budgets, type Tier } from '../engine/vfx'

// Each GLB node is a rigid piece with an artist-editable pivot. Merge them once,
// then rotate about those pivots in the vertex shader instead of drawing 24 meshes.
const vertexShader = `
uniform vec4 frame;
attribute vec4 pivot;
attribute vec4 flight;
uniform float time;
uniform float life;
uniform float damage;
uniform float delay;
uniform bool plate;
varying vec3 paint;
varying float alpha;
varying vec2 screenPt;
vec3 turn(vec3 v,vec3 axis,float a) {
  return v*cos(a)+cross(axis,v)*sin(a)+axis*dot(axis,v)*(1.-cos(a));
}
void main(){
  float age=time-(pivot.w<0.?2.:delay+mod(pivot.w,8.));
  float missing=floor(pivot.w/8.);
  // The strut splits on T+2. Already ejected shoulder plates never respawn.
  if(age<0.||(!plate&&missing>0.&&damage>missing)){
    gl_Position=vec4(2.,2.,2.,1.);return;
  }
  float t=age/60.,a=t*flight.w;
  vec3 axis=normalize(vec3(sin(flight.w*6.),.75,cos(flight.w*3.)));
  vec3 point=pivot.xyz+turn(position-pivot.xyz,axis,a)+flight.xyz*t;
  vec3 n=normalize(normalMatrix*turn(normal,axis,a));
  vec3 key=normalize(vec3(-.44,.73,.55));
  float sheen=pow(max(0.,dot(n,normalize(key+vec3(0.,0.,1.)))),10.);
  float rim=pow(1.-abs(n.z),3.);
  vec3 light=color.rgb*(.34+max(0.,dot(n,key))*1.32)+vec3(.23,.24,.48)*(sheen+rim*.56);
  // Catch the blast on the faces turned toward the torn keel, then cool in flight.
  float heat=plate?0.:max(0.,1.-abs(time-delay)/13.);
  vec3 inward=normalize(normalMatrix*(-point+vec3(0.,0.,5.)));
  float hotFace=max(0.,dot(inward,n));
  light+=vec3(.24,.21,.49)*heat*heat*hotFace;
  // The passing wave highlights exposed bevels in sequence, from the hull out.
  float arrival=abs(length(point.xy)-6.5*(time-delay));
  if(!plate) light+=vec3(.13,.21,.44)*max(0.,1.-arrival/22.)*(rim+.32*hotFace);
  paint=min(light+vec3(.115,.046,.2)*exp(-age*.158),vec3(.48,.39,.75));
  // Cool to steel as the flash dies. A passing dart keeps its violet silhouette.
  float luma=dot(paint,vec3(.21,.72,.07));
  paint=mix(paint,vec3(.76,.91,1.12)*luma,smoothstep(2.,18.,age)*.94);
  float progress=time/life;
  alpha=plate?1.-smoothstep(.44,1.,progress):(.95-.43*smoothstep(.13,.30,progress))*(1.-smoothstep(.36,.99,progress));
  gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
  screenPt=frame.xy+(gl_Position.xy/gl_Position.w*vec2(.5,-.5)+.5)*frame.zw;
}`
const fragmentShader = `
uniform vec2 heart;
varying vec2 screenPt;
varying vec3 paint;
varying float alpha;
void main(){
 float coverage=alpha*smoothstep(26.,46.,distance(heart,screenPt));
 if(coverage<.003)discard;
 gl_FragColor=vec4(paint,coverage);
 #include <colorspace_fragment>
}`

export function loadDebris(heart: Vector2, frame: Vector4) {
  return new GLTFLoader().loadAsync(asset).then((gltf) => prepareDebris(gltf.scene, heart, frame))
}

export function prepareDebris(scene: Group, heart: Vector2, frame = new Vector4(0, 0, 480, 720)) {
  scene.rotation.x = Math.PI / 2
  scene.updateMatrixWorld(true)
  function pack(names: string[], plate = false) {
    const ends: number[] = []
    let count = 0
    const parts = names.map((name, i) => {
      const node = scene.getObjectByName(name)
      if (!(node instanceof Mesh) || !node.geometry.attributes.color) throw Error('Missing debris ' + name)
      const g: BufferGeometry = node.geometry.clone().applyMatrix4(node.matrixWorld)
      const c = node.getWorldPosition(new Vector3())
      const sign = c.x < 0 ? -1 : 1
      const a = plate ? sign * (0.23 + i * 0.54) : Math.atan2(c.x, c.y) + Math.sin(13 * i + 3) * 0.42
      const speed = plate ? 85 + i * 23 : 49 + ((31 * i + 17) % 72)
      const spin = sign * (plate ? 5 + i * 2 : 2.4 + ((i * 3.39) % 6.2))
      const velocity = [Math.sin(a) * speed, Math.cos(a) * speed, Math.cos(1.73 * i) * speed * 0.84, spin]
      const lost = name.startsWith('Plate') ? (sign < 0 ? 1 : 2) : 0
      const lag = plate ? 0 : name === 'Strut' ? -1 : lost * 8 + (name.startsWith('Reactor') ? 5 : i % 5)
      const center = [c.x, c.y, c.z, lag]
      const pivots = new Float32Array(g.attributes.position.count * 4),
        flights = new Float32Array(pivots.length)
      for (let j = 0; j < pivots.length; j += 4) {
        pivots.set(center, j)
        flights.set(velocity, j)
      }
      g.setAttribute('pivot', new Float32BufferAttribute(pivots, 4))
      g.setAttribute('flight', new Float32BufferAttribute(flights, 4))
      count += g.index!.count
      ends.push(count)
      return g
    })
    const geometry = mergeGeometries(parts)
    for (const g of parts) g.dispose()
    const uniforms = {
      heart: { value: heart },
      frame: { value: frame },
      time: { value: 0 },
      life: { value: plate ? 32 : 100 },
      damage: { value: 1 },
      delay: { value: 0 },
      plate: { value: plate },
    }
    const material = new ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      vertexColors: true,
    })
    const mesh = new Mesh(geometry, material)
    mesh.name = plate ? 'Casing' : 'Salvage'
    mesh.frustumCulled = false
    mesh.visible = false
    mesh.renderOrder = 1
    function pose(time: number, tier: Tier, delay = 0, damage = 1) {
      mesh.visible = true
      uniforms.time.value = time
      uniforms.damage.value = damage
      uniforms.delay.value = delay
      geometry.setDrawRange(0, ends[(plate ? 3 : budgets[tier].debris) - 1])
    }
    return { mesh, pose, ends, names }
  }
  function variant(b: boolean) {
    return pack([
      'WingL',
      'WingR',
      'ReactorL',
      'ReactorR',
      b ? 'Strut' : 'ForkL',
      b ? 'RamR' : 'ForkR',
      b ? 'RamL' : 'Spine',
      'Bridge',
      'FinL',
      'FinR',
      'Plate2L',
      'Plate2R',
      'Keel',
      'Grille',
      'ThrusterL',
      'ThrusterR',
      'PivotL',
      'PivotR',
      'RibsL',
      'RibsR',
      'Plate1L',
      'Plate1R',
      'Plate3L',
      'Plate3R',
    ])
  }
  const A = variant(false),
    B = variant(true)
  const L = pack(['Plate1L', 'Plate2L', 'Plate3L'], true),
    R = pack(['Plate1R', 'Plate2R', 'Plate3R'], true)
  const meshes = [A.mesh, B.mesh, L.mesh, R.mesh]
  function hide() {
    for (const m of meshes) m.visible = false
  }
  return { A, B, L, R, meshes, hide }
}
