import * as T from 'three'
import { group, mesh, box, ball, tube, hoop, stroke } from './mesh.js'
import { PI, TAU } from './island.js'

const snow = 0xfffdf5, ice = 0xb2e0ff, gold = 0xffc319, red = 0xea1237,
  dark = 0x711639, green = 0x009658, deep = 0x005343, biscuit = 0xc36120
const bulbs = [0xff1642, 0xffdf19, 0x2edbff, 0xff78c6]

function gingerbread(p) {
  const g = group(p, 0, 0.52, 0)
  g.rotation.x = -0.85
  ball(g, biscuit, 0, 0.245, 0, 0.245, 0.243, 0.103)
  ball(g, biscuit, 0, -0.092, 0, 0.206, 0.284, 0.096)
  for (const s of [-1, 1]) {
    ball(g, biscuit, s * 0.268, -0.036, 0, 0.202, 0.095, 0.085, 8).rotation.z = s * 0.19
    ball(g, biscuit, s * 0.147, -0.318, 0, 0.111, 0.211, 0.084, 8).rotation.z = s * 0.55
    ball(g, 0x331833, s * 0.085, 0.275, 0.1, 0.026, 0.033, 0.02, 7)
    ball(g, snow, s * 0.336, -0.025, 0.067, 0.022, 0.082, 0.025, 7).rotation.z = s * 0.19
    ball(g, red, s * 0.064, 0.046, 0.102, 0.079, 0.053, 0.031, 7)
  }
  for (let i = -2; i <= 2; i++)
    ball(g, snow, i * 0.04, 0.162 + i * i * 0.008, 0.094, 0.025, 0.018, 0.015, 6)
  for (let i = 0; i < 2; i++) ball(g, i ? green : gold, 0, -0.074 - 0.12 * i, 0.094, 0.04, 0.04, 0.022, 7)
}
function peppermint(p) {
  const g = group(p, 0, 0.48, 0)
  g.rotation.x = -0.91
  tube(g, red, 0, 0, 0, 0.435, 0.19, 0.435, 20).rotation.x = PI / 2
  for (let i = 0; i < 6; i++) {
    const wedge = new T.CircleGeometry(0.421, 4, i * TAU / 6, PI / 6)
    mesh(g, wedge, snow, 0, 0, 0.098)
  }
  hoop(g, snow, 0, 0, 0.069, 0.409, 0.033, 18)
  ball(g, red, 0, 0, 0.098, 0.092, 0.092, 0.036, 8)
}
function bow(p, color, y) {
  for (const s of [-1, 1]) {
    const loop = hoop(p, color, s * 0.165, y, 0, 0.14, 0.057, 10)
    loop.scale.y = 0.66
    loop.rotation.z = s * 0.53
  }
  ball(p, color, 0, y - 0.05, 0, 0.096, 0.094, 0.093, 8)
}
function gift(p, color, ribbon) {
  box(p, color, 0, 0.455, 0, 1, 0.87, 1, 0.066)
  box(p, color, 0, 0.912, 0, 1.09, 0.221, 1.09, 0.04)
  for (let i = 0; i < 2; i++) {
    const band = group(p)
    band.rotation.y = i * PI / 2
    box(band, ribbon, 0, 0.457, 0, 0.177, 0.86, 1.022)
    box(band, ribbon, 0, 0.919, 0, 0.19, 0.234, 1.098)
  }
  bow(p, ribbon, 1.157)
}
function bell(p) {
  ball(p, 0xe5830b, 0, 0.187, 0, 0.127)
  ball(p, gold, 0, 0.539, 0, 0.299, 0.312, 0.299)
  tube(p, gold, 0, 0.424, 0, 0.408, 0.331, 0.282)
  tube(p, 0xffeb62, 0, 0.265, 0, 0.454, 0.094, 0.429)
  ball(p, snow, -0.139, 0.647, 0.241, 0.047, 0.088, 0.022, 7)
  bow(p, red, 0.924)
}
function fir(p, tall = false) {
  const g = group(p)
  g.scale.setScalar(tall ? 2.46 : 0.95)
  tube(g, 0x91472b, 0, 0.367, 0, 0.24, 0.73, 0.191, 8)
  for (let i = 0; i < 3; i++) {
    const r = 1.08 - 0.19 * i, y = 0.55 + i * 0.79
    tube(g, deep, 0, y + 0.04, 0, r, 0.136, r, 10)
    tube(g, i === 1 ? 0x00a45c : 0x007d51, 0, y + 0.687, 0, r, 1.2, 0.01, 10)
    tube(g, snow, 0, y + 0.88, 0, r * 0.826, 0.963, 0.018, 10)
    if (tall || i !== 1) {
      const n = tall ? 11 : 6
      for (let j = 0; j < n; j++) {
        const a = TAU * (j / n + i * 0.055)
        ball(g, bulbs[(i + j) % 4], r * 0.93 * Math.sin(a), y + 0.17, r * 0.93 * Math.cos(a), 0.103, 0.119, 0.103, 6)
      }
    }
  }
  const star = group(g, 0, 3.64, 0)
  star.rotation.x = -0.66
  for (let i = 0; i < 5; i++) {
    const tip = group(star)
    tip.rotation.z = TAU * i / 5
    tube(tip, gold, 0, 0.19, 0, 0.172, 0.402, 0.008, 5)
  }
  ball(star, 0xffec4e, 0, 0, 0, 0.2, 0.2, 0.12, 8)
}
function cottage(p) {
  box(p, biscuit, 0, 1.24, 0, 3.86, 2.48, 3.69, 0.13)
  box(p, snow, 0, 0.15, 0, 4.04, 0.286, 3.86, 0.13)
  const gable = new T.Shape()
  gable.moveTo(-1.95, 2.32)
  gable.lineTo(0, 4.01)
  gable.lineTo(1.95, 2.32)
  gable.closePath()
  mesh(p, new T.ExtrudeGeometry(gable, { depth: 3.65, bevelEnabled: false }), biscuit, 0, 0, -1.825)
  box(p, dark, 0, 0.91, 1.88, 1.123, 1.82, 0.163, 0.08)
  box(p, red, 0, 0.866, 1.96, 0.891, 1.73, 0.14, 0.068)
  hoop(p, green, 0, 1.27, 2.058, 0.223, 0.083, 12)
  ball(p, gold, 0.27, 0.69, 2.08, 0.081)
  for (const s of [-1, 1]) {
    for (const dir of [-1, 1]) {
      box(p, snow, s * 1.194, 1.36, dir * 1.84, 0.942, 1.072, 0.196, 0.072)
      box(p, 0xffcc28, s * 1.194, 1.36, dir * 1.939, 0.75, 0.901, 0.053)
      box(p, dark, s * 1.194, 1.36, dir * 1.98, 0.081, 0.91, 0.052)
      box(p, dark, s * 1.194, 1.36, dir * 1.98, 0.76, 0.081, 0.052)
    }
    tube(p, snow, s * 1.821, 1.27, 1.795, 0.163, 2.4, 0.163, 8)
    for (let j = 0; j < 5; j++) tube(p, red, s * 1.821, j * 0.45 + 0.45, 1.795, 0.167, 0.222, 0.167, 8)
  }
  const roof = group(p)
  roof.userData.biteLayer = true
  for (const s of [-1, 1]) {
    const half = group(roof, 1.06 * s, 3.21, 0)
    half.rotation.z = -s * 0.68
    box(half, red, 0, 0, 0, 2.98, 0.355, 4.28, 0.126)
    box(half, snow, 0, 0.236, 0, 3.07, 0.295, 4.37, 0.14)
    for (let j = 0; j < 6; j++) ball(half, bulbs[j % 4], (j - 2.5) * 0.472, -0.069, 2.153, 0.117, 0.137, 0.109, 7)
  }
  box(roof, 0x9f3733, 1.02, 4.074, -0.831, 0.67, 1.74, 0.716, 0.069)
  box(roof, snow, 1.02, 4.915, -0.831, 0.874, 0.27, 0.91, 0.123)
}
function sleigh(p) {
  for (const s of [-1, 1]) {
    const z = s * 0.297
    stroke(p, gold, 0.035, [[-0.64, 0.086, z], [0.57, 0.086, z], [0.757, 0.212, z], [0.726, 0.328, z], [0.651, 0.294, z]])
    for (const x of [-0.41, 0.403]) box(p, gold, x, 0.18, z, 0.062, 0.238, 0.067)
    box(p, red, -0.02, 0.442, z, 1.175, 0.368, 0.105, 0.052)
    box(p, gold, -0.02, 0.629, z, 1.18, 0.054, 0.125)
    ball(p, gold, -0.01, 0.433, s * 0.366, 0.107, 0.107, 0.031)
  }
  box(p, dark, 0, 0.288, 0, 1.134, 0.12, 0.661)
  box(p, red, -0.57, 0.536, 0, 0.142, 0.572, 0.714, 0.061).rotation.z = 0.18
  box(p, gold, -0.625, 0.819, 0, 0.183, 0.065, 0.75)
  box(p, red, 0.531, 0.44, 0, 0.138, 0.393, 0.639, 0.064)
  for (const [x, z, size, color] of [[-0.245, 0, 0.52, green], [0.212, -0.11, 0.398, 0x0981ee], [0.277, 0.175, 0.29, 0xff3790]]) {
    const g = group(p, x, 0.524, z)
    g.scale.setScalar(size)
    gift(g, color, gold)
  }
}
export const christmasModels = {
  gingerbread, peppermint, goldBell: bell, gingerHouse: cottage, sleigh,
  gift: (p) => gift(p, red, gold),
  greenGift: (p) => gift(p, green, red),
  pine: (p) => fir(p),
  festiveTree: (p) => fir(p, true),
}
