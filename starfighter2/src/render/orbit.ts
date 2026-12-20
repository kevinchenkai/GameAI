import {
  BoxGeometry,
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
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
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
    data[i * 4 + 3] = 255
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
export function createSky(scene: Scene) {
  const drift = new Vector2()
  const material = new ShaderMaterial({
    uniforms: { field: { value: clouds() }, drift: { value: drift } },
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 p;
    void main(){p=vec2(uv.x,1.-uv.y)*vec2(480.,720.);gl_Position=vec4(position.xy,1.,1.);}`,
    fragmentShader: `uniform sampler2D field;
    uniform vec2 drift;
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
      vec2 v=(p-vec2(546.,114.)-drift)/322.;
      float radius=length(v);
      float sun=clamp(dot(v,vec2(-.94,-.34)),0.,1.);
      float edge=exp(-abs(radius-1.)*25.);
      vec3 glow=vec3(.10,.56,1.)*(.25+.75*sun);
      if(radius<1.){
        vec3 normal=vec3(v,sqrt(max(0.,1.-radius*radius)));
        vec2 uv=normal.xy*.68+normal.z*vec2(.19,-.18)+vec2(drift.y*.0007,.57);
        float rock=noiseAt(uv+noiseAt(uv*1.7)*.08);
        float cloud=noiseAt(uv*2.5+rock*.33);
        float fine=noiseAt(uv*9.2+cloud*.3);
        float day=smoothstep(-.17,.82,dot(normal,normalize(vec3(-.92,-.52,-.62))));
        float storm=smoothstep(.52,.8,rock*.42+cloud*.43+fine*.22);
        vec3 albedo=mix(vec3(.026,.13,.28),vec3(.31,.54,.69),storm);
        color=vec3(.012,.027,.067)+albedo*(.08+.76*day);
        color+=pow(smoothstep(.55,.84,fine),5.)*smoothstep(.61,.8,rock)*(1.-day)*vec3(.59,.38,.18);
        color+=glow*(.38*edge+.47*exp(-abs(radius-1.)*135.));
      } else {
        color+=glow*(.31*edge+.44*exp(-abs(radius-1.)*130.));
      }
      color*=1.-.23*length((p-vec2(240.,360.))/vec2(340.,510.));
      gl_FragColor=vec4(color,1.);
    }`,
  })
  const sky = new Mesh(new PlaneGeometry(2, 2), material)
  sky.frustumCulled = false
  sky.renderOrder = -100
  scene.add(sky)
  return drift
}

// Each arc is a pair of static meshes, including all ribs, deck seams and windows.
function brokenRing() {
  const plates: BoxGeometry[] = [],
    lights: BoxGeometry[] = []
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
    const g = new BoxGeometry(width, depth, h)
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
    segment(a, 0, -14, 34, 62, 22, 0x102039)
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
  const arc = new Group()
  arc.add(
    new Mesh(mergeGeometries(plates), new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })),
    new Mesh(mergeGeometries(lights), new MeshBasicMaterial({ vertexColors: true })),
  )
  return arc
}

export function createOrbit(scene: Scene, projection: FieldProjection) {
  const sky = createSky(scene)
  const arc = brokenRing()
  const rings = [arc, arc.clone()]
  scene.add(...rings)
  return (scroll: number, pan: number, layered: boolean, preview: boolean) => {
    const motion = layered ? pan : 0
    sky.set(motion * 0.09, preview ? 92 : layered ? scroll * 0.045 : 100)
    for (let i = 0; i < 2; i++) {
      const r = rings[i]
      const y = ((scroll * (layered ? 0.53 : 1) + i * 800 + 865) % 1600) - 610
      const unit = projection.unit
      const depth = layered ? 1690 : 1325
      projection.place(r.position, 240 + motion * 0.13, preview ? (i ? 1080 : 266) : y, depth)
      r.rotation.set(layered ? -0.22 : 0, layered ? 0.24 : 0, i ? -0.39 : 0.39)
      r.scale.setScalar(unit * 1.45)
    }
  }
}
