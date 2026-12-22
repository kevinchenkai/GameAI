import * as T from 'three'
import { PI, TAU, mix, clamp } from './island.js'
import { bake, group, ball, box, mesh, plain, shiny, softShadow, tube, stroke } from './mesh.js'
import { heroes } from './adventure.js'
import { stetson } from './west-models.js'

// Conform the mouth, tongue and lip to the front of the round body.
const skin = (x, y) => 0.88 * Math.sqrt(Math.max(0.035, 1 - x * x - (y / 0.947) ** 2))
function patch(parent, color, w, h, cx, cy, lift, smile = 0) {
  const n = 64,
    rings = 10,
    pts = [],
    ix = []
  for (let j = 0; j <= rings; j++) {
    for (let i = 0; i < n; i++) {
      const a = (TAU * i) / n,
        f = j / rings
      const x = Math.cos(a) * f * w + cx,
        y = cy + Math.sin(a) * f * h + smile * x * x
      pts.push(x, y, skin(x, y) + lift)
      const k = j * n + i,
        m = j * n + ((i + 1) % n)
      if (j) ix.push(k - n, k, m, m, m - n, k - n)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  geo.setIndex(ix)
  geo.computeVertexNormals()
  return mesh(parent, geo, plain(color))
}
// The six heroes share one knitted cap mesh, with the brim just behind the eyes.
let cap, cowboyHat
function santaHat(p) {
  const red = 0xf31937, white = 0xfffbef
  tube(p, red, 0, 1.137, -0.18, 0.628, 0.609, 0.28, 20).scale.z *= 0.79
  ball(p, red, 0.125, 1.365, -0.172, 0.349, 0.212, 0.231)
  ball(p, red, 0.382, 1.295, -0.112, 0.366, 0.155, 0.16).rotation.z = -0.59
  for (let i = 0; i < 15; i++) {
    const a = i * TAU / 15
    ball(p, white, 0.58 * Math.sin(a), 0.912, -0.194 + 0.412 * Math.cos(a), 0.155, 0.135, 0.141, 9)
  }
  ball(p, white, 0.708, 1.104, -0.056, 0.19, 0.193, 0.18, 14)
}

export function creature(scene, index = 0) {
  const style = heroes[index]
  const pink = shiny(style.skin, 0x271821, 34),
    berry = shiny(style.feet, 0x260815, 23)
  const pearl = shiny(0xfff9eb, 0x231728, 19)
  const pupil = shiny(0x170e30, 0x331f50, 72)
  const root = group(scene),
    head = group(root)
  const shadow = mesh(scene, new T.PlaneGeometry(1, 1), softShadow())
  shadow.rotation.x = -PI / 2
  const face = group(head),
    eyes = [],
    arms = [],
    feet = []
  ball(face, pink, 0, 0, 0, 1, 0.947, 0.88, 56)
  const outfit = group(face)
  cap ??= bake(santaHat)
  const hat = mesh(face, cap, shiny(0xffffff))
  hat.material.vertexColors = true
  hat.rotation.z = 0.095
  hat.visible = false
  const flaps = []
  for (const s of [-1, 1]) {
    if (index === 1) {
      // Sprout's fanned leaves, orange ears and spotted cheeks
      const fan = group(outfit, 0.56 * s, 0.47, -0.065)
      flaps.push({ fan, s })
      for (let j = 0; j < 4; j++) {
        const sprig = group(fan)
        sprig.rotation.z = -s * (0.426 + j * 0.552)
        const a = ball(
          sprig,
          [0x1eae71, 0x03c492, 0x14916c, 0x64bf36][j],
          0,
          0.358,
          0,
          0.189,
          0.496 - j * 0.027,
          0.089,
          14,
        )
        ball(sprig, 0xbaff4f, 0, 0.31, 0.086, 0.026, 0.332, 0.021, 9)
      }
      ball(outfit, 0xff831b, 0.835 * s, 0.323, 0.123, 0.171, 0.229, 0.15, 18)
      ball(outfit, 0xffdb31, 0.86 * s, 0.339, 0.232, 0.079, 0.146, 0.059)
      for (let j = 0; j < 3; j++)
        ball(
          outfit,
          0xfaf55e,
          (0.849 + j * 0.026) * s,
          -0.027 - j * 0.099,
          0.437 - j * 0.087,
          0.047,
          0.054,
          0.058,
        )
    }
    if (index === 2) {
      // Flurry's snow ruff, curled horns, and little earmuffs
      for (let i = 0; i < 9; i++) {
        const u = 0.118 + i * 0.341
        ball(outfit, pearl, 0.91 * Math.sin(u) * s, 0.882 * Math.cos(u), -0.069, 0.25, 0.233, 0.241, 16)
      }
      const fan = group(outfit, 0.663 * s, 0.58, 0)
      flaps.push({ fan, s })
      stroke(fan, 0x5741c6, 0.117, [
        [0, 0, 0],
        [0.326 * s, 0.036, 0.094],
        [0.467 * s, 0.276, 0.128],
        [0.436 * s, 0.526, 0.146],
      ])
      for (let j = 0; j < 2; j++)
        tube(fan, 0xb999ff, 0.46 * s, 0.32 + 0.131 * j, 0.127, 0.127, 0.068, 0.127, 14)
      tube(fan, 0x5f50ce, 0.413 * s, 0.584, 0.145, 0.122, 0.218, 0.006).rotation.z = 0.33 * s
      ball(outfit, 0x2864d9, s * 0.984, 0.055, 0.038, 0.172, 0.306, 0.251, 24)
      ball(outfit, 0x83f9ff, s * 1.05, 0.077, 0.159, 0.124, 0.193, 0.177, 18)
      ball(outfit, 0xff82a9, 0.785 * s, 0.18, 0.514, 0.102, 0.058, 0.033, 18)
    }
    if (index === 4) {
      // A mint saltwater taffy with crimped candy wrappers and little sprinkles.
      const fan = group(outfit, s * 0.849, 0.331, -0.05)
      flaps.push({ fan, s })
      for (let i = -1; i <= 1; i++) {
        const fold = group(fan)
        fold.rotation.z = s * (0.45 + i * 0.47)
        ball(fold, i === 0 ? 0xffc213 : 0xff579e, 0.329 * s, 0, 0, 0.359, 0.208, 0.152, 13)
        ball(fold, 0xffefcf, 0.444 * s, 0, 0.137, 0.052, 0.174, 0.042, 9)
      }
      ball(fan, 0x8e3ac9, 0.065 * s, 0.015, 0.105, 0.128, 0.23, 0.153)
      for (let j = 0; j < 3; j++)
        box(
          outfit,
          [0xff1775, 0xffce00, 0x28ffff][j],
          s * (0.755 + j * 0.061),
          0.341 - j * 0.127,
          0.486 - j * 0.064,
          0.096,
          0.04,
          0.047,
          0.012,
        ).rotation.z = s * (j % 2 ? 0.63 : -0.59)
    }
    if (index === 5) {
      const antenna = group(outfit, s * 0.629, 0.55, 0)
      flaps.push({ fan: antenna, s })
      stroke(antenna, 0x412385, 0.065, [
        [0, 0, 0],
        [s * 0.163, 0.408, 0],
        [s * 0.426, 0.566, 0],
      ])
      ball(antenna, 0x35ffc2, 0.45 * s, 0.574, 0.01, 0.164)
      ball(antenna, 0xd2fff7, 0.406 * s, 0.652, 0.124, 0.041)
      for (let j = 0; j < 2; j++) {
        const f = ball(
          outfit,
          j ? 0x469aff : 0x18e7da,
          s * (j ? 0.983 : 1.08),
          j ? 0.029 : 0.236,
          -0.085,
          0.369,
          0.131,
          0.09,
          12,
        )
        f.rotation.z = s * (j ? -0.13 : 0.387)
      }
      ball(outfit, 0xffcf30, 0.799 * s, 0.237, 0.461, 0.077, 0.043, 0.033)
    }
    if (index === 3) {
      // Gold dragon with a pair of violet bat wings and a ruby crown
      const fan = group(outfit, 0.815 * s, 0.061, -0.2)
      flaps.push({ fan, s })
      for (let i = 0; i < 3; i++) {
        const wing = group(fan)
        wing.rotation.z = -s * (0.888 + i * 0.382)
        ball(wing, 0x5425ac, 0, 0.432, 0, 0.163, 0.531 - i * 0.113, 0.089)
        ball(wing, 0xc277ff, 0, 0.421, 0.052, 0.131, 0.471 - i * 0.116, 0.054)
      }
      tube(outfit, 0xf07b18, s * 0.719, 0.714, 0.025, 0.186, 0.69, 0.019).rotation.z = -s * 0.502
      ball(outfit, 0xffde24, 0.876 * s, 0.991, 0.022, 0.074)
    }
  }
  if (index === 3) {
    const crown = group(outfit, 0, 1.023, -0.072)
    crown.rotation.z = -0.112
    tube(crown, 0xff8819, 0, 0.068, 0, 0.31, 0.222, 0.348, 10)
    tube(crown, 0xffea2a, 0, 0.123, 0, 0.348, 0.167, 0.361, 10)
    for (let i = 0; i < 7; i++) {
      const a = (i * TAU) / 7,
        x = 0.285 * Math.sin(a),
        z = 0.285 * Math.cos(a)
      tube(crown, 0xffbd00, x, 0.261, z, 0.127, 0.239, 0.017, 5)
      ball(crown, 0xf32b56, x, 0.369, z, 0.043)
    }
    ball(crown, 0xf73645, 0, 0.135, 0.36, 0.079, 0.085, 0.042)
  }
  const jaw = group(face)
  // Mouth is modelled in layers so the bite reads clearly at any camera distance.
  patch(jaw, style.rim, 0.868, 0.658, 0, -0.103, 0.013, 0.138)
  patch(jaw, 0x661038, 0.84, 0.623, 0, -0.104, 0.029, 0.138)
  patch(jaw, 0x240f31, 0.812, 0.59, 0, -0.097, 0.044, 0.138)
  patch(jaw, 0x4f123a, 0.64, 0.325, 0, -0.291, 0.055, 0.11)
  patch(jaw, 0xf33761, 0.555, 0.206, 0, -0.447, 0.07, 0.115)
  patch(jaw, 0xff7192, 0.241, 0.077, -0.203, -0.349, 0.081, 0.034)
  for (let i = 0; i < 6; i++) {
    const a = [-1.021, -0.634, -0.218, 0.218, 0.634, 1.021][i]
    const x = 0.812 * Math.sin(a),
      y = -0.089 + 0.56 * Math.cos(a) + 0.138 * x * x
    const o = box(
      jaw,
      pearl,
      x,
      y - 0.054,
      skin(x, y - 0.054) + 0.06,
      i === 0 || i === 5 ? 0.202 : 0.31,
      i === 0 || i === 5 ? 0.242 : 0.206,
      0.157,
      0.066,
      3,
    )
    o.rotation.order = 'YXZ'
    o.rotation.y = x * 0.942
    o.rotation.z = -x * 0.74
    o.rotation.x = -0.17
  }
  for (const s of [-1, 1]) {
    if (index) {
      const fang = tube(
        jaw,
        pearl,
        s * 0.638,
        0.124,
        0.771,
        index === 2 ? 0.113 : 0.011,
        0.291,
        index === 2 ? 0.012 : 0.096,
        12,
      )
      if (index === 2) fang.position.y = -0.244
      fang.rotation.z = s * (index === 2 ? 1 : -1) * 0.24
    }
    for (const [x, y, w, h] of [
      [0.509, -0.443, 0.191, 0.202],
      [0.326, -0.562, 0.204, 0.173],
    ]) {
      const o = box(jaw, pearl, x * s, y, skin(x * s, y) + 0.071, w, h, 0.143, 0.054, 2)
      o.rotation.order = 'YXZ'
      o.rotation.y = x * s * 0.99
      o.rotation.z = x * s * 0.92
      o.rotation.x = 0.39
    }
    const eye = group(face, 0.356 * s, s === 1 ? 0.757 : 0.795, 0.284)
    const size = s === 1 ? 0.339 : 0.365
    ball(eye, pearl, 0, 0, 0, size, size * 1.08, size, 32)
    const look = group(eye, -s * 0.044, 0.019, 0.266)
    ball(look, pupil, 0, 0, 0, 0.186, 0.225, 0.122, 28)
    ball(look, plain(0xffffff), -0.06, 0.078, 0.107, 0.051, 0.061, 0.021)
    ball(look, plain(0xffffff), 0.067, -0.067, 0.112, 0.021, 0.021, 0.011)
    eyes.push({ eye, look, s })
    // cheek dimples and chunks of reflected light on the gum
    for (let j = 0; j < 3; j++) {
      const x = s * (0.792 + j * 0.058),
        y = 0.235 - (j % 2) * 0.086 - j * 0.056
      ball(face, style.rim, x, y, skin(x, y) + 0.021, 0.024, 0.022, 0.026, 8)
    }
    const arm = group(head, 0.81 * s, -0.125, -0.02)
    ball(arm, pink, 0.293 * s, 0, 0, 0.352, 0.176, 0.174, 18)
    ball(arm, pink, 0.478 * s, 0.008, 0.019, 0.207, 0.211, 0.204, 18)
    arms.push({ arm, s })
    const foot = group(head, s * 0.493, -0.689, 0.014)
    ball(foot, berry, 0, -0.104, 0.092, 0.334, 0.219, 0.392, 24)
    feet.push({ foot, s })
  }
  for (const [x, y, w] of [
    [-0.623, 0.49, 0.081],
    [-0.749, 0.388, 0.032],
  ]) {
    ball(face, plain(style.glass), x, y, skin(x, y) + 0.012, w, 0.031, 0.034).rotation.z = 0.631
  }
  function pose({
    time: t,
    r,
    x,
    y,
    z,
    angle,
    yaw,
    move,
    open,
    bounce,
    roll,
    walk,
    hover = 0,
    lookX = 0,
    lookY = 0,
    ending = 0,
    ground = 0,
    holiday = false,
    cowboy = false,
  }) {
    hat.visible = holiday || cowboy
    if (cowboy) {
      cowboyHat ??= bake(p => stetson(group(p, 0, 1.075, -0.24)))
      hat.geometry = cowboyHat
    } else hat.geometry = cap
    outfit.visible = !(hat.visible && index === 3)
    root.position.set(x, y, z)
    root.scale.setScalar(r)
    shadow.position.set(x, ground + 0.032, z)
    shadow.visible = ending === 0
    shadow.scale.set(r * 3.02, r * 2.25, 1)
    shadow.material.opacity = 0.91 - hover * 0.38
    head.rotation.order = 'YXZ'
    head.rotation.set(-angle, yaw, roll)
    head.scale.set(1 - bounce * 0.4, 1 + bounce, 1 - bounce * 0.18)
    const shut = 1 - open
    jaw.scale.set(1 - 0.14 * shut, 1 - 0.787 * shut, 1 - 0.111 * shut)
    jaw.position.set(0, -0.081 * shut, 0.115 * shut)
    const blink = clamp((Math.cos(t * 1.62) - 0.996) * 258)
    for (const { eye, look, s } of eyes) {
      eye.scale.y = (1 - blink * 0.92) * (1 + bounce * 0.31)
      look.position.set(-s * 0.045 + lookX * 0.074, lookY * 0.074 + 0.011, 0.279)
    }
    for (const { fan, s } of flaps)
      fan.rotation.z = s * Math.sin(t * (index === 3 ? 9 : 4)) * (index === 3 ? 0.16 : 0.044)
    for (const { arm, s } of arms) {
      arm.rotation.z = s * (0.197 + hover * 0.39 + 0.181 * Math.sin(t * 4.4 + s) - move * 0.53)
      arm.rotation.y = move * Math.cos(walk) * 0.61
    }
    for (const { foot, s } of feet) {
      foot.position.z = 0.023 + s * (0.158 * hover + Math.sin(walk) * move * 0.351)
      foot.rotation.x = -0.22 - s * (0.224 * hover + Math.sin(walk) * move * 0.74)
    }
  }
  // Follow the actual jaw through turns, jumps and squash, including during a dash.
  function mouthPosition(out) {
    return jaw.localToWorld(out.set(0, -0.12, 1.04))
  }
  return { root, shadow, pose, mouthPosition }
}
