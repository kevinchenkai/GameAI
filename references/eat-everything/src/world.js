import * as T from 'three'
import { levels, clamp, PI, TAU, mix, biteDuration, carScale } from './island.js'
import { biteLayers, drawBuildingBite } from './building-bite.js'
import { group, mesh, ball, plain, softShadow, V, batch, instance } from './mesh.js'
import { makeModels, storefronts } from './models.js'
import { creature } from './creature.js'
import { coast } from './coast.js'
import { harbor } from './harbor.js'
import { hazardRenderer } from './hazard-models.js'
import { gallery } from './gallery.js'
import { makeWildModels } from './wild-models.js'
import { makeExpansionModels } from './expansion-models.js'
import { flowers, christmas, west } from './adventure.js'

const ease = (x) => {
  x = clamp(x)
  return x * x * (3 - 2 * x)
}
const unit = (x, f) => 1 - Math.exp(-x * f)
const view = V(),
  aim = V(),
  eye = V(),
  proj = new T.Matrix4(),
  frustum = new T.Frustum(),
  bound = new T.Sphere()
const palette = [0xffed42, 0xff485d, 0x5bffee, 0xa0f630, 0xffffff, 0xff9432]
const forMenu = [
  // kind, horizontal offset, height, depth, display size, rotation about Z, pitch
  ['burger', -0.36, 0.079, 0.88, 1.224, 0.303, 0.232],
  ['donut', 0.362, 0.107, 0.48, 1.17, -0.32, 0.75],
  ['pizza', 0.338, -0.148, 0.87, 1.06, -0.44, 0.83],
  ['fries', -0.318, -0.153, 0.69, 1.033, 0.353, 0.021],
]
export function makeWorld(canvas, quiet) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(48, 1, 0.05, 420)
  const gl = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  const softGPU = /swiftshader|llvmpipe|software/i.test(rendererName())
  function rendererName() {
    const ctx = gl.getContext(),
      ext = ctx.getExtension('WEBGL_debug_renderer_info')
    return ext ? ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ''
  }
  const land = coast(scene)
  const geo = { ...makeModels(), ...makeWildModels(), ...makeExpansionModels() },
    batches = {},
    pieces = {},
    heights = new WeakMap(),
    mouth = V(),
    props = [],
    all = []
  const modelMat = new T.MeshPhongMaterial({ vertexColors: true, shininess: 26, specular: 0x14131a })
  const sail = harbor(scene, modelMat)
  const obstacles = hazardRenderer(land.island, modelMat)
  const shopMat = modelMat.clone()
  shopMat.map = storefronts()
  for (const [k, g] of Object.entries(geo))
    batches[k] = batch(land.island, g, g.hasAttribute('uv') ? shopMat : modelMat, 256)
  const shades = batch(land.island, new T.PlaneGeometry(1, 1), softShadow(), 768, false)
  all.push(...Object.values(batches), shades)
  for (const [name] of forMenu) {
    const pivot = group(scene)
    mesh(pivot, geo[name], modelMat, 0, -0.442, 0)
    props.push(pivot)
  }
  const mega = mesh(scene, geo.mega, modelMat)
  const aura = mesh(scene, new T.RingGeometry(3.44, 3.94, 40), plain(0xffdb23))
  aura.rotation.x = -PI / 2
  aura.castShadow = false
  const stars = group(scene)
  for (const [x, y, z, s] of [
    [-1.561, 2.24, 0.39, 0.133],
    [1.49, 2.04, 0.031, 0.125],
    [1.673, 2.244, 0.021, 0.061],
    [-1.35, 0.796, 0.432, 0.086],
    [1.46, 0.691, 0.382, 0.119],
    [-1.664, 2.045, 0.31, 0.039],
  ]) {
    const star = group(stars, x, y, z)
    for (const [a, b] of [
      [s, 0.18 * s],
      [0.22 * s, 1.35 * s],
    ]) {
      const o = ball(star, plain(0xffffd4), 0, 0, 0, a, b, 0.014, 6)
      o.castShadow = false
    }
  }
  const bits = batch(
    scene,
    new T.BoxGeometry(1, 1, 1),
    new T.MeshBasicMaterial({ color: 0xffffff }),
    160,
    false,
  )
  const flakes = batch(land.island, new T.SphereGeometry(0.063, 5, 3), plain(0xffffff), 89, false)
  const particles = []
  for (let i = 0; i < 160; i++) bits.setColorAt(i, new T.Color(palette[i % palette.length]))
  const hemi = new T.HemisphereLight(0xfff7ff, 0xffddff, 1.91)
  scene.add(hemi)
  const light = new T.DirectionalLight(0xfff7eb, 2.26)
  light.position.set(-12, 24, 9)
  scene.add(light, light.target)
  const edge = new T.DirectionalLight(0xa7dfff, 1.12)
  edge.position.set(4, 6, -9)
  scene.add(edge)
  gl.shadowMap.enabled = !softGPU
  gl.shadowMap.type = T.PCFShadowMap
  light.castShadow = true
  const res = matchMedia('(pointer:coarse)').matches ? 1024 : 1536
  light.shadow.mapSize.set(res, res)
  light.shadow.bias = -0.00055
  light.shadow.normalBias = 0.032
  light.shadow.radius = 2.25
  const fog = (scene.fog = new T.Fog(0x98e6ff, 9, 38))
  const streaks = []
  for (let i = 0; i < 11; i++) {
    const st = ball(scene, plain(i % 3 ? 0xfffdcc : 0xffc500), 0, 0, 0, 0.042, 0.042, 0.42, 7)
    st.castShadow = false
    streaks.push(st)
  }
  const ring = mesh(
    scene,
    new T.RingGeometry(0.957, 1, 56),
    new T.MeshBasicMaterial({ color: 0xfffbc3, transparent: true, depthWrite: false }),
  )
  ring.rotation.x = -PI / 2
  let aspect = 1,
    w = 1,
    h = 1,
    walk = 0,
    followX = 0,
    followZ = 0,
    shake = 0,
    inhale = 0,
    chew = 1,
    burst = false,
    scale = 1
  function resize() {
    w = innerWidth
    h = innerHeight
    aspect = w / h
    camera.aspect = aspect
    gl.setPixelRatio(Math.min(devicePixelRatio, 1.8, Math.sqrt((softGPU ? 920000 : 2200000) / (w * h))))
    gl.setSize(w, h, false)
  }
  resize()
  const images = gallery(gl, scene, geo, modelMat, shopMat)
  let lastMap = -1
  function emit(x, y, z, r, amount) {
    if (quiet) return
    for (let i = 0; i < amount; i++) {
      const a = Math.random() * TAU,
        s = (1 + Math.random() * 4) * r
      particles.push({
        x,
        y,
        z,
        r,
        age: 0,
        life: 0.32 + Math.random() * 0.34,
        dx: Math.cos(a) * s,
        dy: r * (1 + Math.random() * 6),
        dz: Math.sin(a) * s,
        roll: Math.random() * TAU,
      })
    }
    if (particles.length > 160) particles.splice(0, particles.length - 160)
  }
  function effect(run, ev) {
    if (ev.type === 'smash') emit(ev.it.x, 1, ev.it.z, 1.6, 16)
    if (ev.type === 'grab' && ev.it.tier >= 3 && !quiet)
      inhale = Math.max(inhale, biteDuration(ev.it.tier) - ev.it.age)
    if (ev.type === 'spring' || ev.type === 'magnet') emit(run.x, run.r, run.z, run.r, 28)
    if (ev.type === 'chomp') {
      const r = run.r
      const big = ev.it.tier >= 3
      if (big && !quiet) chew = 0
      emit(run.x, r * 1.51, run.z + 0.412 * r, r, big ? 8 : ev.it.tier < 2 ? 6 : 13)
      shake = Math.max(shake, big ? 0.025 : 0.02 + ev.it.tier * 0.012)
    } else if (ev.type === 'grow') {
      emit(run.x, run.r, run.z, run.r, 34)
      shake = 0.16
    }
  }
  function animBits(dt) {
    bits.count = 0
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      p.age += dt
      if (p.age >= p.life) {
        particles.splice(i, 1)
        continue
      }
      p.x += p.dx * dt
      p.y += p.dy * dt
      p.z += p.dz * dt
      p.dy -= 14 * dt * p.r
      const f = p.r * 0.11 * (1 - p.age / p.life)
      instance(bits, p.x, p.y, p.z, f, p.age * 7, p.age * 3, p.roll + p.age * 9, f * 1.5, f * 0.65)
    }
    bits.instanceMatrix.needsUpdate = true
  }
  function reset() {
    walk = shake = followX = followZ = inhale = 0
    chew = 1
    scale = 1
    burst = false
    particles.length = 0
  }
  function render(run, t, dt, start, look) {
    const hero = images.portraits[run.character]
    for (const a of images.portraits) {
      a.root.visible = a === hero
      if (a !== hero) a.shadow.visible = false
    }
    if (lastMap !== run.map) {
      lastMap = run.map
      land.select(run.map)
      for (let i = 0; i < props.length; i++) props[i].children[0].geometry = geo[run.stage.food[i]]
      mega.geometry = geo[run.stage.boss]
      fog.color.set([0x98e6ff, 0xb7fdd2, 0xb2cafa, 0xffc9eb, 0xffb890, 0x8984e3, 0x93d5f3, 0xffbf77][run.map])
      hemi.groundColor.set([0xffddff, 0xffe9bf, 0xbacbff, 0xffd3ec, 0xffbe91, 0xc6bafe, 0xacc6ff, 0xffd291][run.map])
    }
    const home = 1 - ease(start),
      end = run.finish
    const ascend = ease((end - 0.32) / 1.38),
      swallow = ease((end - 1.6) / 1.52)
    const chase = run.boss ? ease(run.boss.time / 0.91) : 0
    const final = ease((end - 3.08) / 0.416)
    const move = clamp(Math.hypot(run.vx, run.vz) / levels[run.level].speed) * (1 - ascend)
    walk += dt * (3 + move * 11)
    const dash = (run.boost > 0 || run.spring > 0 || (run.sliding && move > 0.88)) && !end
    const leap = run.spring && !end ? Math.sin((Math.PI * run.spring) / 0.6) : 0
    const r = mix(mix(run.r, [1.054, 0.977, 0.971, 0.919, 0.95, 0.961][run.character], home), 19, ascend)
    const x = run.x * (1 - ascend),
      z = run.z * (1 - ascend)
    const jump = Math.max(0, 1 - run.grew / 0.74) * 0.36
    const bump = quiet || run.sticky || run.skid || run.bumpAge >= 0.26
      ? 0 : Math.sin(PI * run.bumpAge / 0.26) * (run.map === 4 ? 2 : 1)
    const sway = quiet ? 0 : Math.sin(t * 3.43)
    const y =
      r * (1.021 + Math.abs(Math.sin(walk)) * 0.129 * move + jump) +
      home * (0.375 + sway * 0.058) +
      ascend * 24 +
      leap * Math.min(3, r * 1.921) +
      bump * r * 0.56
    const field = Math.max(1, 0.792 / aspect)
    const heroField = Math.max(1, 0.697 / aspect)
    scale = mix(scale, run.r, unit(dt, 5))
    const playHeight = mix((10.7 + scale * 4.66) * field, 61 * Math.max(1, 0.85 / aspect), chase)
    const endH = (120 - 45 * swallow) * Math.max(1, 0.84 / aspect)
    // Show the two storefronts before the first move, then ease into the chase view.
    const intro = (run.map === 0 || run.map === christmas) && !quiet ? 1 - ease(run.t / 0.88) : 0
    const cityHeight = mix(playHeight, Math.max(27, 26 / Math.max(aspect, 0.4)), intro)
    const frameH = mix(mix(cityHeight, 5.74 * heroField, home), endH, ascend)
    const angle = mix(1.079 - 0.21 * intro, 0.089, home) + ascend * 0.207 - final * 0.377
    const fov = mix(39, 49, home),
      dist = frameH / (2 * Math.tan((fov * PI) / 360))
    followX = mix(followX, x + run.vx * 0.088, unit(dt, 8.4))
    followZ = mix(followZ, z + run.vz * 0.088, unit(dt, 8.4))
    const shakeAmt = quiet ? 0 : shake * r
    shake *= Math.exp(-11 * dt)
    aim.set(
      mix(followX, x, ascend) + shakeAmt * Math.cos(t * 91),
      mix(mix(r * 0.631, 1.622, home), y, ascend),
      mix(followZ, z, ascend) - 2 * intro * (1 - home) + shakeAmt * Math.sin(t * 79),
    )
    eye.set(aim.x, aim.y + Math.sin(angle) * dist, aim.z + Math.cos(angle) * dist)
    camera.position.copy(eye)
    camera.lookAt(aim)
    camera.fov = fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(proj)
    fog.near = dist + mix(frameH * 0.4, 0.12, home)
    fog.far = dist + mix(frameH * 1.85, 20, home)
    light.position.set(x - 21, 40 + y, z + 15)
    light.target.position.set(x, 0, z)
    const cov = clamp(frameH * 0.813, 11, 57)
    Object.assign(light.shadow.camera, {
      left: -cov,
      right: cov,
      top: cov,
      bottom: -cov,
      near: 0.5,
      far: 157,
    })
    light.shadow.camera.updateProjectionMatrix()
    sail(run.map, quiet ? 0 : t, frustum, quiet)
    land.water.offset.x = t * 0.003
    land.hills.visible = land.clouds.visible = home > 0.05 && run.map !== 5
    land.clouds.position.x = Math.sin(t * 0.21) * 0.656
    flakes.count = 0
    if ((run.map === 2 || run.map === christmas) && !end && !quiet) {
      for (let i = 0; i < 88; i++) {
        const f = (i * 0.717 + t * 0.176) % 1
        instance(
          flakes,
          run.x + ((i * 5.11) % 34) - 17 + Math.cos(t + i),
          10 * (1 - f),
          run.z + ((i * 7.412) % 26) - 16,
          0.71 + f * 0.197,
        )
      }
      flakes.instanceMatrix.needsUpdate = true
    }
    let snap = quiet ? 0 : clamp(1 - run.bite / 0.24) * Math.sin(Math.min(1, run.bite / 0.218) * PI)
    // Hold the mouth open as the pieces approach, then close once on the last one.
    const draw = ease(inhale / 0.12) * (1 - ease((inhale - 0.25) / 0.18))
    const crunch = ease(chew / 0.065) * (1 - ease((chew - 0.074) / 0.13))
    if (!end) snap = Math.max(snap * (1 - draw), crunch) - 0.11 * draw * (1 - crunch)
    inhale = Math.max(0, inhale - dt)
    chew += dt
    if (end > 3.02) snap = quiet ? 0 : Math.sin(PI * clamp((end - 3.02) / 0.51))
    if (end && end < 0.62) snap = Math.sin(PI * clamp((end - 0.243) / 0.377))
    const yaw =
      mix(run.hx * move * 0.52, look.x * 0.128 + Math.sin(t * 0.97) * 0.064, home) * (1 - ascend)
    const pitch =
      mix(0.753 - move * run.hz * 0.204, 0.035 - look.y * 0.067, home) + ascend * 0.504 - final * 0.367
    const rocking = quiet ? 0 : home * (-0.067 + 0.053 * sway) - run.hx * 0.149 * move
    const bounce = quiet
      ? 0
      : -snap * 0.161 +
        sway * 0.026 +
        move * Math.sin(2 * walk) * 0.038 +
        Math.sin(clamp(run.grew / 0.5) * TAU) * 0.099
    hero.pose({
      time: t,
      r,
      x,
      y,
      z,
      angle: pitch,
      yaw,
      move,
      open: 1 - 0.924 * snap,
      bounce: bounce + bump * 0.12,
      roll: rocking,
      walk,
      hover: home,
      lookX: mix(run.hx * move, look.x, home),
      lookY: mix(-run.hz * move, -look.y, home),
      holiday: run.map === christmas,
      cowboy: run.map === west,
      ending: ascend,
    })
    // Pull the last remaining block of land up to the same mouth the player has been steering.
    const islandScale = 1 - swallow
    land.island.visible = swallow < 0.998
    land.island.scale.setScalar(islandScale)
    land.island.rotation.set(-0.45 * swallow, swallow * PI * 0.75, -0.339 * swallow)
    // Tip the island into the foreground, then into the mouth in a visible arc.
    const arc = Math.sin(PI * swallow)
    land.island.position.set(
      x * swallow,
      (y + 22) * swallow + arc * 27,
      z * swallow + 6 * swallow + arc * 40,
    )
    mega.visible = !!run.boss && end < 0.295
    aura.visible = mega.visible && !end
    if (mega.visible) {
      const q = run.boss,
        f = ease(end / 0.299)
      const hop = run.map === christmas ? 0.8 + 0.45 * Math.sin(q.time * 4) : Math.abs(Math.sin(q.time * 10.2))
      mega.position.set(
        mix(q.x, x, f),
        mix(1.12 + hop * 1.51, 1.83 * r, f) + Math.sin(f * PI) * 5,
        mix(q.z, z + 0.38 * r, f),
      )
      mega.scale.setScalar((1 - f) * 6.86 * ease(q.time / 0.29))
      mega.rotation.set(-0.544, 0.282 * Math.sin(t * 2.8) + f * PI * 2, 0.21 * Math.sin(q.time * 10.2))
      aura.position.set(q.x, 0.106, q.z)
      aura.scale.setScalar(1 + 0.14 * hop)
    }
    if (end > 3.105 && !burst) {
      emit(0, y + 14, 8, 14, 125)
      burst = true
      shake = 0.23
    }
    const mobile = aspect < 0.815
    stars.visible = home > 0.85 && aspect > 0.832
    stars.children.forEach((v, i) => v.scale.setScalar(0.78 + 0.234 * Math.sin(t * 3.23 + i)))
    for (let i = 0; i < props.length; i++) {
      const o = props[i],
        [, px, py, pz, size, rot, ax] = forMenu[i]
      o.visible = home > 0.03
      if (!o.visible) continue
      const side = Math.min(aspect * 5.74 * heroField * (mobile ? 0.844 : 0.872), 6.931)
      const m = clamp(aspect * 0.795, 0.59, 1) * size * home * (run.map && i === 1 ? 0.935 : 1)
      o.scale.setScalar(m)
      const lift = mobile ? (i < 2 ? 0.049 : 0) : 0
      o.position.set(
        px * side + 0.037 * Math.sin(t * 2 + i),
        Math.max(0.675, 1.573 + (py + lift) * 5.74 * heroField) +
          0.061 * Math.sin(t * 2 + i * 4) -
          (run.map && i === 1 ? 0.112 : 0),
        pz,
      )
      o.rotation.set(
        (run.map ? (run.stage.food[i] === 'cookie' ? 0.49 : 0.09) : ax) + 0.053 * sway,
        Math.sin(i * 18 + t) * 0.135 - px * 0.671,
        rot + 0.097 * Math.sin(t * 1.8 + i),
        'ZXY',
      )
    }
    for (const b of all) b.count = 0
    if (run.map === 1) {
      for (const [px, pz] of flowers) {
        const active = run.spring && Math.hypot(x - px, z - pz) < 4
        instance(
          batches.flower,
          px,
          0.011,
          pz,
          1,
          0,
          0,
          0,
          active ? 0.44 : 1 + 0.126 * Math.sin(t * 5 + px + pz),
        )
      }
    }
    hero.mouthPosition(mouth)
    for (const it of run.items) {
      if (it.state === 2) continue
      let { x: ox, z: oz, angle: ay, s, kind, tier, h: ht, r: rad } = it
      const dx = ox - run.x,
        dz = oz - run.z
      if (it.state === 1 && tier >= 3) {
        const layers = pieces[kind] ??= biteLayers(land.island, batches[kind], all)
        drawBuildingBite(it, layers, mouth, heights.get(it) ?? 1, quiet, shades, r)
        continue
      }
      if (!it.state && !end) {
        bound.center.set(ox, ht * 0.48, oz)
        bound.radius = Math.max(ht * 0.67, rad * 1.45)
        if (!frustum.intersectsSphere(bound)) continue
        if (
          home > 0.01 &&
          ((tier < 2 && oz > -10.07) ||
            (run.map && oz > -5 && Math.abs(ox) < 5.4) ||
            (tier === 2 && kind !== 'palm' && oz > -5.38 && Math.abs(ox) < 3.85))
        )
          s *= 1 - home
        if (home > 0.01 && kind === 'palm' && oz > 0 && Math.abs(ox) < 4.3) s *= 1 - home
        if (s < 0.005) continue
      }
      let oy = 0,
        rx = 0,
        rz = 0,
        sy = 1
      if (tier === 0) {
        oy = 0.153 + 0.096 * Math.sin(it.phase + t * 3.7)
        ay += Math.sin(t * 1.956 + it.phase) * 0.415
        rz = 0.109 * Math.sin(it.phase + t * 2.7)
        rx = kind === 'melon' ? -0.792 : kind === 'pop' || kind === 'banana' ? -0.44 : 0.14
        if (kind === 'melon') oy += 0.183
        if (kind === 'goldBell' || kind === 'horseshoe') {
          oy += 0.16
          rx = -0.62
          rz = quiet ? 0 : 0.26 * Math.sin(t * 5)
        }
      }
      if (!it.state && tier >= 2 && home < 0.5 && dz > 0 && end === 0) {
        // Drop the front wall out of the sight line without changing its footprint.
        const cutoff = ht * 0.642 + r + rad
        const f =
          clamp(1 - (Math.abs(dx) - rad - r * 0.49) / (r * 0.88)) * clamp((cutoff - dz) / (r + 0.5))
        // Once edible, the building is grabbed before it can cover the player.
        const hide = tier >= 3 && tier <= run.level ? 1 - ease(run.grew / 0.22) : 1
        sy = 1 - f * hide * 0.861
      }
      if (tier >= 3) heights.set(it, sy)
      if (it.state === 1) {
        const f = clamp(it.age / biteDuration(tier)),
          a = f * f,
          arc = Math.sin(f * PI)
        ox = mix(ox, mouth.x, a) - Math.sign(dz) * arc * 0.26 * r
        oz = mix(oz, mouth.z, a) + arc * r * 0.274
        oy = mix(oy, mouth.y, f) + arc * (r * 0.741 + rad * 0.374)
        ay += a * 5
        rz += f * 2 * Math.sign(dx)
        rx -= f * 1.2
        s *= (1 - a) * (0.99 + 0.18 * arc)
      }
      if ((it.dx || it.dz) && !it.state) s *= carScale(ox, oz)
      const cs = s
      instance(batches[kind], ox, oy, oz, cs, rx, ay, rz, cs * sy)
      if (it.state === 0) {
        const size = tier === 0 ? 1.31 : kind === 'palm' ? 2.12 : rad * 3.72
        instance(shades, ox, 0.016, oz, size, -PI / 2, ay, 0, size, 1)
      }
    }
    obstacles(run, shades, quiet, home)
    for (const b of all) b.instanceMatrix.needsUpdate = true
    for (let i = 0; i < streaks.length; i++) {
      const st = streaks[i]
      st.visible = dash && !quiet
      if (!st.visible) continue
      const a = i * 2.3999,
        dist = r * (1.37 + ((i * 0.332 + t * 5) % 1) * 1.723)
      st.position.set(
        x - run.hx * dist + Math.sin(a) * r * 0.881,
        r * (0.942 + 0.671 * Math.cos(a)),
        z - run.hz * dist - run.hx * Math.sin(a) * r * 0.881,
      )
      st.rotation.y = Math.atan2(run.hx, run.hz)
      st.scale.set(0.039 * r, 0.039 * r, r * (0.689 + 0.171 * Math.sin(i)))
    }
    const pulse = run.grew < 0.63
    ring.material.color.set(run.sticky ? 0xbe44ff : run.skid ? 0x65ffff : run.pull ? 0xff2185 : run.onLava ? 0xffa11a : 0xfffbc3)
    ring.visible = (run.sticky > 0 || run.skid > 0 || run.pull > 0 || run.onLava || dash || pulse) && !end && !quiet
    ring.position.set(x, 0.075, z)
    ring.scale.setScalar(
      run.r * (pulse ? 1 + run.grew * 4 : run.pull ? 2.34 + 0.14 * Math.sin(t * 9) : 1.974),
    )
    ring.material.opacity = pulse ? 1 - run.grew / 0.63 : 0.713
    animBits(dt)
    gl.render(scene, camera)
  }
  function project(x, y, z) {
    view.set(x, y, z).project(camera)
    return [(view.x * 0.5 + 0.5) * w, (0.5 - view.y * 0.5) * h]
  }
  return {
    render,
    effect,
    reset,
    resize,
    project,
    thumb: images.pictures,
    views: images.maps,
    stamps: images.stamps,
  }
}
