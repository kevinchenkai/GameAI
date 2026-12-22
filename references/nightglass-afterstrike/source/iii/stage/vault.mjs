import * as T from 'three'
import { V, smooth, kick } from '../fx/math.mjs'
import { vaultCenter, vaultAngle } from '../fx/seam.mjs'
import { group } from '../fx/core.mjs'
import { flare } from '../fx/particles.mjs'
import { blocks } from './blocks.mjs'
export function vault({ fx, stone, level }) {
  const room = group(level, 'Vault')
  room.rotation.y = vaultAngle
  room.position.copy(vaultCenter)
  const floor = blocks(985),
    masonry = blocks(311),
    decor = blocks(6724)
  const { r } = floor
  const step = 1.192
  for (let i = -11; i < 13; i++) {
    for (let j = -15; j <= 10; j++) {
      const x = (i + 0.5) * step,
        z = j * step
      const center = (i === 0 || i === -1) && j >= -6 && j <= 5
      const set = center ? blocks(i * 55 + j + 1990) : floor
      set.block(
        center ? 0 : x,
        -0.014 * r(),
        center ? 0 : z,
        step - 0.018,
        0.517,
        step - 0.025,
        0,
        0.073,
        0.864 + r() * 0.351,
        0.009 * r(),
        0.98
      )
      if (!center) continue
      const m = stone(set, 0.97, room, true, false),
        sign = i === 0 ? 1 : -1
      const h = 0.081 + r() * 0.049
      const t = 82.1 + 1.16 * (j + 6) + r() * 0.707
      const fade = smooth(6.55, 4.63, Math.abs(j + 0.28))
      fx.on((f) => {
        const preload = smooth(27, 64, f) * 0.039
        const s = smooth(t, t + 3.41, f)
        const u = kick(f - t, 4.57) * Math.sin((f - t) * 0.95)
        m.position.set(
          x + sign * fade * (preload + s * 0.107 + u * 0.041),
          fade * (s * h * 0.38 + u * 0.137),
          z
        )
        m.rotation.z = -0.772 * sign * fade * (h * s + u * 0.104)
        m.rotation.x = fade * (u * 0.08 + 0.013 * s * sign)
      })
    }
  }
  floor.block(-6.5, -0.129, 0, 12.81, 0.31, 34, 2, 0.031, 1, 0, 0)
  floor.block(6.5, -0.129, 0, 12.81, 0.31, 34, 2, 0.031, 1, 0, 0)
  floor.block(0, -0.418, 0, 0.62, 0.137, 36, 2, 0.011, 1, 0, 0)
  stone(floor, 0.982, room, false, false)
  for (let j = -12; j <= 8; j++) {
    for (let k = 0; k < 5; k++) {
      masonry.block(
        -10.53 - k * 0.471,
        0.219 * (k + 1),
        j * 1.72,
        0.476,
        0.341,
        1.69,
        1,
        0.027,
        1.24,
        0,
        0.397
      )
    }
    masonry.block(-16.41, 1.087, j * 1.72, 7.63, 0.431, 1.712, 1, 0.03, 1.24, 0, 0.26)
    for (let i = 0; i < 7; i++)
      masonry.block(-19.72, 1.64 + i * 0.64, j * 1.72, 0.67, 0.638, 1.7, 1, 0.031, 1, 0, 0)
  }
  for (let j = -13; j <= 13; j++) {
    masonry.block(j * 1.42, 1.047, -14.38, 1.418, 1.286, 4.63, 1, 0.04, 1, 0, 0.26)
    for (let i = 0; i < 7; i++)
      masonry.block(j * 1.42, 1.69 + i * 0.68, -16.62, 1.4, 0.676, 0.67, 1, 0.023, 0.89, 0, 0)
  }
  const profile = [
    [0.541, 0],
    [0.54, 0.17],
    [0.49, 0.28],
    [0.484, 0.62],
    [0.459, 0.74],
    [0.473, 0.81],
    [0.476, 0.891],
    [0.398, 0.981],
    [0.382, 4.739],
    [0.46, 4.89],
    [0.506, 5.26]
  ]
  for (const [x, z] of [
    [-13.27, -12],
    [-13.27, -5.18],
    [-13.27, 2.06],
    [-13.27, 9.14],
    [-6.63, -13.32],
    [0.163, -13.32],
    [7, -13.32],
    [13.74, -13.32]
  ]) {
    masonry.block(x, 1.414, z, 1.98, 0.38, 1.98, 1, 0.061)
    masonry.block(x, 1.738, z, 1.84, 0.383, 1.84, 1, 0.038)
    masonry.block(x, 1.859, z, 1.972, 0.17, 1.967, 1, 0.039)
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        masonry.turning(x + a * 0.433, 1.842, z + b * 0.433, profile, 1, 14, 1.09)
  }
  for (const [x, y, z] of [
    [-17.12, 2.13, -3.2],
    [-10, 2.112, -15.58],
    [-3.34, 2.19, -14.29],
    [3.62, 2.17, -14.51]
  ]) {
    decor.turning(
      x,
      y - 1.08,
      z,
      [
        [0.31, 0],
        [0.21, 0.12],
        [0.086, 0.2],
        [0.08, 0.63],
        [0.274, 0.78],
        [0.34, 0.98],
        [0.26, 1.04]
      ],
      1
    )
    const glow = flare(fx, [1, 0.442, 0.119], 0.17)
    const flame = fx.draw(new T.PlaneGeometry(0.491, 0.777), 'mesh.vert', 'flame.frag', {}, 'add', {
      parent: room,
      cast: false,
      order: 18
    })
    flame.position.set(x, y + 0.251, z)
    flame.rotation.y = 0.734
    room.updateMatrixWorld()
    const p = V(x, y, z).applyMatrix4(room.matrixWorld)
    fx.on((f) => {
      glow(
        p,
        level.visible ? 3.44 + 0.47 * Math.sin(f * 0.716 + z) + 0.221 * Math.cos(f * 0.517) : 0,
        1.634
      )
    })
  }
  for (let i = 0; i < 273; i++) {
    const x = -10.41 + r() ** 3 * 1.17,
      z = r() * 25 - 13,
      a = 0.014 + r() ** 3 * 0.142
    decor.rock(x, -0.024, z, a, 0.038 + a * 0.65, a * 1.41, 1, 1, 5, 2)
  }
  const gallery = blocks(576)
  for (let j = -10; j <= 10; j++) {
    const w = j * 1.62
    for (const turn of [0, 1]) {
      const x = turn ? 15.64 : w,
        z = turn ? w : 13.37
      const yaw = turn ? Math.PI * 0.5 : 0
      gallery.block(x, -0.131, z, 1.638, 1.236, 4.11, 1, 0.027, 0.7, yaw, 0)
      gallery.block(x, 0.461, z, 1.631, 0.791, 2.131, 1, 0.033, 0.68, yaw, 0)
      gallery.block(x, 1.07, z, 1.631, 0.711, 1.546, 1, 0.047, 0.97, yaw, 0.13)
      gallery.block(x, 1.228, z, 1.631, 0.169, 1.81, 1, 0.037, 1.12, yaw, 0.23)
      if (j % 3 === 0) {
        gallery.block(x, 1.402, z, 1.241, 0.417, 1.47, 1, 0.042, 1, yaw, 0.42)
        gallery.turning(x, 1.398, z, profile, 1, 16, 1.07)
      }
      gallery.block(
        x + turn * 2.46,
        8.276,
        z + (1 - turn) * 2.53,
        1.648,
        8.96,
        0.861,
        1,
        0.028,
        0.66,
        yaw,
        0
      )
    }
  }
  stone(gallery, 0, room, false, false)
  stone(masonry, 0, room)
  stone(decor, 0, room)
}
