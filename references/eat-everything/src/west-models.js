import { group, ball, box, tube, hoop, stroke } from './mesh.js'

const gold = 0xffc320,
  straw = 0xffe693,
  cream = 0xfff7cf,
  ink = 0x251730
const wood = 0xae542e,
  dark = 0x562432,
  red = 0xe43928,
  teal = 0x0096a3
const pi = Math.PI
function star(p, x, y, z, size) {
  const badge = group(p, x, y, z)
  badge.scale.setScalar(size)
  for (let i = 0; i < 6; i++) {
    const arm = group(badge)
    arm.rotation.z = (i * pi) / 3
    tube(arm, gold, 0, 0.43, 0, 0.52, 1, 0.03, 6)
    ball(arm, straw, 0, 0.94, 0, 0.105, 0.105, 0.105, 7)
  }
  ball(badge, straw, 0, 0, 0.14, 0.42, 0.42, 0.17)
}
export function stetson(p) {
  const brim = ball(p, 0xcb6420, 0, 0, 0, 1.02, 0.118, 0.66, 24)
  brim.rotation.x = 0.1
  for (const s of [-1, 1]) {
    ball(p, 0xd77426, 0.82 * s, 0.079, 0, 0.32, 0.09, 0.4).rotation.z = s * 0.49
    ball(p, 0xffaf43, 0.225 * s, 0.366, -0.01, 0.297, 0.232, 0.389)
  }
  tube(p, 0xf39332, 0, 0.217, 0, 0.62, 0.435, 0.494, 22).scale.z *= 0.8
  tube(p, dark, 0, 0.17, 0, 0.609, 0.135, 0.566, 22).scale.z *= 0.82
  star(p, 0, 0.206, 0.499, 0.157)
}
function bandit(p) {
  const bean = group(p, 0, 0.56, 0)
  ball(bean, 0xc5391e, 0, 0, 0, 0.493, 0.56, 0.417, 18)
  ball(bean, red, 0, -0.23, 0, 0.5, 0.112, 0.422)
  ball(bean, ink, 0, 0.085, 0.28, 0.481, 0.184, 0.178, 18)
  for (const s of [-1, 1]) {
    ball(bean, cream, s * 0.184, 0.069, 0.421, 0.121, 0.134, 0.063)
    ball(bean, ink, s * 0.161, 0.081, 0.475, 0.061, 0.082, 0.038)
    ball(bean, cream, s * 0.161 - 0.02, 0.119, 0.506, 0.021)
    ball(bean, dark, s * 0.103, -0.12, 0.424, 0.137, 0.052, 0.055).rotation.z = -s * 0.27
    ball(bean, ink, s * 0.239, -0.482, 0.087, 0.186, 0.115, 0.236)
    ball(bean, red, s * 0.5, -0.19, -0.13, 0.186, 0.057, 0.072).rotation.z = s * 0.4
  }
  const hat = group(bean, 0, 0.377, -0.01)
  hat.scale.setScalar(0.76)
  hat.rotation.z = -0.11
  stetson(hat)
}

