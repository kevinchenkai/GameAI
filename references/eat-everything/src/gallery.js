import * as T from 'three'
import { group, mesh, ball, tube } from './mesh.js'
import { creature } from './creature.js'
import { heroes } from './adventure.js'
import { badges } from './progress.js'

// Render small transparent portraits once, using the same renderer and models as play.
export function gallery(gl, scene, geo, mat, shopMat) {
  const portraits = heroes.map((_, i) => creature(scene, i))
  const stage = new T.Scene()
  stage.add(new T.HemisphereLight(0xfffdff, 0xffe1ff, 2.07))
  const key = new T.DirectionalLight(0xfff6e6, 2.51)
  key.position.set(-4, 9, 6)
  stage.add(key)
  const canvas = gl.domElement
  const n = Math.min(canvas.width, canvas.height, 320)
  const ico = document.createElement('canvas')
  ico.width = ico.height = n
  const pen = ico.getContext('2d')
  gl.setViewport(0, 0, n / gl.getPixelRatio(), n / gl.getPixelRatio())
  function shot(camera) {
    gl.render(stage, camera)
    pen.clearRect(0, 0, n, n)
    pen.drawImage(canvas, 0, canvas.height - n, n, n, 0, 0, n, n)
    return ico.toDataURL()
  }
  const pictures = portraits.map((hero, i) => {
    const a = [1.34, 1.34, 1.34, 1.54, 1.58, 1.452][i]
    const camera = new T.OrthographicCamera(-a, a, a, -a, 0.01, 20)
    camera.position.set(0, 0.09, 6)
    stage.add(hero.root)
    hero.pose({
      time: 1,
      r: 1,
      x: 0,
      y: 0,
      z: 0,
      angle: 0.09,
      yaw: -0.113,
      roll: -0.1,
      move: 0,
      walk: 0,
      open: 1,
      bounce: 0,
      hover: 0.17,
    })
    const img = shot(camera)
    scene.add(hero.root)
    hero.root.visible = hero.shadow.visible = false
    return img
  })
  const sets = [
    [
      ['aqua', -1.9, 0.062, -2, 0.83],
      ['donutShop', 2, 0.05, 0.25, 0.83],
      ['palm', -4, 0.05, 0.34, 1.28],
      ['cab', -0.89, 0.188, 3.131, 1.26, -1.05],
    ],
    [
      ['temple', 0, 0.098, -1.42, 1.07, 0.206],
      ['canopy', -3.816, 0.05, -0.2, 0.98],
      ['palm', 3.538, 0.08, 1.3, 1.4],
      ['cap', -1.871, 0.014, 3.3, 1.31],
      ['bongo', 2.341, 0.082, 3.13, 0.84],
    ],
    [
      ['peak', -1.438, 0.07, -2.114, 0.879],
      ['glacier', 2.596, 0.071, -1.931, 0.693],
      ['igloo', 0.77, 0.082, 1.656, 0.97],
      ['snowman', -2.952, 0.051, 2.54, 1.54],
    ],
    [
      ['candyCastle', -1.341, 0.05, -1.65, 0.97],
      ['cakeShop', 2.22, 0.1, 1.32, 0.89],
      ['lolly', -3.327, 0.112, 1.73, 1.72],
      ['drop', -0.659, 0.04, 3.23, 1.65],
    ],
    [
      ['volcano', -1.16, 0.043, -1.99, 1.041],
      ['tacoStand', 1.718, 0.066, 1.586, 0.866],
      ['cactusBloom', -3.2, 0.09, 1.3, 1.34],
      ['sauce', -1.382, 0.036, 3.27, 1.41],
    ],
    [
      ['rocket', 1.467, 0.077, -1.93, 0.966],
      ['lab', -1.38, 0.11, 1.56, 0.961],
      ['satellite', 3.611, 0.05, 1.4, 0.86],
      ['beacon', 1.148, 0.061, 3.339, 1.23],
    ],
    [
      ['festiveTree', -1.95, 0.1, -0.92, 0.944],
      ['gingerHouse', 1.995, 0.104, 0.46, 1.063],
      ['greenGift', 1.455, 0.076, 3.33, 1.221, -0.23],
      ['gift', -0.615, 0.076, 3.22, 1.91, 0.31],
    ],
    [
      ['waterTower', -2.05, 0, -1.7, 0.96],
      ['sheriff', 1.87, 0.05, 1.16, 0.93],
      ['cactusBloom', -3.44, 0.07, 1.66, 1.36],
      ['wagon', -1.05, 0.14, 3.05, 1.23, -0.4],
    ],
  ]
  const maps = sets.map((list, i) => {
    const platform = group(stage)
    tube(
      platform,
      [0xf8ad47, 0xd07834, 0x3286da, 0xee628c, 0xa82441, 0x493898, 0x4f96c8, 0xb24823][i],
      0,
      -0.641,
      0,
      4.811,
      1.228,
      5.457,
      12,
    )
    tube(
      platform,
      [0xffeaad, 0x87d433, 0xecfdff, 0xffc6ed, 0xff9d33, 0x8475dd, 0xf3ffff, 0xffce6b][i],
      0,
      -0.04,
      0,
      5.562,
      0.227,
      5.59,
      12,
    )
    for (const [k, x, y, z, s, r = 0.04] of list) {
      const ob = mesh(platform, geo[k], geo[k].hasAttribute('uv') ? shopMat : mat, x, y, z)
      ob.scale.setScalar(s)
      ob.rotation.y = r
    }
    const camera = new T.OrthographicCamera(-6.8, 6.8, 6.8, -6.8, 0.1, 80)
    camera.position.set(7, 12, 21)
    camera.lookAt(0, 3.04, 0)
    const img = shot(camera)
    stage.remove(platform)
    return img
  })
  const stamps = {}
  for (const { art } of badges) {
    if (art === 'clock') continue
    const obj = mesh(stage, geo[art], mat)
    const bounds = new T.Box3().setFromObject(obj)
    obj.position.sub(bounds.getCenter(new T.Vector3()))
    const { x, y, z } = bounds.getSize(new T.Vector3())
    const a = Math.max(x, y, z) * 0.61
    const camera = new T.OrthographicCamera(-a, a, a, -a, 0.01, 20)
    camera.position.set(0.6, art === 'donut' || art === 'melon' ? 3.85 : 1.05, 5)
    camera.lookAt(0, 0, 0)
    stamps[art] = shot(camera)
    stage.remove(obj)
  }
  gl.setViewport(0, 0, canvas.width / gl.getPixelRatio(), canvas.height / gl.getPixelRatio())
  return { portraits, pictures, maps, stamps }
}
