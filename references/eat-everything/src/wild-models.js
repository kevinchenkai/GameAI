import * as T from 'three'
import { mesh, group, box, tube, ball, stroke, hoop, bake } from './mesh.js'
import { PI, TAU } from './island.js'

const white = 0xfffafa,
  cream = 0xffeaab,
  sun = 0xffc213,
  orange = 0xff6721,
  red = 0xf82757,
  ink = 0x201837,
  leaf = 0x55cc1d,
  pine = 0x087d55
const wood = 0x944329,
  teal = 0x00d3be,
  plum = 0x8727df,
  snow = 0xebfeff,
  ice = 0x89e7ff,
  blue = 0x1e5bd5
function leaves(p, y, s) {
  const top = group(p, 0, y, 0)
  top.scale.setScalar(s)
  for (let i = 0; i < 7; i++) {
    const arm = group(top)
    arm.rotation.y = (TAU * i) / 7
    ball(arm, i % 2 ? leaf : pine, 0, 0.204, 0.137, 0.094, 0.316, 0.081, 8).rotation.x =
      i % 2 ? 0.92 : 0.477
  }
}
function banana(p) {
  for (const s of [-1, 1]) {
    const b = group(p, 0, 0.176 + s * 0.051, 0.047 * s)
    stroke(b, s > 0 ? 0xffde07 : 0xffa20d, 0.122, [
      [-0.438, 0.283, 0],
      [-0.271, 0.091, 0],
      [0.047, 0.048, 0],
      [0.328, 0.25, 0],
      [0.366, 0.564, 0],
    ])
    ball(b, 0x764219, -0.475, 0.336, 0, 0.056, 0.065, 0.057, 7)
    tube(b, 0x7eb820, 0.366, 0.621, 0, 0.069, 0.191, 0.046, 7)
    b.rotation.z = s * 0.266
  }
}
function melon(p) {
  for (const [r, c, z] of [
    [0.54, pine, 0.101],
    [0.474, 0xd8ff89, 0.111],
    [0.437, 0xff264b, 0.122],
  ]) {
    const o = mesh(p, new T.CylinderGeometry(r, r, z * 2, 21, 1, false, PI / 2, PI), c, 0, 0.564, 0)
    o.rotation.x = -PI / 2
  }
  for (let i = -2; i <= 2; i++)
    for (const s of [-1, 1])
      ball(p, ink, i * 0.144, 0.29 + i * i * 0.047, 0.123 * s, 0.023, 0.043, 0.015, 6)
}
function mango(p) {
  ball(p, 0xff871c, 0, 0.409, 0, 0.399, 0.445, 0.36, 15).rotation.z = -0.4
  ball(p, 0xffca13, 0.066, 0.33, 0.043, 0.348, 0.341, 0.354, 15)
  ball(p, pine, 0.141, 0.895, 0, 0.231, 0.078, 0.087).rotation.z = 0.45
  ball(p, leaf, -0.118, 0.868, 0, 0.196, 0.068, 0.085).rotation.z = -0.354
}
function pineapple(p) {
  ball(p, sun, 0, 0.388, 0, 0.355, 0.397, 0.355, 13)
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8 + j * 0.385,
        r = j === 1 ? 0.346 : 0.302
      const o = box(p, 0xf68e07, Math.sin(a) * r, 0.18 + j * 0.199, Math.cos(a) * r, 0.071, 0.078, 0.033)
      o.rotation.order = 'YXZ'
      o.rotation.y = a
      o.rotation.z = 0.775
    }
  leaves(p, 0.685, 0.978)
}
function face(p, y, z) {
  for (const s of [-1, 1]) {
    const lens = box(p, ink, s * 0.168, y, z, 0.297, 0.191, 0.105, 0.041)
    lens.rotation.z = 0.178 * s
    box(p, white, s * 0.184, y + 0.03, z + 0.054, 0.032, 0.123, 0.015).rotation.z = -0.47
    ball(p, red, s * 0.178, -0.005, 0.058, 0.119, 0.082, 0.176)
  }
  box(p, ink, 0, y, z, 0.093, 0.041, 0.067)
  stroke(p, ink, 0.018, [
    [-0.087, y - 0.135, z],
    [0, y - 0.182, z],
    [0.087, y - 0.135, z],
  ])
}
function king(p) {
  pineapple(p)
  face(p, 0.437, 0.343)
  hoop(p, orange, 0, 0.702, 0, 0.282, 0.051).rotation.x = PI / 2
  for (let i = 0; i < 6; i++)
    ball(
      p,
      i % 2 ? red : sun,
      Math.sin((TAU * i) / 6) * 0.284,
      0.754,
      Math.cos((TAU * i) / 6) * 0.284,
      0.065,
    )
}
function mushroom(p, color) {
  tube(p, cream, 0, 0.404, 0, 0.248, 0.832, 0.177, 9)
  ball(p, color, 0, 0.913, 0, 0.619, 0.433, 0.619, 12)
  for (let i = 0; i < 5; i++) {
    const a = (TAU * i) / 5
    ball(p, white, Math.cos(a) * 0.42, 1.202, Math.sin(a) * 0.42, 0.112, 0.068, 0.112, 7)
  }
  ball(p, white, 0, 1.334, 0, 0.127, 0.044, 0.127, 7)
}
function bongo(p) {
  tube(p, wood, 0, 0.912, 0, 0.624, 1.72, 0.92, 10)
  tube(p, orange, 0, 1.119, 0, 0.777, 0.694, 0.915, 10)
  for (let i = 0; i < 10; i++) {
    const arm = group(p)
    arm.rotation.y = (TAU * i) / 10
    box(arm, sun, 0, 1.016, 0.883, 0.138, 1.423, 0.12).rotation.z = i % 2 ? -0.32 : 0.32
  }
  tube(p, cream, 0, 1.829, 0, 0.979, 0.27, 0.972)
  tube(p, red, 0, 0.244, 0, 0.698, 0.232, 0.715, 10)
}
function foliage(p, h, r) {
  for (let i = 0; i < 6; i++) {
    const a = (TAU * i) / 6
    const q = group(p)
    q.rotation.y = a
    const limb = ball(q, i % 2 ? 0x25a741 : 0x00895c, 0, h, 0.564 * r, 0.48 * r, 0.42 * r, 0.673 * r, 9)
    limb.rotation.x = 0.344
    ball(q, i % 2 ? 0x3bbe35 : 0x88d834, 0, h + 0.243 * r, 0.449 * r, 0.427 * r, 0.385 * r, 0.513 * r, 9)
    ball(q, i % 2 ? red : orange, 0, h - 0.297 * r, 0.867 * r, 0.108 * r, 0.127 * r, 0.114 * r, 7)
  }
  ball(p, 0x98dd28, 0, h + 0.47 * r, 0, 0.599 * r, 0.353 * r, 0.622 * r, 11)
}
function tree(p, high) {
  const h = high ? 7.4 : 3.522
  tube(p, wood, 0, h * 0.456, 0, high ? 1.048 : 0.79, h, 0.422, 10)
  for (let i = 0; i < 5; i++) {
    const arm = group(p)
    arm.rotation.y = (i * TAU) / 5
    tube(arm, 0xb85e31, 0, 0.843, 0.918, 0.449, 2.428, 0.34, 8).rotation.x = -0.727
    if (high) {
      tube(arm, wood, 0, 4.661, 0.78, 0.38, 3.155, 0.217, 8).rotation.x = 0.677
      ball(arm, i % 2 ? pine : leaf, 0, 5.647, 1.633, 1.39, 1.064, 1.179, 10)
    }
  }
  foliage(p, h, high ? 2.56 : 2.043)
}
function hut(p) {
  for (const s of [-1, 1])
    for (const k of [-1, 1]) tube(p, wood, s * 1.213, 0.593, k * 1.213, 0.208, 1.187, 0.189, 8)
  box(p, 0xb65930, 0, 1.209, 0, 3.985, 0.352, 3.942)
  box(p, 0xffb140, 0, 2.224, 0, 3.424, 1.772, 3.371)
  for (let i = 0; i < 4; i++) {
    const wall = group(p)
    wall.rotation.y = (i * PI) / 2
    box(wall, wood, 0, 2.226, 1.734, 1.368, 1.748, 0.168)
    box(wall, ink, 0, 2.04, 1.841, 1.032, 1.429, 0.124)
    box(wall, teal, 0, 2.797, 1.857, 1.148, 0.185, 0.224)
    for (let j = 0; j < 3; j++)
      box(wall, wood, -0.238, 0.225 + j * 0.386, 2.346 - j * 0.227, 1.472, 0.186, 0.354)
  }
  tube(p, pine, 0, 3.62, 0, 2.854, 1.317, 1.073, 8)
  tube(p, leaf, 0, 4.276, 0, 1.961, 1.524, 0.115, 8)
  leaves(p, 4.791, 1.659)
}
function temple(p) {
  const stone = 0x687a71
  for (let i = 0; i < 5; i++) {
    const s = 5.56 - i * 0.732
    box(p, i % 2 ? 0xa4a680 : 0x889986, 0, i * 1.055 + 0.54, 0, s, 1.029, s, 0.09)
    box(p, i % 2 ? pine : stone, 0, i * 1.055 + 1, 0, s + 0.147, 0.198, s + 0.147)
  }
  for (let i = 0; i < 10; i++)
    box(p, 0xc5b372, 0, 0.243 + i * 0.504, 2.609 - i * 0.189, 1.321, 0.498, 1.128)
  box(p, 0xb88a39, 0, 6.08, 0, 2.15, 1.74, 2.15)
  box(p, ink, 0, 5.965, 1.106, 0.799, 1.37, 0.122)
  box(p, sun, 0, 7.038, 0, 2.686, 0.388, 2.675)
  tube(p, orange, 0, 7.821, 0, 1.362, 1.37, 0.24, 4).rotation.y = 0.785
  ball(p, teal, 0, 8.546, 0, 0.395, 0.581, 0.4, 8)
  for (const s of [-1, 1]) {
    leaves(group(p, s * 1.289, 0, 1.74), 2.158, 1.712)
    leaves(group(p, s * 1.29, 0, -1.852), 1.962, 2.385)
  }
}
function flower(p) {
  for (let i = 0; i < 9; i++) {
    const a = (i * TAU) / 9
    const g = group(p)
    g.rotation.y = a
    ball(g, i % 2 ? 0xd435e5 : 0x9631e8, 0, 0.159, 1.017, 0.508, 0.166, 0.858, 10).rotation.x = -0.113
  }
  tube(p, 0x632694, 0, 0.209, 0, 1.123, 0.145, 1.166, 22)
  tube(p, 0xffc31a, 0, 0.291, 0, 0.936, 0.103, 0.938, 22)
  for (const s of [-1, 1])
    for (const k of [-1, 1])
      box(p, 0x581664, s * 0.229, 0.356, k * 0.227, 0.635, 0.05, 0.204).rotation.y = -s * 0.586
}

