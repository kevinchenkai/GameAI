import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
} from 'three'
import { bake, plate, solid } from './parts'

// Cross sections in tail-to-nose order. A taper on each axis keeps the
// silhouette curved when the craft rolls, especially around the canopy.
type Section = [y: number, halfWidth: number, centerZ: number, halfHeight: number]
function loft(ship: Group, sections: Section[], color: number, x = 0, sides = 12) {
  const points: number[] = [],
    uv: number[] = [],
    tri: number[] = []
  sections.forEach(([y, rx, z, rz], i) => {
    for (let k = 0; k < sides; k++) {
      const a = (2 * Math.PI * k) / sides
      points.push(x + rx * Math.cos(a), y, z + rz * Math.sin(a))
      uv.push(k / sides, i / (sections.length - 1))
      const p = i * sides + k,
        q = i * sides + ((k + 1) % sides)
      if (i) tri.push(p - sides, p, q, q, q - sides, p - sides)
    }
  })
  const last = points.length / 3 - sides
  for (let k = 1; k < sides - 1; k++) tri.push(0, k, k + 1, last, last + k + 1, last + k)
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(points, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(tri)
  g.computeVertexNormals()
  return solid(ship, g, color)
}

function wing(g: Group, s: number, points: number[][], color: number, z: number, depth = 1) {
  return plate(
    g,
    points.map(([x, y]) => [s * x, y]),
    color,
    z,
    depth,
  )
}
function strip(
  g: Group,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  color: number,
  lit = true,
) {
  return solid(g, new BoxGeometry(w, d, h), color, x, y, z, lit)
}
function nozzle(g: Group, x: number, y: number, z: number, r: number, color: number, dir = 1) {
  for (const [dist, size, length, tint] of [
    [0, 1.15, 1.8, 0x455674],
    [1.25, 1.04, 1.45, 0x101d32],
    [2.3, 0.9, 0.6, 0x8db2c4],
  ]) {
    solid(g, new CylinderGeometry(size * r, size * r, length, 12), tint, x, y - dist * dir, z)
  }
  solid(g, new CylinderGeometry(r * 0.78, r * 0.78, 0.6, 12), color, x, y - 2.75 * dir, z, false)
  solid(
    g,
    new ConeGeometry(0.74 * r, 4.4 * r, 10),
    color,
    x,
    y - dir * (2.8 + 2.2 * r),
    z,
    false,
  ).rotation.z = dir === 1 ? Math.PI : 0
  solid(
    g,
    new ConeGeometry(0.55 * r, 2.7 * r, 8),
    0x2febf4,
    x,
    y - dir * (2.8 + 1.35 * r),
    z + 0.23 * r,
    false,
  ).rotation.z = dir === 1 ? Math.PI : 0
}

function finish(g: Group) {
  const hull = bake(g, true)
  for (const m of hull.children) {
    if (!(m instanceof Mesh) || !(m.material instanceof MeshStandardMaterial)) continue
    m.castShadow = true
    // A blue reflected edge and a narrow moving key highlight on curved skins.
    m.material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec3 eye=normalize(vViewPosition);
        vec3 spec=reflect(-eye,normal);
        float edge=pow(1.-clamp(dot(normal,eye),0.,1.),3.);
        float stripLight=pow(max(0.,dot(spec,normalize(vec3(-.75,.44,.49)))),32.);
        outgoingLight+=vec3(.07,.17,.31)*edge+vec3(.26,.37,.5)*stripLight;
        outgoingLight=min(outgoingLight,vec3(.48,.62,.73));
        #include <opaque_fragment>`,
      )
    }
  }
  return hull
}

function plume(color: string) {
  const image = document.createElement('canvas')
  image.width = image.height = 64
  const ctx = image.getContext('2d')!
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, '#24edff')
  g.addColorStop(0.27, color + 'a0')
  g.addColorStop(1, color + '00')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  return new SpriteMaterial({
    map: new CanvasTexture(image),
    blending: AdditiveBlending,
    depthWrite: false,
    opacity: 0.48,
  })
}

