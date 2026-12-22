import * as T from 'three'
import { paintGround, paintSky, shore } from './terrain.js'
import { random, PI } from './island.js'
import { mesh, group, ball, tex, plain, bake } from './mesh.js'

function streets(c, w) {
  const rnd = random(303),
    k = w / 70
  c.scale(k, k)
  c.translate(35, 35)
  const rect = (color, x, z, s, d, r = 0) => {
    c.fillStyle = color
    if (!r) return c.fillRect(x, z, s, d)
    c.beginPath()
    c.roundRect(x, z, s, d, r)
    c.fill()
  }
  rect('#ffdf89', -35, -35, 70, 70)
  for (let i = 0; i < 3600; i++)
    rect(i % 2 ? '#ecd078' : '#fff5b9', rnd() * 70 - 35, rnd() * 70 - 35, 0.055 + rnd() * 0.098, 0.062)
  rect('#f5c66d', -32, -32, 64, 64, 3.4)
  rect('#9babbd', -31.6, -31.6, 63.2, 63.2, 3.3)
  rect('#6f7ba1', -31.5, -31.5, 63, 63, 3.2)
  const blocks = [
    [-31.45, -24.55],
    [-17.45, -3.55],
    [3.55, 17.45],
    [24.55, 31.45],
  ]
  for (const [x, e] of blocks)
    for (const [z, d] of blocks) {
      const a = e - x,
        b = d - z
      rect('#535f84', x - 0.114, z - 0.071, a + 0.228, b + 0.216, 1.39)
      rect('#fff6e2', x, z, a, b, 1.31)
      rect('#c7c7d9', x + 0.149, z + 0.15, a - 0.3, b - 0.3, 1.155)
      c.save()
      c.clip()
      for (let i = x + 0.19; i < e; i += 1.29)
        for (let j = z + 0.19; j < d; j += 1.29)
          rect(rnd() < 0.28 ? '#eee1dc' : '#e3d9dc', i, j, 1.245, 1.245, 0.045)
      c.restore()
      rect('#47b563', x + 1.12, z + 1.12, a - 2.24, b - 2.24, 0.529)
      rect('#99dc50', x + 1.2, z + 1.2, a - 2.4, b - 2.4, 0.435)
      for (let i = 0; i < a * b * 0.38; i++)
        rect(
          rnd() < 0.5 ? '#b5e952' : '#7dce51',
          x + 1.35 + rnd() * (a - 3),
          z + 1.35 + rnd() * (b - 3),
          0.21,
          0.086,
        )
    }
  for (let dir = 0; dir < 2; dir++) {
    for (let i = -1; i < 2; i++) {
      const lane = i * 21
      for (const [x, e] of blocks) {
        for (let j = x + 0.57; j < e - 0.52; j += 2.18)
          rect('#ffdc73', j, lane - 0.067, 1.02, 0.133, 0.028)
        for (let s of [-1, 1]) {
          rect('#d6dbe6', x + 0.95, lane + s * 3.225, e - x - 1.89, 0.078)
          for (let n = 0; n < 2; n++)
            rect('#5c6d8e', x + 1.96 + n * 1.977, lane + s * 0.814, 0.694, 0.085, 0.032)
          rect('#59607a', x + 1.62, lane + s * 3.001, 0.64, 0.35, 0.05)
          for (let n = 0; n < 4; n++)
            rect('#3a4357', x + 1.683 + n * 0.146, lane + s * 3.001 + 0.058, 0.052, 0.23)
        }
      }
      for (let n = -1; n < 2; n++) {
        for (let side of [-1, 1]) {
          for (let z = -4; z <= 4; z++)
            rect('#f5f3ef', n * 21 + side * 4.347 - 0.61, lane + z * 0.699 - 0.186, 1.22, 0.372, 0.038)
          for (let j = 0; j < 2; j++)
            rect('#ffe069', n * 21 + side * 2.63 - 0.077, lane - 0.068, 0.154, 0.136)
        }
      }
    }
    c.rotate(PI / 2)
  }
}
function water(c, w) {
  const rnd = random(43)
  c.fillStyle = '#24c4ed'
  c.fillRect(0, 0, w, w)
  for (let i = 0; i < 540; i++) {
    const x = rnd() * w,
      y = rnd() * w
    c.fillStyle = ['#46dafa', '#86f4fc', '#16bae4', '#09aedf'][i % 4]
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + 11, y - 1.5)
    c.lineTo(x + 24, y)
    c.lineTo(x + 9, y + 2)
    c.fill()
  }
}
export function coast(scene) {
  const island = group(scene)
  const path = new T.Shape()
  path.moveTo(-31, -35)
  for (const [x, y, cx, cy, ex, ey] of [
    [31, -35, 35, -35, 35, -31],
    [35, 31, 35, 35, 31, 35],
    [-31, 35, -35, 35, -35, 31],
    [-35, -31, -35, -35, -31, -35],
  ]) {
    path.lineTo(x, y)
    path.quadraticCurveTo(cx, cy, ex, ey)
  }
  let current = -1
  const ground = new T.MeshLambertMaterial()
  const road = mesh(island, new T.BufferGeometry(), ground)
  road.rotation.x = -PI / 2
  road.castShadow = false
  const sand = new T.MeshLambertMaterial()
  const base = mesh(island, new T.BufferGeometry(), sand, 0, -2.01, 0)
  base.rotation.x = -PI / 2
  const seaTexture = tex(1024, 1024, water)
  seaTexture.wrapS = seaTexture.wrapT = T.RepeatWrapping
  seaTexture.repeat.set(9, 9)
  const sea = mesh(
    scene,
    new T.PlaneGeometry(420, 420),
    new T.MeshBasicMaterial({ map: seaTexture }),
    0,
    -0.84,
    0,
  )
  sea.rotation.x = -PI / 2
  sea.castShadow = sea.receiveShadow = false
  const sky = tex(1024, 512, () => {})
  scene.background = sky
  const cloudGeo = bake((p) => {
    ball(p, 0xffffff, 0, 0, 0, 3, 0.623, 0.858)
    ball(p, 0xffffff, -0.443, 0.545, 0, 1.32, 1.061, 0.896)
    ball(p, 0xffffff, 1.04, 0.29, 0, 0.977, 0.795, 0.795)
  })
  const clouds = group(scene),
    cloudMat = plain(0xf8ffff)
  for (const [x, y, z, s] of [
    [-9, 6, -13, 1.03],
    [11, 6.4, -13, 1.24],
    [6, 10, -20, 1.3],
    [-18, 12, -21, 0.98],
    [-12, 8, -32, 1.44],
    [20, 10, -29, 1.45],
    [-2, 6, -28, 1.22],
  ]) {
    const o = mesh(clouds, cloudGeo, cloudMat, x, y, z)
    o.scale.setScalar(s)
    o.castShadow = false
  }
  const hills = group(scene)
  for (let i = -6; i <= 6; i++) {
    const o = ball(
      hills,
      i % 2 ? 0x1eacca : 0x4bcee5,
      i * 7,
      -1.79,
      -47 - Math.cos(i) * 5,
      8,
      4 + Math.sin(i * 43) * 3.56,
      5,
      12,
    )
    o.castShadow = false
  }
  function select(map) {
    if (map === current) return
    current = map
    const frame = map ? shore(map) : path
    road.geometry.dispose()
    road.geometry = new T.ShapeGeometry(frame, 48)
    const uv = road.geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 70 + 0.5, uv.getY(i) / 70 + 0.5)
    base.geometry.dispose()
    base.geometry = new T.ExtrudeGeometry(frame, {
      depth: 1.67,
      bevelThickness: 0.293,
      bevelSize: 0.18,
      bevelSegments: 3,
      curveSegments: 48,
    })
    sand.color.set([0xffbb60, 0xf59d42, 0x6397ec, 0xe479af, 0xb33b24, 0x6c4ee1, 0x589ed0, 0xa03f28][map])
    if (ground.map) ground.map.dispose()
    ground.map = tex(2048, 2048, map ? (c, w) => paintGround(c, w, map) : streets)
    ground.needsUpdate = true
    sea.material.color.set([0xffffff, 0x68ffe5, 0xc698fc, 0xcbd1ff, 0xd24c5c, 0x533a97, 0x38679c, 0x6aeaca][map])
    paintSky(sky.image.getContext('2d'), 1024, 512, map)
    sky.needsUpdate = true
    cloudMat.color.set([0xf8ffff, 0xfffae3, 0xe5e0ff, 0xfff1fa, 0xffc781, 0xaba3ff, 0xcce9ff, 0xffdfae][map])
  }
  return { island, sea, clouds, hills, water: seaTexture, select }
}