function pop(p) {
  box(p, 0xd78142, 0, 0.263, 0, 0.134, 0.499, 0.083, 0.039)
  box(p, 0xf82872, 0, 0.684, 0, 0.605, 0.813, 0.306, 0.141, 2)
  box(p, orange, 0, 0.554, 0, 0.612, 0.262, 0.311, 0.05)
  box(p, sun, 0, 0.414, 0, 0.591, 0.224, 0.285, 0.071)
  box(p, 0xffbbd0, -0.16, 0.889, 0.155, 0.058, 0.169, 0.026, 0.012)
}
function cookie(p) {
  const g = group(p, 0, 0.441, 0)
  g.rotation.x = 0.707
  tube(g, 0xb95718, 0, 0, 0, 0.466, 0.172, 0.47, 16)
  ball(g, 0xffaa49, 0, 0.066, 0, 0.471, 0.112, 0.472, 16)
  for (let i = 0; i < 8; i++) {
    const a = i * 2.396,
      r = 0.114 + 0.038 * i
    ball(g, 0x642628, Math.sin(a) * r, 0.159 - r * 0.059, Math.cos(a) * r, 0.056, 0.052, 0.061, 7)
  }
}
function cocoa(p) {
  tube(p, red, 0, 0.397, 0, 0.297, 0.678, 0.392)
  hoop(p, red, 0.361, 0.4, 0, 0.2, 0.064)
  tube(p, snow, 0, 0.744, 0, 0.409, 0.064)
  tube(p, 0x672626, 0, 0.78, 0, 0.327, 0.017)
  for (let j = -1; j <= 1; j++)
    box(
      p,
      j ? white : 0xff99d4,
      j * 0.141,
      0.824,
      Math.sin(j) * 0.077,
      0.159,
      0.146,
      0.131,
      0.031,
    ).rotation.y = j
  for (let j = 0; j < 7; j++)
    ball(
      p,
      white,
      Math.cos((j * TAU) / 7) * 0.351,
      0.485,
      Math.sin((j * TAU) / 7) * 0.351,
      0.043,
      0.048,
      0.043,
      7,
    )
}
function scoop(p) {
  tube(p, 0xc76517, 0, 0.381, 0, 0.047, 0.743, 0.359, 10)
  tube(p, 0xffb351, 0, 0.68, 0, 0.338, 0.165, 0.389, 10)
  for (let j = 0; j < 3; j++)
    tube(p, cream, 0, 0.278 + j * 0.125, 0, 0.176 + 0.048 * j, 0.04, 0.176 + 0.048 * j, 10)
  ball(p, 0x19cecb, 0, 0.874, 0, 0.406, 0.355, 0.405, 14)
  ball(p, 0xfa5796, -0.055, 1.041, 0, 0.341, 0.329, 0.342, 14)
  ball(p, red, -0.098, 1.327, 0, 0.098, 0.095, 0.098)
}
function sundae(p) {
  tube(p, blue, 0, 0.229, 0, 0.288, 0.406, 0.446)
  tube(p, teal, 0, 0.341, 0, 0.435, 0.099, 0.477)
  for (const s of [-1, 1]) ball(p, s > 0 ? 0xff387d : sun, s * 0.205, 0.573, 0, 0.296, 0.268, 0.29)
  ball(p, snow, 0, 0.789, 0, 0.32, 0.306, 0.335, 14)
  ball(p, red, 0, 1.071, 0, 0.136)
  stroke(p, pine, 0.018, [
    [0, 1.12, 0],
    [0, 1.244, 0],
    [0.112, 1.34, 0],
  ])
  face(p, 0.623, 0.357)
}
function snowman(p) {
  ball(p, 0xc9edff, 0, 0.453, 0, 0.533, 0.475, 0.522)
  ball(p, white, 0, 1.009, 0, 0.395, 0.37, 0.39)
  tube(p, red, 0, 0.805, 0, 0.414, 0.124)
  box(p, red, -0.225, 0.601, 0.432, 0.167, 0.417, 0.089)
  for (const s of [-1, 1]) ball(p, ink, 0.155 * s, 1.069, 0.349, 0.056)
  tube(p, orange, 0, 0.977, 0.455, 0.074, 0.226, 0.005).rotation.x = PI / 2
  tube(p, ink, 0, 1.299, 0, 0.42, 0.092)
  tube(p, blue, 0, 1.487, 0, 0.26, 0.378)
}
function cane(p) {
  stroke(p, red, 0.128, [
    [0, 0.051, 0],
    [0, 0.934, 0],
    [0.019, 1.393, 0],
    [0.281, 1.563, 0],
    [0.529, 1.441, 0],
    [0.577, 1.18, 0],
  ])
  for (let i = 0; i < 4; i++) tube(p, white, 0, 0.247 + i * 0.326, 0, 0.133, 0.138)
  tube(p, white, 0.56, 1.319, 0, 0.132, 0.135).rotation.z = -0.23
  tube(p, white, 0.235, 1.559, 0, 0.132, 0.135).rotation.z = 1.635
}
function crystal(p) {
  for (let i = -1; i <= 1; i++) {
    const g = group(p, i * 0.547, 0, 0)
    g.rotation.z = -i * 0.311
    const h = i ? 1.397 : 2.355
    tube(g, i ? 0x706aec : 0x279cff, 0, h / 2, 0, 0.526, h, 0.472, 5)
    tube(g, i ? 0xb9aaff : 0x78eeff, 0, h + 0.439, 0, 0.473, 0.879, 0.001, 5)
  }
}
function sled(p) {
  for (const s of [-1, 1]) {
    box(p, blue, s * 0.543, 0.258, 0, 0.128, 0.193, 2.78, 0.055)
    box(p, red, s * 0.543, 0.383, 1.452, 0.124, 0.208, 0.592, 0.053).rotation.x = -0.616
    for (const k of [-1, 1]) box(p, ink, s * 0.54, 0.493, k * 0.716, 0.12, 0.43, 0.102)
  }
  for (let i = 0; i < 6; i++)
    box(p, i % 2 ? orange : sun, 0, 0.746, i * 0.416 - 1.056, 1.516, 0.132, 0.395, 0.043)
  box(p, red, 0, 0.982, -0.161, 1.138, 0.377, 1.267, 0.071)
  box(p, cream, 0, 1.204, -0.161, 0.201, 0.114, 1.288)
}
function igloo(p) {
  ball(p, 0xb0e6ff, 0, 0.023, 0, 2.534, 2.712, 2.534, 18)
  for (let j = 0; j < 4; j++) {
    const y = 0.573 + j * 0.554
    hoop(p, snow, 0, y, 0, 2.526 * Math.sqrt(1 - (y / 2.704) ** 2), 0.076).rotation.x = PI / 2
  }
  ball(p, snow, 0, 2.426, 0, 1.287, 0.455, 1.278)
  box(p, snow, 0, 0.613, 2.041, 1.765, 1.651, 2.371, 0.412)
  box(p, 0x144385, 0, 0.496, 3.224, 1.241, 1.282, 0.179, 0.077)
  for (const s of [-1, 1]) ball(p, 0x2a9bdd, s * 1.52, 1.46, 1.416, 0.343, 0.361, 0.369)
}
function cabin(p) {
  box(p, orange, 0, 1.63, 0, 4.155, 3.208, 3.702, 0.092)
  for (const s of [-1, 1]) {
    const g = group(p)
    g.rotation.y = (s * PI) / 2
    box(g, blue, 0, 1.693, 2.074, 2.923, 1.323, 0.108)
    for (let i = -1; i <= 1; i++) box(g, 0xffdf48, i * 0.954, 1.695, 2.139, 0.775, 1.069, 0.071)
    box(p, blue, s * 1.33, 1.703, 1.843, 0.931, 1.399, 0.179)
    box(p, sun, s * 1.33, 1.712, 1.963, 0.76, 1.19, 0.096)
    box(p, red, s * 1.148, 3.763, 0, 2.746, 0.434, 4.296).rotation.z = -s * 0.47
    box(p, white, s * 1.148, 4.004, 0, 2.821, 0.271, 4.438, 0.097).rotation.z = -s * 0.47
  }
  box(p, blue, 0, 1.13, 1.931, 1.278, 2.306, 0.324)
  box(p, 0xc7ffff, 0, 1.571, 2.113, 0.788, 0.596, 0.092)
  tube(p, ink, -1.201, 4.43, 0.163, 0.254, 1.814)
  tube(p, red, -1.201, 5.242, 0.163, 0.326, 0.232)
}
function peak(p, flat) {
  if (flat) {
    for (let i = -1; i <= 1; i++) {
      const h = i === 0 ? 8.38 : i > 0 ? 5.124 : 4.437
      tube(p, i === 0 ? 0x309bdb : 0x53d8ed, i * 1.56, h * 0.5, 0, 1.789, h, 1.255, 6)
      tube(p, ice, i * 1.56, h - 0.824, 0, 1.427, 1.946, 1.316, 6)
      tube(p, snow, i * 1.56, h + 0.237, 0, 1.392, 0.438, 1.476, 6)
    }
  } else {
    for (const i of [-1, 1, 0]) {
      const h = i ? 4.912 : 10.632
      const x = i * 1.699
      tube(p, i ? 0x3765a6 : 0x526994, x, h * 0.326, i, 0.3 * h, h * 0.652, h * 0.106, 7)
      tube(p, white, x, h * 0.819, i, h * 0.118, h * 0.362, 0.038, 7)
    }
  }
}
export function makeWildModels() {
  const fs = {
    banana,
    mango,
    melon,
    pineapple,
    king,
    bongo,
    hut,
    temple,
    flower,
    cap: (p) => mushroom(p, red),
    shroom: (p) => mushroom(p, plum),
    canopy: (p) => tree(p, false),
    kapok: (p) => tree(p, true),
    pop,
    cookie,
    cocoa,
    scoop,
    sundae,
    snowman,
    cane,
    crystal,
    sled,
    igloo,
    cabin,
    glacier: (p) => peak(p, true),
    peak: (p) => peak(p, false),
  }
  return Object.fromEntries(Object.entries(fs).map(([k, f]) => [k, bake(f)]))
}