export function swift() {
  const g = new Group()
  const silver = 0xe6f5ff,
    alloy = 0x8caac4,
    graphite = 0x19314e,
    teal = 0x00c6c5
  for (const s of [-1, 1]) {
    const x = 12 * s
    // Broken delta planform, exposed dark spar and separate outboard aileron.
    wing(
      g,
      s,
      [
        [3, 20],
        [14, 8],
        [33, -12],
        [32, -23],
        [24, -20],
        [17, -14],
        [6, -17],
      ],
      graphite,
      -1,
      1.7,
    )
    wing(
      g,
      s,
      [
        [5, 20],
        [16, 4],
        [32, -12],
        [31, -19],
        [19, -13],
        [8, -9],
      ],
      silver,
      1,
      1.3,
    )
    wing(
      g,
      s,
      [
        [12, 8],
        [25, -7],
        [17, -10],
        [10, -3],
      ],
      alloy,
      2.4,
      0.65,
    )
    wing(
      g,
      s,
      [
        [18, -12],
        [30, -19],
        [31, -22],
        [22, -18],
      ],
      0x506984,
      0.5,
      0.7,
    )
    wing(
      g,
      s,
      [
        [20, -2],
        [24, -6],
        [22, -14],
        [19, -12],
      ],
      teal,
      2.4,
      0.5,
    )
    wing(
      g,
      s,
      [
        [27, -9],
        [30, -12],
        [28, -17],
        [26, -16],
      ],
      graphite,
      2.3,
      0.6,
    )
    loft(
      g,
      [
        [-22, 1, 0.5, 1],
        [-14, 1.7, 1, 1.5],
        [-7, 1, 1, 1],
        [-4, 0.15, 1, 0.12],
      ],
      0x334760,
      31 * s,
      8,
    )
    strip(g, 32 * s, -14, 2.5, 1.3, 8, 1, 0x31fffa, false)
    strip(g, 29.5 * s, -17, 2, 1, 2, 1, 0x5284af, false)
    // Twin nacelles, intakes, heat exchanger ribs and outward-canted fins.
    loft(
      g,
      [
        [-22, 3.2, 3, 3],
        [-13, 4.6, 3, 4.5],
        [2, 4.3, 3, 4],
        [9, 2.2, 2, 2.8],
        [14, 0.5, 2, 0.4],
      ],
      graphite,
      x,
    )
    loft(
      g,
      [
        [-17, 3, 5, 1.2],
        [-12, 4, 5, 3.4],
        [0, 3.6, 5, 3.3],
        [8, 1.2, 4, 1.2],
      ],
      0xb6cfe2,
      x,
    )
    strip(g, x, -6, 8.2, 5.1, 8, 0.65, 0x142a44)
    for (let k = 0; k < 4; k++) strip(g, x, -3 - k * 1.9, 8.65, 4.6, 0.75, 0.5, k === 0 ? teal : 0x759ab6)
    const fin = plate(
      g,
      [
        [0, 0],
        [5, -6],
        [8, -15],
        [3, -12],
        [0, -8],
      ],
      0xe1f3ff,
      0,
      0.75,
    )
    fin.position.set(15 * s, -7, 4)
    fin.rotation.y = s === 1 ? -1.09 : Math.PI + 1.09
    const finTip = plate(
      g,
      [
        [5.4, -8],
        [6.8, -12],
        [5.3, -11],
        [4.4, -8],
      ],
      teal,
      0,
      0.4,
    )
    finTip.position.copy(fin.position)
    finTip.rotation.copy(fin.rotation)
    finTip.translateZ(s === 1 ? 1 : -1)
    nozzle(g, x, -20, 3, 3.35, 0x19d8ff)
    solid(g, new CylinderGeometry(0.85, 1.3, 17, 8), 0x2c465f, s * 7.4, 14, 3)
    strip(g, s * 7.4, 21, 3.3, 1.8, 3, 1.8, 0x94afbd)
    strip(g, s * 7.4, 23, 3.4, 1.2, 1.2, 1.1, 0x32eaff, false)
    wing(
      g,
      s,
      [
        [3, 4],
        [9, -9],
        [7, -23],
        [2, -16],
      ],
      silver,
      5.5,
      1.5,
    )
    wing(
      g,
      s,
      [
        [6, -5],
        [7, -9],
        [6, -17],
        [5, -13],
      ],
      0x496885,
      7.5,
      0.3,
    )
  }
  loft(
    g,
    [
      [-22, 3, 4, 2.5],
      [-9, 8, 4, 5],
      [3, 8.4, 5, 5.6],
      [16, 6.5, 5, 4.5],
      [32, 2.3, 3, 2],
      [43, 0.09, 2, 0.1],
    ],
    silver,
    0,
    14,
  )
  loft(
    g,
    [
      [-4, 2, 9, 1],
      [2, 5.1, 9, 3.3],
      [10, 5.3, 9, 4.4],
      [17, 3.7, 8, 3.2],
      [23, 0.2, 7, 0.2],
    ],
    graphite,
  )
  loft(
    g,
    [
      [-1, 1.7, 10, 0.7],
      [4, 4.25, 10, 3.3],
      [10, 4.35, 10, 4.4],
      [17, 2.8, 9, 2.7],
      [21, 0.1, 8, 0.1],
    ],
    0x155579,
    0,
    20,
  )
  loft(
    g,
    [
      [7, 0.28, 14, 0.12],
      [11, 0.55, 14, 0.45],
      [17, 0.18, 11.6, 0.15],
    ],
    0x7bcfe9,
    -1.3,
    8,
  )
  strip(g, 0, -10, 9.1, 4, 10, 1, graphite)
  strip(g, 0, -10, 9.8, 1.65, 8, 0.5, 0x3affed, false)
  const hull = finish(g),
    gas = plume('#00cfff')
  for (const s of [-1, 1]) {
    const light = new Sprite(gas)
    light.name = 'Plumes'
    light.position.set(12 * s, -27, 5)
    light.scale.set(14, 19, 1)
    hull.add(light)
  }
  return hull
}

