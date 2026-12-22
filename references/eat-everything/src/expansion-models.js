import { christmasModels } from './christmas-models.js'
import { westModels } from './west-models.js'
import { group, box, tube, ball, hoop, bake, stroke } from './mesh.js'
import { PI, TAU } from './island.js'

// Bite-sized props share the same baked geometry for the islands, trophies and menu art.
const milk = 0xfff4e3,
  cream = 0xffdf93,
  pink = 0xff397e,
  red = 0xff2821,
  yellow = 0xffc411,
  mint = 0x1ad9bc,
  blue = 0x157aba,
  purple = 0x913eee,
  dark = 0x241341,
  green = 0x62ca23,
  orange = 0xff7212,
  metal = 0xc3e5ff
const around = (p, n, draw) => {
  for (let i = 0; i < n; i++) {
    const arm = group(p)
    arm.rotation.y = (TAU * i) / n
    draw(arm, i)
  }
}
function eyes(p, y, z) {
  for (const s of [-1, 1]) {
    ball(p, milk, s * 0.154, y, z, 0.116, 0.136, 0.085)
    ball(p, dark, s * 0.144, y, z + 0.055, 0.071, 0.09, 0.048)
    ball(p, milk, s * 0.144 - 0.022, y + 0.031, z + 0.095, 0.021)
    ball(p, pink, s * 0.255, y - 0.115, z - 0.016, 0.067, 0.037, 0.038, 8)
  }
  stroke(p, dark, 0.016, [
    [-0.07, y - 0.12, z + 0.041],
    [0, y - 0.153, z + 0.058],
    [0.07, y - 0.12, z + 0.041],
  ])
}
function macaron(p) {
  const g = group(p, 0, 0.45, 0)
  g.rotation.x = 0.52
  tube(g, milk, 0, 0, 0, 0.435, 0.17)
  for (const s of [-1, 1]) {
    ball(g, mint, 0, s * 0.147, 0, 0.45, 0.15, 0.45)
    tube(g, 0x0c9d9d, 0, s * 0.093, 0, 0.45, 0.045)
  }
}
function wrapped(p) {
  ball(p, purple, 0, 0.45, 0, 0.328, 0.34, 0.31)
  for (const s of [-1, 1]) {
    tube(p, pink, s * 0.429, 0.45, 0, 0.21, 0.28, 0.052, 7).rotation.z = (-s * PI) / 2
    tube(p, cream, s * 0.28, 0.45, 0, 0.103, 0.061).rotation.z = PI / 2
  }
  hoop(p, yellow, 0, 0.45, 0, 0.32, 0.054, 13).rotation.y = 1.25
}
function cupcake(p, queen = false) {
  tube(p, purple, 0, 0.237, 0, 0.298, 0.47, 0.412, 12)
  around(
    p,
    12,
    (g, i) => (box(g, i % 2 ? pink : 0xff81cf, 0, 0.24, 0.343, 0.175, 0.455, 0.05).rotation.x = 0.247),
  )
  ball(p, milk, 0, 0.495, 0, 0.442, 0.22, 0.442)
  ball(p, 0xff96c9, 0, 0.65, 0, 0.341, 0.211, 0.341)
  ball(p, milk, 0, 0.79, 0, 0.221, 0.158, 0.221)
  ball(p, red, 0, 0.929, 0, 0.123)
  if (queen) {
    eyes(p, 0.49, 0.399)
    around(p, 5, (g) => (tube(g, yellow, 0, 0.949, 0.157, 0.095, 0.245, 0.006, 5).rotation.x = 0.478))
  }
}
function drop(p, c) {
  tube(p, c, 0, 0.382, 0, 0.594, 0.765, 0.497, 10)
  ball(p, c, 0, 0.743, 0, 0.5, 0.443, 0.5, 10)
  ball(p, milk, -0.174, 0.924, 0.374, 0.077, 0.128, 0.056, 7).rotation.z = -0.38
  tube(p, cream, 0, 0.111, 0, 0.591, 0.107, 0.591, 10)
}
function lolly(p) {
  tube(p, milk, 0, 1.074, 0, 0.101, 2.181)
  tube(p, pink, 0, 2.26, 0, 0.861, 0.45, 0.861, 19).rotation.x = PI / 2
  const spiral = []
  for (let i = 0; i <= 27; i++) {
    const r = i * 0.027,
      a = i * 0.551
    spiral.push([Math.cos(a) * r, 2.26 + Math.sin(a) * r, 0.229])
  }
  stroke(p, milk, 0.079, spiral)
  hoop(p, yellow, 0, 2.26, 0, 0.844, 0.071)
}
function cakeShop(p, castle = false) {
  const layers = castle ? 3 : 1
  for (let i = 0; i < layers; i++) {
    const r = (castle ? 2.67 : 2.26) - i * 0.635,
      y = i * 2.313
    tube(p, i % 2 ? pink : 0xef9c50, 0, y + 1.185, 0, r, 2.36, r, 16)
    for (const h of [0.38, 1.14, 2.05]) tube(p, milk, 0, y + h, 0, r + 0.038, 0.222, r + 0.038, 16)
    tube(p, mint, 0, y + 2.312, 0, r + 0.1, 0.436, r + 0.1, 16)
    around(p, 12, (g, j) => {
      ball(g, j % 2 ? pink : 0xff94be, 0, y + 2.198, r - 0.12, r * 0.275, 0.472, 0.348, 8)
      if (j % 3 === 0) {
        box(g, purple, 0, y + 0.872, r, 0.861, 1.733, 0.2, 0.092)
        ball(g, yellow, 0.234, y + 0.783, r + 0.113, 0.08)
      }
    })
  }
  const top = layers * 2.313
  ball(p, milk, 0, top + 0.24, 0, castle ? 1.4 : 2.29, 0.633, castle ? 1.4 : 2.29)
  if (castle) {
    around(p, 4, (g, i) => {
      tube(g, i % 2 ? pink : purple, 0, top + 0.956, 0.827, 0.324, 1.816)
      tube(g, yellow, 0, top + 2.111, 0.827, 0.44, 1.245, 0.004)
    })
  } else ball(p, red, 0, top + 1.337, 0, 0.741)
}
function pepper(p) {
  stroke(p, red, 0.183, [
    [-0.39, 0.152, 0],
    [-0.07, 0.207, 0],
    [0.121, 0.388, 0],
    [0.218, 0.647, 0],
  ])
  ball(p, green, 0.216, 0.714, 0, 0.202, 0.102, 0.22)
  tube(p, green, 0.18, 0.824, 0, 0.065, 0.316).rotation.z = 0.39
}
function taco(p, king = false) {
  for (const s of [-1, 1]) ball(p, yellow, 0, 0.39, s * 0.168, 0.53, 0.411, 0.127)
  for (let i = -2; i <= 2; i++) {
    ball(p, green, i * 0.212, 0.742 - i * i * 0.046, 0, 0.156, 0.163, 0.163, 8)
    box(p, red, i * 0.192, 0.824 - i * i * 0.047, 0.101, 0.162, 0.13, 0.132, 0.024).rotation.z = i * 0.6
  }
  if (king) {
    eyes(p, 0.461, 0.282)
    tube(p, orange, 0, 0.962, 0, 0.444, 0.086)
    tube(p, yellow, 0, 1.073, 0, 0.221, 0.259, 0.142)
    tube(p, green, 0, 0.997, 0, 0.22, 0.073)
  }
}
function corn(p) {
  ball(p, yellow, 0, 0.448, 0, 0.236, 0.482, 0.236)
  for (let i = 0; i < 4; i++) tube(p, cream, 0, 0.395 + i * 0.11, 0, 0.24 - i * 0.013, 0.035)
  for (const s of [-1, 1])
    ball(p, green, s * 0.186, 0.321, 0, 0.118, 0.338, 0.185).rotation.z = -0.57 * s
}
function tomato(p) {
  ball(p, red, 0, 0.398, 0, 0.42, 0.398, 0.419)
  around(p, 5, (g) => ball(g, green, 0, 0.768, 0.12, 0.081, 0.043, 0.173, 7))
  tube(p, 0x21813d, 0, 0.833, 0, 0.034, 0.146)
}
function sauce(p) {
  tube(p, red, 0, 0.481, 0, 0.341, 0.97, 0.307, 10)
  tube(p, orange, 0, 1.049, 0, 0.312, 0.26, 0.131)
  tube(p, green, 0, 1.295, 0, 0.155, 0.29, 0.085)
  tube(p, cream, 0, 0.511, 0, 0.35, 0.452, 0.35, 10)
  ball(p, red, 0, 0.511, 0.341, 0.125, 0.126, 0.045, 7)
}
function cactus(p, bloom = false) {
  for (const s of [-1, 1]) {
    const h = s > 0 ? 0.88 : 1.267
    tube(p, 0x0fa458, 0.575 * s, h, 0, 0.19, 1.05, 0.19, 8)
    ball(p, 0x0fa458, 0.575 * s, h + 0.51, 0, 0.19, 0.21, 0.19, 8)
    box(p, 0x0fa458, 0.339 * s, h - 0.39, 0, 0.752, 0.391, 0.37, 0.139)
  }
  tube(p, green, 0, 1.223, 0, 0.354, 2.461, 0.34, 9)
  ball(p, green, 0, 2.41, 0, 0.339, 0.354, 0.337, 9)
  if (bloom) {
    around(p, 5, (g) => ball(g, pink, 0, 2.781, 0.183, 0.127, 0.103, 0.184, 7))
    ball(p, yellow, 0, 2.854, 0, 0.14)
  }
}
function tacoStand(p) {
  box(p, 0xf29352, 0, 1.225, 0, 4.122, 2.45, 3.658, 0.136)
  box(p, red, 0, 2.502, 0, 4.52, 0.295, 4.13, 0.084)
  for (const s of [-1, 1]) {
    box(p, dark, 0, 1.367, s * 1.849, 3.155, 1.285, 0.13)
    box(p, mint, 0, 0.861, s * 2, 3.556, 0.196, 0.618)
    for (let i = -3; i <= 3; i++)
      box(p, i % 2 ? red : milk, i * 0.532, 2.201, s * 2.148, 0.536, 0.166, 0.91).rotation.x = s * 0.33
  }
  const sign = group(p, 0, 2.558, 0)
  sign.scale.setScalar(2.389)
  taco(sign)
}
function volcano(p) {
  const ash = 0x513657
  tube(p, 0x883840, 0, 1.477, 0, 3.158, 2.964, 2.339, 9)
  tube(p, ash, 0, 4.622, 0, 2.462, 4.388, 1.284, 9)
  tube(p, orange, 0, 6.412, 0, 1.647, 1.652, 1.17, 9)
  tube(p, yellow, 0, 7.226, 0, 1.215, 0.305, 1.184, 9)
  around(p, 5, (g, i) => {
    const d = 2.51 + i * 0.62
    box(
      g,
      i % 2 ? orange : yellow,
      0,
      6.76 - d / 2,
      1.38 + d * 0.14,
      0.356,
      d,
      0.243,
      0.077,
    ).rotation.x = -0.278
    ball(g, ash, 0, 0.597, 2.413, 0.844, 0.921, 0.784, 7)
    ball(g, i % 2 ? orange : yellow, 0, 7.512 + i * 0.208, 0.68, 0.231, 0.251, 0.232, 7)
  })
}
function planet(p) {
  ball(p, purple, 0, 0.459, 0, 0.322)
  const o = hoop(p, 0x7fffee, 0, 0.459, 0, 0.46, 0.065, 14)
  o.rotation.set(1.147, 0.47, 0)
  ball(p, milk, -0.1, 0.616, 0.258, 0.057)
}
function starCandy(p) {
  const g = group(p, 0, 0.498, 0)
  g.rotation.x = -0.54
  for (let i = 0; i < 5; i++) {
    const a = group(g)
    a.rotation.z = (TAU * i) / 5
    tube(a, yellow, 0, 0.24, 0, 0.218, 0.519, 0.02, 6)
  }
  ball(g, 0xffde24, 0, 0, 0, 0.307, 0.31, 0.164, 9)
  ball(g, milk, -0.088, 0.094, 0.141, 0.04)
}
function moonCheese(p) {
  const g = group(p, 0, 0.434, 0)
  g.rotation.z = 0.234
  box(g, yellow, 0, 0, 0, 0.662, 0.609, 0.665, 0.078)
  for (const s of [-1, 1]) {
    ball(g, orange, 0.093, 0.093, 0.321 * s, 0.127, 0.127, 0.027, 8)
    ball(g, orange, -0.128, -0.127, 0.321 * s, 0.068, 0.068, 0.027, 8)
    ball(g, orange, 0.327 * s, 0.061, -0.099, 0.025, 0.113, 0.112, 8)
  }
  ball(g, orange, -0.052, 0.302, 0.078, 0.122, 0.02, 0.12, 8)
}
function moonPie(p) {
  const g = group(p, 0, 0.422, 0)
  g.rotation.x = 0.751
  tube(g, 0x542a55, 0, 0, 0, 0.416, 0.321)
  tube(g, milk, 0, 0, 0, 0.429, 0.109)
  for (let i = -1; i <= 1; i++) box(g, pink, 0, 0.165, i * 0.153, 0.565, 0.032, 0.063)
}
function beacon(p) {
  tube(p, blue, 0, 0.14, 0, 0.523, 0.28, 0.427, 9)
  tube(p, metal, 0, 0.578, 0, 0.246, 0.742, 0.219, 10)
  ball(p, mint, 0, 1.073, 0, 0.347)
  tube(p, yellow, 0, 0.901, 0, 0.365, 0.124)
}
function satellite(p) {
  const g = group(p, 0, 1.375, 0)
  g.rotation.z = 0.342
  box(g, metal, 0, 0, 0, 0.995, 1.33, 0.882, 0.133)
  ball(g, blue, 0, 0, 0.421, 0.296, 0.296, 0.19)
  for (const s of [-1, 1]) {
    box(g, yellow, s * 0.884, 0, 0, 1.173, 1.712, 0.124)
    for (const i of [-1, 0, 1]) box(g, 0x593beb, s * 0.941, i * 0.531, 0, 0.924, 0.441, 0.182)
  }
  tube(g, metal, 0, 0.915, 0, 0.133, 0.622)
  ball(g, pink, 0, 1.208, 0, 0.172)
}
function lab(p) {
  tube(p, metal, 0, 1.168, 0, 2.37, 2.34, 1.923, 12)
  tube(p, blue, 0, 1.445, 0, 2.292, 0.769, 2.096, 12)
  around(p, 8, (g) => box(g, mint, 0, 1.467, 2.148, 1.044, 0.424, 0.161, 0.051))
  tube(p, purple, 0, 2.422, 0, 2.224, 0.298, 2.26, 12)
  ball(p, 0x36d4ff, 0, 2.39, 0, 1.963, 1.82, 1.963)
  ball(p, milk, -1.05, 3.51, 0.965, 0.33, 0.346, 0.226)
  tube(p, dark, 1.499, 3.646, 0, 0.094, 2.333)
  ball(p, pink, 1.499, 4.856, 0, 0.22)
}
function rocket(p) {
  tube(p, metal, 0, 4.114, 0, 1.524, 6.132, 1.385, 12)
  tube(p, red, 0, 8.221, 0, 1.421, 2.309, 0.043, 12)
  tube(p, yellow, 0, 2.116, 0, 1.539, 0.632)
  around(p, 4, (g) => {
    ball(g, red, 0, 1.578, 1.611, 0.381, 1.91, 0.701, 10).rotation.x = -0.377
    ball(g, blue, 0, 5.553, 1.341, 0.748, 0.748, 0.317)
    ball(g, mint, 0, 5.553, 1.52, 0.52, 0.52, 0.193)
  })
}
function ufo(p) {
  ball(p, 0x7effdb, 0, 0.586, 0, 0.412, 0.421, 0.412)
  ball(p, purple, 0, 0.317, 0, 0.691, 0.209, 0.691)
  eyes(p, 0.651, 0.395)
  hoop(p, metal, 0, 0.305, 0, 0.631, 0.066).rotation.x = PI / 2
  around(p, 10, (g, i) => ball(g, i % 2 ? pink : yellow, 0, 0.36, 0.658, 0.082, 0.082, 0.082, 7))
  tube(p, blue, 0, 0.162, 0, 0.351, 0.189, 0.482, 10)
}
export function makeExpansionModels() {
  const models = {
    ...christmasModels,
    ...westModels,
    macaron,
    wrapped,
    cupcake,
    queenCake: (p) => cupcake(p, true),
    drop: (p) => drop(p, pink),
    blueDrop: (p) => drop(p, 0x2cbfff),
    lolly,
    cakeShop,
    candyCastle: (p) => cakeShop(p, true),
    pepper,
    taco,
    corn,
    tomato,
    sauce,
    cactus,
    cactusBloom: (p) => cactus(p, true),
    tacoStand,
    volcano,
    tacoKing: (p) => taco(p, true),
    planet,
    starCandy,
    moonCheese,
    moonPie,
    beacon,
    satellite,
    lab,
    rocket,
    ufo,
  }
  return Object.fromEntries(Object.entries(models).map(([k, f]) => [k, bake(f)]))
}
