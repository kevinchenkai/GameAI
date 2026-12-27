import {
  BoxGeometry,
  CylinderGeometry,
  type BufferGeometry,
  BufferAttribute,
  Color,
  DataTexture,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector4,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { DockPhase } from './dock'
import { FieldProjection } from './projection'

// One periodic turbulence map, shared by the planet surface and the distant dust.
// The star channels are sparse so even the dense band stays behind the projectiles.
function clouds() {
  let seed = 119
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const n = 512
  const data = new Uint8Array(n * n * 4)
  const grid = new Float32Array(n * n)
  const values = new Float32Array(n * n)
  for (let step = 64; step >= 1; step /= 2) {
    const count = n / step
    for (let i = 0; i < count * count; i++) grid[i] = random()
    for (let y = 0; y < n; y++) {
      const row = Math.floor(y / step) * count,
        next = (row + count) % (count * count)
      const v = (y % step) / step,
        b = v * v * (3 - 2 * v)
      for (let x = 0; x < n; x++) {
        const col = Math.floor(x / step),
          right = (col + 1) % count
        const u = (x % step) / step,
          a = u * u * (3 - 2 * u)
        const top = grid[row + col] * (1 - a) + grid[row + right] * a
        const bottom = grid[next + col] * (1 - a) + grid[next + right] * a
        values[y * n + x] += ((1 - b) * top + b * bottom - 0.5) * Math.sqrt(step)
      }
    }
  }
  for (let i = 0; i < n * n; i++) {
    data[i * 4] = Math.min(255, Math.max(0, 128 + values[i] * 17))
    data[i * 4 + 1] = random() > 0.997 ? random() * 210 + 45 : 0
    data[i * 4 + 2] = random() * 255
    data[i * 4 + 3] = Math.min(255, Math.max(0, 128 + values[(i + 97117) % (n * n)] * 17))
  }
  const tex = new DataTexture(data, n, n)
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.generateMipmaps = true
  tex.minFilter = LinearMipmapLinearFilter
  tex.magFilter = LinearFilter
  tex.needsUpdate = true
  return tex
}

// Analytic sphere on the far sky, in logical pixels. Sample cloud layers along
// its surface normal, so terrain foreshortens and disappears at the limb.
export function createSky(scene: Scene, frame = new Vector4(0, 0, 480, 720), light = new Vector4()) {
  const drift = new Vector2()
  const material = new ShaderMaterial({
    uniforms: { light: { value: light }, field: { value: clouds() }, drift: { value: drift }, frame: { value: frame } },
    depthTest: true,
    depthWrite: false,
    vertexShader: `uniform vec4 frame;
    varying vec2 p;
    void main(){p=frame.xy+vec2(uv.x,1.-uv.y)*frame.zw;gl_Position=vec4(position.xy,1.,1.);}`,
    fragmentShader: `uniform sampler2D field;
    uniform vec2 drift;
    uniform vec4 light;
    varying vec2 p;
    float noiseAt(vec2 uv){return texture2D(field,uv).r;}
    void main(){
      vec2 sky=(p-drift*vec2(0.4,0.32))/620.;
      float smoke=noiseAt(sky*.72);
      float haze=noiseAt(sky*1.64+smoke*.22);
      float dust=pow(max(0.,smoke*.62+haze*.62-.35),2.);
      vec3 color=vec3(.013,.028,.073)+mix(vec3(.26,.12,.47),vec3(.028,.47,.66),haze)*dust;
      float stars=texture2D(field,sky).g+texture2D(field,sky*1.64+.3).g*.56;
      color+=vec3(.66,.82,1.)*stars;
      // A moving crescent on the right. The sunlit part of the limb stays outside
      // the middle third of the arena even at full lateral camera travel.
      float dawn=light.y, openSky=light.z;
      // As the dock falls away the camera clears the dark side of the planet.
      float scale=277.+160.*dawn+76.*openSky;
      vec2 centre=mix(vec2(562.,147.)+drift, vec2(774.+drift.x+76.*openSky,335.-145.*openSky),dawn);
      vec2 v=(p-centre)/scale;
      float radius=length(v);
      float sun=clamp(dot(v,vec2(-.79,-.61)),0.,1.);
      float h=abs(radius-1.);
      float edge=exp(-h*23.);
      float rimLight=.49+.51*smoothstep(320.,415.,p.x);
      vec3 air=mix(vec3(.11,.26,.94),vec3(.13,.67,1.),sun)*rimLight;
      if(radius<1.){
        vec3 n=vec3(v,sqrt(max(0.,1.-radius*radius)));
        float incidence=dot(n,vec3(-.72,-.60,-.35));
        float day=smoothstep(-.16,.76,incidence);
        // Surface and weather shear at different speeds on the sphere.
        vec2 uv=n.xy*vec2(.87,.73)+n.z*vec2(.32,-.17)+vec2(drift.y*.00048,.57);
        vec2 shape=texture2D(field,uv*1.25).ra;
        float continent=noiseAt(uv+shape*.115);
        float land=smoothstep(.52,.59,continent);
        float coast=1.-smoothstep(.0,.058,abs(continent-.54));
        vec2 flow=uv+vec2(drift.y*.00025,.0);
        vec2 eye=flow-vec2(-.39,.35);
        flow+=vec2(-eye.y,eye.x)*(.12+1.75*exp(-42.*dot(eye,eye)));
        vec2 winds=texture2D(field,flow*vec2(1.2,2.7)).ra;
        vec4 wisps=texture2D(field,flow*vec2(4.8,7.6)+winds*.35);
        float fine=noiseAt(flow*18.+wisps.ra*.22);
        float mist=.37*winds.x+.3*wisps.r+.18*wisps.a+.15*fine;
        float storm=smoothstep(.46,.74,mist);
        vec3 ocean=mix(vec3(.008,.095,.25),vec3(.045,.27,.37),coast);
        vec3 ground=mix(ocean,vec3(.078,.18,.25)+.11*shape.x,land);
        float veil=smoothstep(.0,.6,n.z);
        vec3 weather=mix(ground,vec3(.45,.68,.79)*(.64+.46*fine),storm);
        color=vec3(.009,.021,.062)+weather*(.092+.92*day)*(.78+.22*rimLight);
        // Irregular, fine blue settlements visible only through gaps on the night side.
        color+=vec3(.22,.42,.63)*smoothstep(.80,.98,wisps.b)*coast*veil*(1.-day)*(1.-storm);
        color+=air*(.32*edge+.43*exp(-h*160.)+.13*(1.-veil))*(.25+.75*sun);
      } else {
        color+=air*(.18*exp(-h*9.)+.22*edge+.56*exp(-h*190.))*(.23+.77*sun);
      }
      float limb=exp(-h*50.) + .28*exp(-h*12.);
      float high=1.-smoothstep(15.,365.,p.y);
      float terminator=exp(-abs(v.y+.41)*6.);
      vec3 sunrise=mix(vec3(.07,.16,.27),vec3(.43,.35,.31),terminator);
      color+=high*dawn*(.52+.78*openSky)*limb*sunrise;
      color+=vec3(.02,.046,.065)*dawn*high*(.5+openSky);
      color*=1.-.23*length((p-vec2(240.,360.))/vec2(340.,510.));
      color *= 1.0 - .33 * light.w;
      color += vec3(.023,.008,.035)*dust*(light.x-dawn);
      gl_FragColor=vec4(color,1.);
    }`,
  })
  const sky = new Mesh(new PlaneGeometry(2, 2), material)
  sky.frustumCulled = false
  // Draw the expensive far plane after opaque geometry, with depth rejection under ships and docks.
  sky.renderOrder = 100
  scene.add(sky)
  return drift
}

// Each arc is a pair of static meshes, including all ribs, deck seams and windows.
function brokenRing(coat: (material: MeshStandardMaterial) => void) {
  const plates: BufferGeometry[] = [],
    lights: BufferGeometry[] = []
  const radius = 544
  function segment(
    angle: number,
    offset: number,
    z: number,
    width: number,
    depth: number,
    h: number,
    hex: number,
    lit = false,
  ) {
    add(new BoxGeometry(width, depth, h), angle, offset, z, hex, lit)
  }
  function add(g: BufferGeometry, angle: number, offset: number, z: number, hex: number, lit = false) {
    const colors = new Float32Array(g.attributes.position.count * 3)
    const tint = new Color(hex)
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i)
    g.setAttribute('color', new BufferAttribute(colors, 3))
    g.translate(0, radius + offset, z)
      .rotateZ(angle)
      .translate(0, -radius, 0)
    if (lit) lights.push(g)
    else plates.push(g)
  }
  for (let j = -12; j <= 12; j++) {
    if (j === -2 || j === -1 || j === 7) continue
    const a = j * 0.061
    segment(a, 0, -14, 34, 62, 22, 0x152841)
    // Split the deep underside into alternating cargo bays and window ribbons.
    segment(a, -32, -15, 32, 4, 7, 0x101b32)
    segment(a, -34, -22, 33, 4, 3, 0x384d6c)
    segment(a, -35, -14, j % 4 ? 20 : 8, 1.5, 2, 0x4c779b, true)
    if (j % 2 === 0) segment(a, -34, -11, 5, 8, 27, 0x344b67)
    segment(a, 0, 0, 31, 43, 12, j % 3 ? 0x253852 : 0x344761)
    segment(a, 6, 7, 26, 19, 3, 0x192a41)
    for (const s of [-1, 1]) {
      segment(a, s * 24, 2, 33, 3, 8, 0x38526a)
      segment(a, s * 31, -6, 31, 4, 12, 0x243953)
      segment(a, s * 24, 7, 26, 1.3, 1, 0x3f8896, true)
    }
    for (let k = -1; k <= 1; k++) segment(a + k * 0.012, -9, 7, 3, 8, 1, 0x122035)
    if (j % 3 === 0) {
      segment(a, 2, 10, 16, 55, 9, 0x324962)
      segment(a, -9, 15, 11, 3, 1, 0x869ecc, true)
    } else {
      for (let k = 0; k < 4; k++) segment(a + k * 0.009 - 0.014, 6, 10, 2, 3, 1, 0x5084a2, true)
    }
  }
  // A pressurised transfer hub and two offset photovoltaic wings. Merge
  // their faces into the existing rail and window batches.
  const hub = 0.244
  function drum(r: number, upper: number, z: number, h: number, hex: number) {
    add(new CylinderGeometry(upper, r, h, 12).rotateX(Math.PI / 2), hub, 0, z, hex)
  }
  drum(52, 44, 13, 24, 0x273c57)
  drum(42, 42, 27, 6, 0x506987)
  drum(36, 33, 35, 12, 0x192e48)
  drum(38, 30, 43, 9, 0x476383)
  drum(21, 19, 50, 9, 0x122739)
  drum(14, 11, 57, 7, 0x476080)
  // Radial couplers at the top of the pressure lock, below the antenna.
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    add(new BoxGeometry(6, 10, 5).translate(0, 26, 0).rotateZ(a), hub, 0, 48, 0x213653)
    if (i % 3 === 0) add(new BoxGeometry(3, 7, 1).translate(0, 26, 0).rotateZ(a), hub, 0, 51, 0x6a9aca, true)
  }
  segment(hub, 0, 68, 3, 3, 23, 0x6482a1)
  segment(hub, 0, 77, 19, 3, 4, 0x557492)
  for (const side of [-1, 1]) {
    segment(hub, side * 88, 4, 12, 131, 10, 0x324663)
    segment(hub, side * 77, 10, 6, 109, 3, 0x597593)
    for (const d of [-1, 1]) {
      const angle = hub + d * 0.057
      segment(angle, side * 106, 9, 51, 86, 6, 0x344b69)
      segment(angle, side * 106, 13, 47, 83, 3, 0x101c40)
      for (let k = 0; k < 8; k++) {
        segment(angle, side * (71 + 10 * k), 16, 44, 8, 1, k % 3 ? 0x1b3365 : 0x304a80)
      }
      segment(angle, side * 106, 17, 2, 82, 2, 0x45638b)
      segment(angle, side * 60, 10, 57, 5, 6, 0x4c6880)
    }
    segment(hub, side * 149, 12, 91, 3, 5, 0x375071)
    segment(hub, side * 153, 6, 18, 7, 12, 0x475f78)
    segment(hub, side * 153, 13, 11, 3, 1, 0x8faad0, true)
    for (let k = -2; k <= 2; k++) segment(hub + 0.014 * k, side * 34, 33, 5, 4, 4, 0x5684ac, true)
  }
  const arc = new Group()
  const armor = new MeshStandardMaterial({ vertexColors: true })
  coat(armor)
  arc.add(
    new Mesh(mergeGeometries(plates), armor),
    new Mesh(mergeGeometries(lights), new MeshBasicMaterial({ vertexColors: true })),
  )
  return arc
}