function horseshoe(p) {
  const u = group(p, 0, 0.63, 0)
  u.rotation.x = -0.75
  const arc = []
  for (let i = 0; i <= 12; i++)
    arc.push([0.435 * Math.cos((i * pi) / 12), -0.45 * Math.sin((i * pi) / 12), 0])
  stroke(u, gold, 0.137, [[0.355, 0.45, 0], ...arc, [-0.355, 0.45, 0]])
  for (const s of [-1, 1]) {
    box(u, straw, s * 0.35, 0.45, 0, 0.35, 0.17, 0.31, 0.056)
    for (const y of [0.23, -0.03, -0.285])
      ball(u, wood, s * (y < -0.2 ? 0.33 : 0.405), y, 0.13, 0.052, 0.058, 0.024, 7)
  }
}
function pie(p) {
  tube(p, 0xff9232, 0, 0.2, 0.36, 0.32, 0.469)
  ball(p, 0xd41253, 0, 0.346, 0, 0.431, 0.152, 0.423)
  hoop(p, 0xffc551, 0, 0.35, 0, 0.424, 0.068).rotation.x = pi / 2
  for (let i = -1; i <= 1; i++) {
    box(p, cream, i * 0.211, 0.47, 0, 0.083, 0.054, i ? 0.62 : 0.75)
    box(p, straw, 0, 0.477, i * 0.211, i ? 0.62 : 0.75, 0.058, 0.081)
  }
}
function beans(p) {
  tube(p, 0xdce4ef, 0, 0.37, 0, 0.329, 0.72)
  tube(p, red, 0, 0.36, 0, 0.334, 0.57)
  tube(p, dark, 0, 0.735, 0, 0.285, 0.04)
  ball(p, cream, 0, 0.362, 0.303, 0.22, 0.18, 0.067)
  for (let i = 0; i < 5; i++)
    ball(p, 0xd04a1c, 0.168 * Math.cos(i * 1.257), 0.747, 0.168 * Math.sin(i * 1.257), 0.11, 0.096, 0.094, 7)
}
function watermelon(p) {
  ball(p, 0x00a551, 0, 0.396, 0, 0.465, 0.415, 0.465)
  for (let i = 0; i < 4; i++) hoop(p, 0x88d936, 0, 0.396, 0, 0.43, 0.044, 14).rotation.y = (i * pi) / 4
}
function barrel(p) {
  tube(p, wood, 0, 0.59, 0, 0.55, 1.13, 0.55, 10)
  for (const y of [0.19, 0.93]) tube(p, 0x423654, 0, y, 0, 0.573, 0.119, 0.573, 10)
  tube(p, 0xef9b47, 0, 1.16, 0, 0.46, 0.032, 0.46, 10)
  for (const x of [-0.177, 0.177]) box(p, wood, x, 1.18, 0, 0.034, 0.02, 0.813)
}
function wagon(p) {
  box(p, wood, 0, 0.822, 0, 1.66, 0.77, 2.36, 0.09)
  for (const s of [-1, 1]) {
    for (const z of [-0.73, 0.73]) {
      const wheel = group(p, 0.89 * s, 0.5, z)
      wheel.rotation.y = pi / 2
      hoop(wheel, dark, 0, 0, 0, 0.416, 0.083, 14)
      for (let j = 0; j < 3; j++) box(wheel, 0xff8d2a, 0, 0, 0, 0.07, 0.76, 0.08).rotation.z = (j * pi) / 3
      ball(wheel, gold, 0, 0, 0, 0.141)
    }
  }
  tube(p, cream, 0, 1.34, 0, 0.853, 2.33, 0.853, 14).rotation.x = pi / 2
  for (const z of [-1.09, 0, 1.09]) hoop(p, 0xce843e, 0, 1.34, z, 0.858, 0.048)
  ball(p, dark, 0, 1.426, 1.172, 0.55, 0.508, 0.048)
  box(p, 0xefa240, 0, 1.083, 1.21, 1.54, 0.183, 0.074)
}
function shop(p, bank) {
  const paint = bank ? teal : red
  box(p, dark, 0, 0.238, 0, 4.18, 0.43, 4, 0.093)
  box(p, paint, 0, 1.735, -0.37, 3.87, 2.88, 3.14, 0.11)
  box(p, dark, 0, 1.44, 1.25, 1.09, 2.08, 0.14)
  for (const s of [-1, 1]) {
    box(p, 0xf89937, s * 0.252, 1.422, 1.35, 0.431, 0.986, 0.13)
    box(p, cream, s * 1.21, 1.61, 1.247, 1, 1.35, 0.13)
    box(p, 0x263664, s * 1.21, 1.61, 1.325, 0.79, 1.16, 0.065)
    box(p, straw, s * 1.21, 1.61, 1.374, 0.076, 1.27, 0.091)
    box(p, straw, s * 1.758, 1.524, 1.86, 0.176, 2.49, 0.17)
  }
  box(p, 0xf09d42, 0, 2.772, 1.62, 4.27, 0.26, 1.19).rotation.x = 0.15
  const roof = group(p)
  roof.userData.biteLayer = true
  box(roof, dark, 0, 3.235, -0.337, 4.2, 0.3, 3.39)
  for (let i = -4; i <= 4; i++)
    box(roof, i % 2 ? wood : 0x98472a, i * 0.446, 3.419, -0.37, 0.422, 0.12, 3.209)
  box(roof, paint, 0, 3.769, 1.14, 3.96, 1.33, 0.31, 0.09)
  box(roof, cream, 0, 4.47, 1.14, 4.16, 0.178, 0.46)
  if (bank) {
    const letters = ['110101110101110', '010101111101101', '101101101101101', '101101110101101']
    // Diagonal stroke of the N.
    box(roof, cream, 0.41, 3.788, 1.34, 0.13, 0.78, 0.08).rotation.z = 0.46
    letters.forEach((glyph, k) => {
      for (let i = 0; i < 15; i++)
        if (glyph[i] === '1')
          box(
            roof,
            cream,
            (k - 1.5) * 0.82 + ((i % 3) - 1) * 0.186,
            4.166 - Math.floor(i / 3) * 0.189,
            1.34,
            0.188,
            0.19,
            0.08,
          )
    })
  } else {
    star(roof, 0, 3.896, 1.403, 0.964)
    for (const s of [-1, 1]) box(roof, cream, s * 1.295, 3.841, 1.345, 0.8, 0.18, 0.12)
  }
}
function waterTower(p) {
  for (const s of [-1, 1]) {
    for (const z of [-1, 1]) box(p, wood, s * 1.32, 2.52, z * 1.32, 0.38, 5.02, 0.38)
    box(p, dark, 0, 2.38, 1.39, 0.233, 4.89, 0.252).rotation.z = s * 0.565
    box(p, dark, 1.39, 2.38, 0, 0.252, 4.89, 0.233).rotation.x = s * 0.565
  }
  const tank = group(p)
  tank.userData.biteLayer = true
  tube(tank, dark, 0, 4.708, 0, 2.38, 0.37)
  tube(tank, teal, 0, 6.11, 0, 1.956, 2.75, 1.956, 18)
  for (const y of [5, 7.25]) tube(tank, cream, 0, y, 0, 2.016, 0.172, 2.016, 18)
  star(tank, 0, 6.114, 1.997, 0.91)
  tube(tank, red, 0, 8.108, 0, 2.371, 1.48, 0.19)
  ball(tank, gold, 0, 8.94, 0, 0.286)
}
function mesa(p) {
  for (let i = 0; i < 5; i++) {
    const rock = group(p)
    if (i) rock.userData.biteLayer = true
    const r = [2.65, 2.23, 2.09, 1.75, 1.94][i]
    tube(
      rock,
      [0xaa3929, 0xe35522, 0xff9a44, 0xd04821, 0xff7d3d][i],
      i * 0.095,
      0.83 + i * 1.65,
      0,
      r,
      1.69,
      r * 0.89,
      7,
    )
  }
}
export const westModels = {
  pie,
  beans,
  watermelon,
  horseshoe,
  barrel,
  wagon,
  sheriff: (p) => shop(p, false),
  bank: (p) => shop(p, true),
  waterTower,
  mesa,
  bandit,
}