// Inverted fork wings, twin violet thrusters and a separate armored sensor head.
export function drone() {
  const g = new Group()
  for (const s of [-1, 1]) {
    wing(
      g,
      s,
      [
        [2, 3],
        [10, 11],
        [19, 12],
        [14, -7],
        [9, -15],
        [7, -4],
      ],
      0x522841,
      -1,
      3,
    )
    wing(
      g,
      s,
      [
        [6, 4],
        [14, 11],
        [18, 10],
        [12, -8],
        [9, -6],
      ],
      0xa95696,
      2,
      1.6,
    )
    wing(
      g,
      s,
      [
        [12, 6],
        [17, 9],
        [14, 1],
      ],
      0xbb96ea,
      4,
      0.45,
    )
    wing(
      g,
      s,
      [
        [9, -10],
        [12, -8],
        [10, -16],
      ],
      0xd0a1b1,
      1.5,
      0.45,
    )
    wing(
      g,
      s,
      [
        [5, 4],
        [10, 9],
        [8, -4],
        [6, -6],
      ],
      0x9b3155,
      3,
      1,
    )
    loft(
      g,
      [
        [-8, 0.35, 3, 0.5],
        [1, 2.3, 4, 1.6],
        [9, 2.1, 4, 1.6],
      ],
      0x40263e,
      s * 9,
      8,
    )
    for (let k = 0; k < 3; k++) strip(g, s * 9, 3 + k * 1.7, 5.6, 3.3, 0.63, 0.38, 0xc08186)
    strip(g, s * 9, 9, 4, 4.4, 2, 3.6, 0x36253f)
    strip(g, s * 9, 10, 4, 3.6, 1, 3.1, 0xe976d4, false)
    strip(g, s * 6, 0, 3, 1.3, 10, 1, 0x96637b)
    for (let k = 0; k < 3; k++)
      strip(g, s * (15.3 - 0.45 * k), 1.5 - k * 1.6, 4.4, 1, 0.63, 0.5, 0xd795e9, false)
    solid(g, new CylinderGeometry(0.85, 0.55, 5, 7), 0xb5a3b9, 9.7 * s, -13, 1)
    strip(g, 9.7 * s, -15.5, 1, 1.4, 1, 1.4, 0xc886f1, false)
    solid(g, new ConeGeometry(1.7, 7, 6), 0xee8ce8, 9 * s, 13, 2, false)
    strip(g, 10 * s, -5, 4, 1.6, 6, 1, 0xee84df, false)
  }
  loft(
    g,
    [
      [-14, 0.2, 1, 0.3],
      [-4, 6, 2, 4],
      [3, 6.4, 2, 5],
      [9, 3, 1, 2],
    ],
    0x793759,
    0,
    8,
  )
  strip(g, 0, -3, 6, 10, 4, 2, 0x251c36)
  strip(g, 0, -3, 7.3, 7, 1.65, 0.8, 0xcf70d8, false)
  solid(g, new TorusGeometry(3.15, 0.65, 6, 16), 0xc2a4b4, 0, -3, 7.5)
  solid(g, new TorusGeometry(2.25, 0.58, 6, 16), 0x452b44, 0, -3, 7.8)
  solid(g, new SphereGeometry(1.86, 12, 8), 0xeb76ce, 0, -3, 7.8, false)
  solid(g, new SphereGeometry(0.92, 8, 6), 0xffb5ef, 0, -3, 9.2, false)
  for (let j = 0; j < 3; j++) strip(g, 0, 2.6 + j * 1.5, 6.8 - j * 0.44, 6 - j, 0.58, 0.6, 0x361f3d)
  return finish(g)
}

