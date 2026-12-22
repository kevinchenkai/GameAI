import * as T from 'three'
import { group, mesh, ball, box, tube, hoop, bake, tex } from './mesh.js'
import { PI, TAU, random } from './island.js'

const milk = 0xfffbdf,
  yolk = 0xffb315,
  red = 0xfa2942,
  navy = 0x232146,
  white = 0xffffff
function burger(p) {
  const rnd = random(532)
  ball(p, 0xe57b20, 0, 0.151, 0, 0.49, 0.142, 0.49, 20)
  tube(p, 0x8d3818, 0, 0.232, 0, 0.492, 0.146, 0.481, 24)
  tube(p, 0x562029, 0, 0.242, 0, 0.506, 0.068, 0.5, 24)
  box(p, 0xffcb13, 0, 0.325, 0, 0.842, 0.052, 0.842, 0.023).rotation.y = 0.59
  tube(p, red, 0, 0.383, 0, 0.477, 0.091, 0.469, 22)
  for (let i = 0; i < 10; i++) {
    const a = (i * TAU) / 10
    ball(
      p,
      i % 2 ? 0x84da19 : 0x4cbd24,
      Math.sin(a) * 0.392,
      0.441,
      Math.cos(a) * 0.392,
      0.177,
      0.085,
      0.163,
      8,
    )
  }
  ball(p, 0xff9723, 0, 0.537, 0, 0.514, 0.217, 0.514, 24)
  for (let i = 0; i < 22; i++) {
    const a = rnd() * TAU,
      r = 0.421 * Math.sqrt(rnd())
    const o = ball(
      p,
      milk,
      Math.sin(a) * r,
      0.539 + 0.219 * Math.sqrt(1 - (r / 0.514) ** 2),
      Math.cos(a) * r,
      0.022,
      0.012,
      0.045,
      7,
    )
    o.rotation.y = TAU * rnd()
  }
}
function mega(p) {
  burger(p)
  for (const s of [-1, 1]) {
    box(p, navy, s * 0.213, 0.524, 0.46, 0.386, 0.22, 0.083, 0.04)
    box(p, 0x4875ce, s * 0.213, 0.486, 0.51, 0.315, 0.089, 0.018, 0.008)
    box(p, white, s * 0.22, 0.548, 0.52, 0.048, 0.143, 0.016, 0.007).rotation.z = -0.38
    ball(p, 0xe93646, 0.25 * s, 0.041, 0.14, 0.16, 0.122, 0.264)
    ball(p, milk, 0.25 * s, -0.026, 0.149, 0.167, 0.067, 0.279)
  }
  box(p, navy, 0, 0.547, 0.47, 0.193, 0.054, 0.039)
  tube(p, 0xffba04, 0, 0.781, 0, 0.227, 0.142, 0.26, 10)
  for (let i = 0; i < 5; i++) {
    const a = (i * TAU) / 5,
      x = 0.212 * Math.sin(a),
      z = 0.212 * Math.cos(a)
    tube(p, 0xffea17, x, 0.903, z, 0.094, 0.18, 0.003, 5)
    ball(p, 0xff305a, x, 0.992, z, 0.042)
  }
}
function donut(p) {
  const g = group(p, 0, 0.483, 0)
  hoop(g, 0xc76520, 0, 0, -0.058, 0.333, 0.187, 26)
  hoop(g, 0xff4b9a, 0, 0, 0.045, 0.331, 0.185, 26)
  const rnd = random(2123),
    colors = [0xffe632, white, 0x4cffd8, 0x733ac7, 0xff6935]
  for (let i = 0; i < 27; i++) {
    const a = (i * TAU) / 27,
      b = (rnd() - 0.5) * 1.74,
      r = 0.33 + Math.sin(b) * 0.187
    const o = ball(
      g,
      colors[i % 5],
      Math.sin(a) * r,
      Math.cos(a) * r,
      0.05 + Math.cos(b) * 0.184,
      0.017,
      0.058,
      0.018,
      6,
    )
    o.rotation.z = a * 4.2
    o.rotation.x = b * 0.55
  }
  g.rotation.x = -0.82
}
function fries(p) {
  const rnd = random(23542)
  for (let i = 0; i < 9; i++) {
    const x = ((i % 5) - 2) * 0.124,
      y = 0.59 + rnd() * 0.15
    const o = box(p, i % 2 ? 0xffd93f : 0xffae1f, x, y, i < 5 ? -0.07 : 0.071, 0.108, 0.63, 0.11, 0.014)
    o.rotation.z = -x * 1.12
    o.rotation.x = rnd() * 0.35
  }
  const tub = box(p, 0xf72440, 0, 0.29, 0, 0.667, 0.556, 0.385, 0.057)
  const pos = tub.geometry.clone()
  tub.geometry = pos
  const vs = pos.attributes.position
  for (let i = 0; i < vs.count; i++) vs.setX(i, vs.getX(i) * (1 + vs.getY(i) * 0.6))
  for (const s of [-1, 1]) {
    box(p, yolk, 0, 0.51, 0.195 * s, 0.738, 0.048, 0.016)
    ball(p, 0xffdc32, 0, 0.264, 0.194 * s, 0.142, 0.142, 0.011)
    ball(p, red, 0, 0.264, 0.205 * s, 0.075, 0.075, 0.012)
  }
}
function pizza(p) {
  const g = group(p, 0, 0.5, 0)
  const path = new T.Shape()
  path.moveTo(0, -0.55)
  path.lineTo(-0.46, 0.37)
  path.quadraticCurveTo(0, 0.533, 0.46, 0.37)
  path.closePath()
  for (const [z, c] of [
    [-0.069, 0xc46117],
    [0, 0xffc821],
  ]) {
    mesh(
      g,
      new T.ExtrudeGeometry(path, {
        depth: 0.066,
        bevelSize: 0.016,
        bevelThickness: 0.015,
        bevelSegments: 1,
        curveSegments: 4,
      }),
      c,
      0,
      0,
      z,
    )
  }
  ball(g, 0xeb771f, 0, 0.404, 0.044, 0.513, 0.108, 0.125, 18)
  for (const [x, y] of [
    [-0.2, 0.18],
    [0.153, 0.128],
    [0, -0.159],
  ]) {
    tube(g, 0xef2228, x, y, 0.096, 0.112, 0.036).rotation.x = PI / 2
    ball(g, 0xff7150, x + 0.03, y + 0.033, 0.118, 0.022, 0.024, 0.009, 6)
  }
  for (const [x, y] of [
    [-0.07, 0.125],
    [0.252, 0.26],
    [-0.121, -0.025],
    [0.082, -0.021],
    [0.035, -0.327],
  ]) {
    box(g, 0xffec83, x, y, 0.083, 0.054, 0.065, 0.021).rotation.z = 0.4
  }
  g.rotation.x = -0.94
}
function soda(p) {
  tube(p, 0x10b7ff, 0, 0.35, 0, 0.229, 0.67, 0.3)
  tube(p, white, 0, 0.707, 0, 0.326, 0.085)
  tube(p, 0x22e7ff, 0, 0.762, 0, 0.279, 0.032)
  tube(p, red, 0.045, 0.891, 0, 0.045, 0.325).rotation.z = -0.23
  tube(p, white, 0, 0.334, 0, 0.265, 0.149, 0.28)
  ball(p, yolk, 0, 0.335, 0.267, 0.095, 0.103, 0.026)
}
function cone(p) {
  box(p, 0xd8440d, 0, 0.104, 0, 0.943, 0.182, 0.943, 0.062)
  tube(p, 0xff6712, 0, 0.683, 0, 0.407, 1.083, 0.09)
  tube(p, milk, 0, 0.739, 0, 0.266, 0.227, 0.196)
  tube(p, 0x973115, 0, 1.226, 0, 0.057, 0.01)
}
function can(p) {
  tube(p, 0x0e887a, 0, 0.554, 0, 0.382, 1.095, 0.49)
  for (let i = 0; i < 8; i++) {
    const t = (TAU * i) / 8
    box(p, 0x29b987, Math.sin(t) * 0.44, 0.479, Math.cos(t) * 0.44, 0.073, 0.786, 0.055).rotation.y = t
  }
  tube(p, 0x006865, 0, 1.112, 0, 0.51, 0.124)
  ball(p, 0x19b881, 0, 1.169, 0, 0.489, 0.156, 0.489)
  box(p, 0x135669, 0, 1.32, 0, 0.268, 0.139, 0.104)
}
function hydrant(p) {
  tube(p, 0xc32232, 0, 0.135, 0, 0.442, 0.186)
  tube(p, red, 0, 0.65, 0, 0.301, 1.183)
  for (const i of [-1, 1]) {
    tube(p, 0xd7242e, i * 0.336, 0.71, 0, 0.208, 0.442).rotation.z = PI / 2
    tube(p, 0xffb522, i * 0.536, 0.71, 0, 0.171, 0.096, 0.162, 7).rotation.z = PI / 2
  }
  tube(p, 0xc61e3c, 0, 1.08, 0, 0.392, 0.128)
  ball(p, 0xff3830, 0, 1.16, 0, 0.372, 0.275, 0.372)
  tube(p, yolk, 0, 1.457, 0, 0.114, 0.138, 0.12, 6)
}
function car(p, paint, cab = false) {
  box(p, navy, 0, 0.42, 0, 1.58, 0.432, 3, 0.14)
  box(p, paint, 0, 0.682, 0, 1.615, 0.574, 3.11, 0.168)
  box(p, 0x183565, 0, 1.065, -0.085, 1.39, 0.725, 1.974, 0.23)
  box(p, 0x3179a9, 0, 1.123, -0.08, 1.398, 0.443, 1.78, 0.108)
  box(p, paint, 0, 1.39, -0.085, 1.329, 0.147, 1.753, 0.071)
  box(p, navy, 0, 1.104, -0.218, 1.421, 0.541, 0.111)
  for (let i of [-1, 1]) {
    box(p, 0xedeaff, 0, 0.46, i * 1.554, 1.439, 0.146, 0.071, 0.029)
    box(p, i === 1 ? navy : 0xff4a45, 0, 0.675, i * 1.558, 0.59, 0.21, 0.037)
    for (let j of [-1, 1]) {
      const x = 0.785 * i,
        z = j * 0.964
      tube(p, 0x201d37, x, 0.353, z, 0.342, 0.265).rotation.z = PI / 2
      tube(p, 0x93acc8, 0.923 * i, 0.353, z, 0.182, 0.037, 0.182, 8).rotation.z = PI / 2
      box(p, j === 1 ? 0xfff8c8 : red, 0.527 * i, 0.742, j * 1.551, 0.311, 0.197, 0.068, 0.029)
    }
  }
  if (cab) {
    box(p, navy, 0, 1.51, 0, 0.618, 0.169, 0.371, 0.039)
    box(p, yolk, 0, 1.63, 0, 0.51, 0.151, 0.318)
    for (let i = 0; i < 8; i++)
      box(p, i % 2 ? navy : white, 0, 0.755, -0.71 + i * 0.187, 1.625, 0.133, 0.187)
  }
}
function palm(p) {
  const bark = 0x99552e
  tube(p, bark, 0, 1.51, 0, 0.265, 2.994, 0.144, 8).rotation.z = 0.074
  for (let i = 0; i < 5; i++)
    tube(
      p,
      0xc37937,
      0.063 - 0.055 * i,
      0.58 + i * 0.494,
      0,
      0.276 - 0.02 * i,
      0.128,
      0.26 - 0.021 * i,
      8,
    )
  for (let j = 0; j < 8; j++) {
    const g = group(p, -0.128, 2.96, 0)
    g.rotation.y = (j * TAU) / 8
    g.rotation.x = j % 2 === 0 ? 0.13 : -0.377
    const a = j % 2 === 0 ? 0x4bc43d : 0x99de2d
    const leaf = ball(g, a, 0, 0.22, 0.593, 0.372, 0.132, 0.729, 7)
    leaf.rotation.x = -0.296
    const tip = tube(g, j % 2 === 0 ? 0x27a939 : 0x54c233, 0, 0.248, 1.215, 0.276, 0.94, 0.01, 5)
    tip.scale.z *= 0.43
    tip.rotation.x = 2.057
  }
  for (let j = 0; j < 3; j++)
    ball(
      p,
      0xc36f21,
      -0.101 + 0.22 * Math.cos((TAU * j) / 3),
      2.838,
      0.235 * Math.sin((TAU * j) / 3),
      0.212,
      0.25,
      0.214,
      8,
    )
}
// The tilted signs share one atlas. Leave the bottom white for solid geometry.
const stores = {
  burgerShop: ['BURGERS', burger, 0xffb52f, 0xec253a, 0x98182c, 3.48, -0.28],
  donutShop: ['DONUTS', donut, 0xffb9d7, 0xff438e, 0xa61d75, 3.55, -0.14],
  pizzaShop: ['PIZZA', pizza, 0xff7d44, 0x03ac79, 0x047357, 3.51, -0.1],
  friesShop: ['FRIES', fries, 0xff6640, 0xffc015, 0xb21b26, 3.16, -0.44],
  sodaShop: ['SODA', soda, 0x5ce9ed, 0x3785ff, 0x3543ad, 3.44, -0.37],
}
export function storefronts() {
  return tex(512, 1024, (c, w, h) => {
    c.fillStyle = '#fff'
    c.fillRect(0, 0, w, h)
    c.font = '124px Lucky'
    c.textAlign = 'center'
    c.lineJoin = 'round'
    for (const [i, [name, , , , ink]] of Object.values(stores).entries()) {
      const y = i * 160
      c.fillStyle = '#' + ink.toString(16).padStart(6, '0')
      c.fillRect(0, y, w, 160)
      c.strokeStyle = '#311941'
      c.lineWidth = 10
      c.strokeText(name, 256, y + 129, 452)
      c.fillStyle = '#fffbe1'
      c.fillText(name, 256, y + 123, 452)
      for (const x of [12, 500])
        for (const dy of [40, 80, 120]) {
          c.beginPath()
          c.arc(x, y + dy, 6, 0, TAU)
          c.fill()
        }
    }
  })
}
function shop(p, name) {
  const [, food, wall, accent, ink, scale, pitch] = stores[name]
  box(p, wall, 0, 1.6, 0, 4.92, 3.2, 4.92, 0.21)
  box(p, ink, 0, 0.19, 0, 5.02, 0.36, 5.02, 0.12)
  box(p, milk, 0, 3.12, 0, 5.14, 0.26, 5.14, 0.11)
  box(p, accent, 0, 3.32, 0, 5.22, 0.23, 5.22, 0.11)
  box(p, wall, 0, 3.435, 0, 4.86, 0.06, 4.86)
  for (let i = 0; i < 4; i++) {
    const side = group(p)
    side.rotation.y = i * PI / 2
    box(side, milk, 0, 1.31, 2.46, 4.49, 2.06, 0.12)
    box(side, 0x19406e, 0, 1.35, 2.53, 4.24, 1.74, 0.08)
    box(side, 0x3595c7, 0, 1.22, 2.58, 4.16, 1.36, 0.03)
    for (const s of [-1, 1]) {
      box(side, milk, s * 0.72, 1.31, 2.61, 0.12, 1.96, 0.08)
      box(side, 0x9fefff, s * 1.35, 1.24, 2.61, 0.22, 1.25, 0.04).rotation.z = -0.39
    }
    if (i === 0) {
      box(side, ink, 0, 1.03, 2.62, 1.37, 2.06, 0.1)
      box(side, 0x213963, 0, 1.06, 2.7, 1.04, 2.04, 0.1)
      box(side, yolk, 0.32, 0.99, 2.78, 0.1, 0.43, 0.06)
      box(side, milk, 0, 0.07, 2.75, 1.75, 0.14, 0.54)
    }
    if (i === 2) continue
    for (let j = -4; j <= 4; j++) {
      const stripe = j % 2 ? milk : accent
      box(side, stripe, j * 0.52, 2.47, 2.73, 0.52, 0.18, 0.86).rotation.x = 0.43
      box(side, stripe, j * 0.52, 2.17, 3.08, 0.52, 0.33, 0.16)
    }
  }
  const board = group(p, 0, 3.37, 2.41)
  board.rotation.x = -0.85
  box(board, ink, 0, 0, 0, 4.65, 1.49, 0.24, 0.12)
  box(board, milk, 0, 0, 0.1, 4.55, 1.39, 0.15, 0.07)
  const face = new T.PlaneGeometry(4.35, 1.2)
  const row = Object.keys(stores).indexOf(name)
  const uv = face.attributes.uv
  for (let i = 0; i < uv.count; i++)
    uv.setY(i, 1 - (row * 160 + 12 + (1 - uv.getY(i)) * 136) / 1024)
  mesh(board, face, white, 0, 0, 0.18).userData.decal = true

  // Oversized versions of the actual snacks read even from the chase camera.
  tube(p, ink, 0, 3.52, -0.32, 1.84, 0.15, 1.89, 24)
  tube(p, milk, 0, 3.65, -0.32, 1.89, 0.13, 1.81, 24)
  const mascot = group(p, 0, 3.65, -0.12)
  mascot.userData.biteLayer = true
  mascot.rotation.x = pitch
  mascot.scale.setScalar(scale)
  food(mascot)
}