export function createOrbit(
  scene: Scene,
  projection: FieldProjection,
  coat: (material: MeshStandardMaterial) => void,
) {
  const light = new Vector4()
  const sky = createSky(scene, projection.frame, light)
  const arc = brokenRing(coat)
  const rings = [arc, arc.clone()]
  const armor = (arc.children[0] as Mesh<BufferGeometry, MeshStandardMaterial>).material
  scene.add(...rings)
  return (scroll: number, pan: number, layered: boolean, preview: boolean, phase: DockPhase) => {
    const { breach, dawn, release } = phase
    light.set(breach, dawn, release, preview && phase.story ? 1 : 0)
    const dim = preview && phase.story ? .34 : 1 - .42*dawn
    armor.color.setScalar(dim)
    const lamps = arc.children[1] as Mesh<BufferGeometry, MeshBasicMaterial>
    lamps.material.color.setScalar(dim)
    const motion = layered ? pan : 0
    sky.set(motion * 0.14, preview ? 95 : layered ? scroll * 0.058 : 100)
    for (let i = 0; i < 2; i++) {
      const r = rings[i]
      const y = ((scroll * (layered ? 0.53 : 1) + i * 800 + 865) % 1600) - 610
      const unit = projection.unit
      const depth = layered ? 1690 : 1325
      projection.place(r.position, 240 + motion * 0.29 + (i ? -1 : 1) * (release*625 + dawn*155), preview ? (i ? 1080 : 212) : y, depth)
      r.rotation.set(layered ? (i ? 0.13 : 0.26) : 0, layered ? (i ? -0.27 : 0.18) : 0, (i ? -0.48 : 0.39) * (1 + .56*breach))
      r.scale.setScalar(unit * (1.45 + .46*(breach-dawn)))
    }
  }
}