export function dart() {
  const g = new Group()
  for (const s of [-1, 1]) {
    wing(
      g,
      s,
      [
        [1, -13],
        [15, 10],
        [16, 16],
        [6, 10],
        [3, 6],
      ],
      0x6842a8,
      0,
      1,
    )
    wing(
      g,
      s,
      [
        [2, -9],
        [14, 11],
        [6, 7],
      ],
      0x9b86e8,
      1.7,
      0.8,
    )
    wing(
      g,
      s,
      [
        [10, 5],
        [14.5, 11],
        [15, 14],
        [11, 11],
      ],
      0x623551,
      2,
      0.85,
    )
    wing(
      g,
      s,
      [
        [10.5, 6],
        [12.5, 9],
        [11.6, 9],
      ],
      0xb7befc,
      3,
      0.32,
    )
    wing(
      g,
      s,
      [
        [2, -10],
        [6, -4],
        [7, 4],
        [3, 2],
      ],
      0x7c50bf,
      2,
      0.68,
    )
    loft(
      g,
      [
        [-6, 0.4, 2, 0.5],
        [0, 2.25, 3, 2],
        [6, 2.55, 3, 2.6],
        [11, 1.8, 3, 2],
      ],
      0x4b354b,
      s * 6,
      8,
    )
    loft(
      g,
      [
        [-3, 0.25, 4, 0.5],
        [0, 1.6, 4, 1.3],
        [3, 2.1, 4, 2.4],
        [7, 1.7, 4, 2],
      ],
      0xb984fb,
      s * 6,
      10,
    )
    solid(g, new CylinderGeometry(2.25, 2.6, 2, 8), 0xa1acb5, s * 6, 8, 3)
    for (let k = 0; k < 3; k++) strip(g, s * 6, 3 + k * 1.65, 6.4 - k * 0.15, 2.45, 0.65, 0.65, 0x4c2b39)
    for (let k = 0; k < 2; k++) strip(g, s * 6, 9 + k * 1.7, 3, 4, 1.3, 4, 0x512b37)
    strip(g, 3 * s, -7, 3.8, 0.88, 7, 1, 0xd5bbfa)
    strip(g, s * 6, 10, 4, 3, 2, 1, 0xc198fe, false)
    solid(g, new ConeGeometry(1.7, 15, 8), 0xcb79eb, 6 * s, 18, 2, false)
    solid(g, new ConeGeometry(0.95, 9, 6), 0xc9a6ff, 6 * s, 15, 3, false)
  }
  loft(
    g,
    [
      [-22, 0.1, 2, 0.1],
      [-7, 4.2, 2, 3],
      [1, 4.8, 2, 4],
      [10, 2.4, 1, 2],
    ],
    0x967df7,
    0,
    8,
  )
  loft(
    g,
    [
      [-11, 0.1, 4, 0.1],
      [-3, 2.7, 5, 2.6],
      [3, 1.7, 4, 1],
    ],
    0x462846,
  )
  strip(g, 0, -5, 7, 1.6, 4, 0.8, 0xe3bbff, false)
  for (let k = 0; k < 3; k++) strip(g, 0, 2 + k * 2, 6 - k * 0.45, 4 - k, 0.9, 0.8, 0x544882)
  strip(g, 0, -14, 4, 0.72, 5, 0.55, 0x563c86)
  return finish(g)
}