const wallSets = {
  aqua: [0x5ddde7, 0x1669b5, 0xeffffc],
  berry: [0xff7b9f, 0x973170, 0xffd6b6],
  sky: [0x5ab0ff, 0x4146a7, 0xbbf6ff],
}
function building(p, name) {
  const [wall, accent, trim] = wallSets[name]
  const h = 9.46
  box(p, accent, 0, 0.231, 0, 5.151, 0.388, 5.151)
  // Keep each floor contiguous in the baked mesh. Standing towers still draw as one.
  for (let row = 0; row < 5; row++) {
    const floor = group(p)
    floor.userData.biteLayer = row > 0
    const bottom = row ? 0.21 + row * 1.744 : 0
    const top = row === 4 ? h : 0.21 + (row + 1) * 1.744
    box(floor, wall, 0, (top + bottom) / 2, 0, 5.04, top - bottom, 5.04, 0.045)
    for (let i = 0; i < 4; i++) {
      const side = group(floor)
      side.rotation.y = (i * PI) / 2
      const y = 1.082 + row * 1.744
      box(side, accent, 0, y, 2.527, 4.388, 1.178, 0.035)
      box(side, row % 2 ? 0x2c82c4 : 0x335c9b, 0, y, 2.556, 4.293, 1.003, 0.021)
      box(side, 0x6ccef2, 0, y + 0.32, 2.57, 4.288, 0.203, 0.026)
      for (const x of [-1.073, 0, 1.073]) box(side, wall, x, y, 2.572, 0.202, 1.228, 0.042)
    }
  }
  box(p, trim, 0, h - 0.04, 0, 5.281, 0.318, 5.281, 0.094)
  box(p, accent, 0, h + 0.182, 0, 5.051, 0.177, 5.051, 0.067)
  box(p, 0x5466a0, 0, h + 0.275, 0, 4.581, 0.035, 4.581)
  box(p, trim, -0.43, h + 0.683, -0.093, 2.833, 0.914, 2.744, 0.097)
  box(p, accent, -0.43, h + 1.12, -0.093, 2.959, 0.185, 2.85)
  tube(p, navy, -0.86, h + 1.812, -0.22, 0.071, 1.394, 0.064, 7)
  ball(p, red, -0.86, h + 2.525, -0.22, 0.165)
}
export function makeModels() {
  const made = {
    burger,
    mega,
    donut,
    pizza,
    fries,
    soda,
    cone,
    can,
    hydrant,
    palm,
    cab: (p) => car(p, 0xffb700, true),
    corvette: (p) => car(p, 0xff364a),
    mini: (p) => car(p, 0x68c7ff),
  }
  for (const name in stores) made[name] = (p) => shop(p, name)
  for (const name in wallSets) made[name] = (p) => building(p, name)
  const result = {}
  for (const [name, fn] of Object.entries(made)) result[name] = bake(fn)
  return result
}
