import * as T from 'three'
import { group } from '../fx/core.mjs'
import { vault } from './vault.mjs'
import { crossing } from './crossing.mjs'
import { lake } from './lake.mjs'
import { salt } from './salt.mjs'
import { blocks } from './blocks.mjs'
export function stage(fx) {
  const scene = new T.Scene(),
    level = group(scene, 'Environment')
  scene.add(fx.root)
  const reflection = { value: null },
    refPV = { value: new T.Matrix4() }
  const spec = fx.spec
  function stone(b, wet = 0, parent = level, cast = true, reflect = wet === 0) {
    const m = fx.draw(b.geometry(), 'mesh.vert', 'stone.frag', { wet }, 'solid', {
      parent,
      cast,
      reflect,
      defines: { USE_ATTR: 1 }
    })
    m.material.uniforms.mirrorMap = reflection
    m.material.uniforms.mirrorPV = refPV
    return m
  }
  const s = { scene, fx, level, stone, reflection, refPV, spec }
  ;[court, salt, vault, crossing, lake][spec.index](s)
  if (spec.index !== 3) {
    const sky = fx.draw(new T.SphereGeometry(94, 48, 24), 'mesh.vert', 'horizon.frag', {}, 'solid', {
      parent: level,
      cast: false,
      reflect: false,
      order: 90
    })
    sky.material.side = T.BackSide
  }
  return s
}
function court({ stone, level }) {
  const ground = blocks(),
    walls = blocks(447),
    tiny = blocks(178)
  const angle = -0.718,
    root = group(level, 'Flagstones')
  root.rotation.y = angle
  const { r, block } = ground
  const step = 1.028
  for (let i = -12; i <= 11; i++) {
    for (let j = -8; j <= 10; j++) {
      const x = i * step,
        z = j * step
      block(
        x,
        -r() * 0.019,
        z,
        step - 0.017,
        0.22,
        step - 0.017,
        0,
        0.06,
        0.94 + Math.cos(x * 0.92 + z) * 0.131,
        0,
        1.2
      )
    }
  }
  ground.block(0, -0.067, 1.77, 26, 0.17, 20.5, 2, 0.005, 1, 0, 0)
  stone(ground, 1, root, false, false)
  const baluster = [
    [0.148, 0],
    [0.148, 0.084],
    [0.114, 0.118],
    [0.067, 0.127],
    [0.071, 0.242],
    [0.134, 0.369],
    [0.129, 0.462],
    [0.091, 0.579],
    [0.07, 0.703],
    [0.13, 0.73],
    [0.13, 0.81],
    [0.171, 0.825],
    [0.169, 0.88]
  ]
  const z = -8.36
  for (let i = -12; i < 11; i++) {
    const x = i * 1.24
    walls.block(x, 0.242, z, 1.226, 0.46, 0.55, 1, 0.037)
    const lost = i === 0 || i === 1
    if (!lost) walls.block(x, 1.242, z, 1.237, 0.165, 0.449, 1, 0.033)
    for (let j = 0; j < 3; j++) {
      const p = x + (j - 1) * 0.415
      if (i % 4 === 0 && j === 1) {
        walls.block(p, 1.342, z, 0.525, 1.36, 0.53, 1, 0.029)
        walls.block(p, 1.469, z, 0.691, 0.154, 0.682, 1, 0.025)
        walls.block(p, 0.427, z, 0.573, 0.122, 0.6, 1, 0.02)
      } else walls.turning(p, 0.229, z, lost ? baluster.slice(0, i === 0 ? 3 : 7) : baluster, 1, 12)
    }
  }
  for (let i = -8; i < 10; i++) {
    for (let k = 0; k < 5; k++)
      walls.block(
        -8.76 - k * 0.482,
        (k + 1) * 0.198,
        i * 1.53,
        0.485,
        0.355,
        1.518,
        1,
        0.049,
        0.93,
        0,
        0.64
      )
    walls.block(-13.69, 0.985, i * 1.53, 5.37, 0.378, 1.53, 1, 0.042, 0.85, 0, 0.35)
  }
  for (const x of [-8.99, 8.8]) {
    for (const zz of [-7.77, 2.1, 6.12]) {
      walls.block(x, 0.41, zz, 1.216, 0.55, 1.2, 1)
      walls.block(x, 0.591, zz, 1.05, 0.19, 1.09, 1)
      walls.block(x, 2.463, zz, 0.92, 1.89, 0.944, 1)
      walls.block(x, 2.581, zz, 1.17, 0.127, 1.16, 1)
      for (const side of [-1, 1]) {
        walls.block(x + side * 0.449, 2.287, zz, 0.126, 1.53, 0.666, 1)
        walls.block(x + side * 0.446, 0.864, zz, 0.157, 0.114, 0.718, 1)
        walls.block(x + side * 0.444, 2.356, zz, 0.167, 0.12, 0.724, 1)
      }
    }
  }
  for (let j = 0; j < 621; j++) {
    let x = r() * 16 - 8,
      z1 = -7.88 + r() ** 3 * 5.6
    if (j % 2) {
      const q = x
      x = z1
      z1 = q
    }
    const d = 0.025 + 0.113 * r() ** 3
    tiny.rock(x, -0.008, z1, d, 0.018 + r() * 0.041, d * 0.59, j % 4 === 1 ? 4 : 3, 0.71 + r(), 5, 2)
  }
  for (let j = 0; j < 90; j++) {
    const x = r() * 27 - 13,
      zz = -11 - r() * 7
    walls.rock(x, -12, zz, 1.86 + r() * 2.68, 5.33 + r() * 5.82, 2.43, 1, 0.733, 13, 6)
  }
  const outer = blocks(2163)
  outer.block(-13.23, 0.739, -0.12, 5.94, 9, 27.41, 1, 0.031, 0.64, 0, 0)
  outer.block(-9.91, -0.041, -0.12, 1.91, 8, 27.41, 1, 0.014, 0.64, 0, 0)
  outer.block(-0.64, -0.3, 0.737, 25.04, 9.46, 18.98, 1, 0.064, 0.79, 0, 0)
  for (let j = -7; j <= 6; j++) {
    const z = j * 1.87
    outer.block(-16.12, 1.441, z, 0.613, 1.241, 1.857, 1, 0.036, 0.84, 0, 0)
    if (j % 3 === 0) {
      outer.block(-16.11, 3.61, z, 1.131, 3.117, 1.021, 1, 0.049, 0.9)
      outer.block(-16.11, 3.782, z, 1.391, 0.21, 1.334, 1, 0.048, 0.86)
    }
  }
  for (let s = -9; s <= 8; s++) {
    const z = s * 1.18
    for (const turn of [0, 1]) {
      if (turn && z < -8.12) continue
      const x = turn ? 11.09 : z
      const depth = turn ? z : 10.1
      const angle = turn ? Math.PI / 2 : 0
      const tall = s % 4 === 0
      outer.block(x, 0.48, depth, 1.168, 0.817, 0.676, 1, 0.042, 0.846, angle, 0.35)
      outer.block(x, 0.581, depth, 1.169, 0.153, 0.746, 1, 0.031, 1.12, angle, 0.23)
      if (tall) {
        outer.block(x, 1.119, depth, 0.718, 0.843, 0.83, 1, 0.03, 0.91)
        outer.block(x, 1.251, depth, 0.861, 0.143, 1.048, 1, 0.05, 0.94)
      }
    }
  }
  stone(outer, 0, root, false, false)
  stone(walls, 0, root)
  stone(tiny, 0.1, root, true, false)
}