export function gunship() {
  const g = new Group()
  const ink = 0x281f3d,
    violet = 0x865fa4,
    edge = 0xc69ac9,
    armor = 0x61447f
  for (const s of [-1, 1]) {
    // Heavy thrust blocks connected to the bridge by paired recessed spars.
    strip(g, s * 27, 0, 3, 29, 55, 16, ink)
    for (const y of [-15, 18]) strip(g, s * 25, y, 10, 26, 5, 8, 0x7e7994)
    wing(
      g,
      s,
      [
        [19, 30],
        [51, 48],
        [74, 19],
        [69, -16],
        [42, -41],
        [19, -21],
      ],
      ink,
      -4,
      14,
    )
    wing(
      g,
      s,
      [
        [22, 29],
        [51, 46],
        [72, 17],
        [64, -6],
        [52, -13],
        [27, -9],
      ],
      armor,
      10,
      7,
    )
    wing(
      g,
      s,
      [
        [20, 28],
        [52, 44],
        [61, 30],
        [47, 14],
        [25, 13],
      ],
      violet,
      17,
      4,
    )
    wing(
      g,
      s,
      [
        [24, 27],
        [49, 40],
        [53, 35],
        [29, 22],
      ],
      edge,
      21,
      1,
    )
    wing(
      g,
      s,
      [
        [62, 23],
        [71, 16],
        [63, -7],
        [55, -14],
      ],
      0xab70a6,
      18,
      3,
    )
    wing(
      g,
      s,
      [
        [55, -13],
        [64, -8],
        [61, -22],
        [52, -30],
      ],
      0x6f6089,
      9,
      4,
    )
    strip(g, s * 44, 3, 18, 21, 21, 3, ink)
    for (let k = 0; k < 4; k++) strip(g, s * 44, 10 - k * 4.4, 20, 16 - k, 2.2, 1, 0xc994ff, false)
    for (const x of [30, 57]) strip(g, s * x, 3, 18, 2, 23, 5, 0xb299ba)
    loft(
      g,
      [
        [-33, 6, 3, 5],
        [-12, 8, 3, 7],
        [12, 7, 2, 6],
        [37, 5, 1, 5],
      ],
      0x4e3b65,
      s * 20,
      8,
    )
    strip(g, s * 20, 5, 13, 5, 45, 4, 0x9877b5)
    strip(g, s * 20, 11, 16, 1.6, 25, 1, 0x99dbff, false)
    // Twin rotary cannons with raised collars and recessed thermal shrouds.
    for (const [z, r, h, c] of [
      [9, 13, 7, ink],
      [14, 11, 6, 0x66708c],
      [18, 8, 5, 0x322540],
    ]) {
      solid(g, new CylinderGeometry(r, r + 1, h, 10), c, 39 * s, -21, z).rotation.x = Math.PI / 2
    }
    solid(g, new TorusGeometry(7, 0.9, 6, 14), 0x957fa8, s * 39, -21, 21)
    solid(g, new CylinderGeometry(5.8, 6.3, 2, 12), 0x514568, 39 * s, -21, 21).rotation.x = Math.PI / 2
    for (let k = -1; k <= 1; k++) strip(g, 39 * s, -21 + k * 2.6, 22.4, 6, 1, 1, 0x211b34)
    for (const x of [35.5, 42.5]) {
      solid(g, new CylinderGeometry(2.6, 2.6, 1, 8), ink, x * s, -36, 18)
      solid(g, new CylinderGeometry(2.8, 2.8, 1.5, 8), 0xb093b0, x * s, -32, 18)
      solid(g, new CylinderGeometry(2.4, 2, 22, 8), 0x8490aa, x * s, -33, 18)
      solid(g, new CylinderGeometry(2.8, 2.8, 6, 8), ink, x * s, -43, 18)
      solid(g, new CylinderGeometry(2.2, 2.1, 2, 8), 0xc6a1ff, x * s, -46, 18, false)
    }
    for (const x of [39, 50]) {
      solid(g, new CylinderGeometry(3, 4, 13, 8), ink, x * s, 42, 4)
      strip(g, x * s, 47, 8, 5, 2, 1, 0xb778ed, false)
      solid(g, new ConeGeometry(2.3, 13, 8), 0xc782ee, x * s, 54, 5, false)
    }
    for (let j = 0; j < 4; j++) strip(g, s * (37 + j * 4), 21 + j * 1.45, 21.7, 2.2, 4, 1, ink)
    for (let j = 0; j < 3; j++) strip(g, s * (63 - j * 2), 13 - j * 5, 22, 3, 2, 1, 0xcbbbfa, false)
  }
  loft(
    g,
    [
      [-42, 3, 5, 4],
      [-29, 13, 6, 12],
      [4, 18, 7, 16],
      [29, 14, 5, 14],
      [43, 7, 3, 7],
    ],
    0x5f467a,
    0,
    10,
  )
  plate(
    g,
    [
      [0, 37],
      [13, 21],
      [11, -15],
      [0, -27],
      [-11, -15],
      [-13, 21],
    ],
    violet,
    15,
    7,
  )
  loft(
    g,
    [
      [-17, 1, 22, 1],
      [-3, 9, 22, 6],
      [17, 7, 22, 5],
      [32, 0.5, 20, 1],
    ],
    edge,
    0,
    8,
  )
  strip(g, 0, 8, 28, 4, 20, 1, 0x694574)
  for (let j = 0; j < 4; j++) strip(g, 0, 3 + j * 4, 29, 2.6, 2, 1, 0x93d3ff, false)
  strip(g, 0, -17, 22, 17, 7, 3, ink)
  strip(g, 0, -17, 24, 13, 3, 2, 0xd793ff, false)
  solid(g, new TorusGeometry(6, 1.4, 6, 12), 0xb794d3, 0, -28, 17)
  solid(g, new SphereGeometry(4, 10, 6), 0xed9af4, 0, -28, 17, false)
  return finish(g)
}
