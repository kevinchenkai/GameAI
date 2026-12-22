import * as T from 'three'
import { createAttack, catalog } from '../fx/index.mjs'
import { v, step } from '../fx/core.mjs'
import { courtyard } from './ruin.mjs'
import { shot } from './travel.mjs'
import { pipeline } from './pipeline.mjs'
import glsl from './shaders.mjs'
import fxShaders from '../fx/shaders.mjs'
export function world(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    alpha: false,
    preserveDrawingBuffer: false
  })
  const errors = []
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    const message = [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)]
      .filter(Boolean)
      .join('\n')
    errors.push(message)
    console.error(message)
  }
  const room = new T.Scene(),
    actors = new T.Group(),
    ground = new T.Group()
  room.add(ground, actors)
  const pipe = pipeline(renderer),
    camera = new T.PerspectiveCamera(18, 1, 0.2, 110),
    refCam = camera.clone()
  const attacks = catalog.map((c) => createAttack(c.id))
  attacks.forEach((f) => actors.add(f.root))
  const uniforms = {
    atlas: pipe.atlas,
    reflected: pipe.mirror.texture,
    clock: 0,
    hit: 0,
    radius: 1,
    aim: 0,
    cursor: new T.Vector2(),
    energy: v(),
    origin: new T.Vector2(),
    px: 1,
    kind: 0,
    zones: 0,
    contacts: Array.from({ length: 7 }, () => new T.Vector4()),
    anchors: Array.from({ length: 6 }, () => new T.Vector4()),
    lights: Array.from({ length: 6 }, () => v())
  }
  for (const k in uniforms) uniforms[k] = { value: uniforms[k] }
  const floor = new T.Mesh(
    new T.PlaneGeometry(150, 150),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: glsl['floor.vert'],
      fragmentShader: fxShaders.noise + '\n' + glsl['floor.frag']
    })
  )
  floor.rotation.x = -Math.PI * 0.5
  ground.add(floor)
  courtyard(ground, uniforms)
  const ray = new T.Raycaster(),
    plane = new T.Plane(v(0, 1, 0), 0),
    focus = v(),
    eyes = v()
  const state = {
    elevation: 46,
    yaw: 0,
    zoom: 1,
    size: 1,
    power: 1,
    bloom: 0.42,
    point: v(),
    showFloor: true,
    shake: true,
    showZones: false,
    moving: false
  }
  const aim = uniforms.aim,
    viewport = { width: 0, height: 0 }
  function resize(w, h) {
    if (w === viewport.width && h === viewport.height) return
    viewport.width = w
    viewport.height = h
    camera.aspect = w / h
    camera.far = Math.max(110, Math.ceil(128 / camera.aspect))
    camera.updateProjectionMatrix()
    pipe.resize(w, h)
    uniforms.px.value = h
  }
  function project(x, y) {
    ray.setFromCamera(new T.Vector2(x * 2 - 1, 1 - y * 2), camera)
    const pos = ray.ray.intersectPlane(plane, v())
    if (!pos) return v()
    return pos.clampLength(0, 7.45)
  }
  function point(x, y) {
    const p = project(x, y)
    uniforms.cursor.value.set(p.x, p.z)
    aim.value = 1
    return p
  }
  function render(index, t, view = state) {
    const fx = attacks[index]
    for (let i = 0; i < attacks.length; i++) attacks[i].root.visible = false
    fx.root.position.copy(state.point)
    fx.root.scale.setScalar(state.size)
    fx.uni.uGain.value = state.power
    fx.seek(t)
    uniforms.energy.value.copy(fx.uni.uHue.value).multiplyScalar(fx.light)
    uniforms.clock.value = t
    uniforms.hit.value = t - fx.spec.hit
    const mainEvent = fx.spec.hits.at(-1)
    uniforms.radius.value = state.size
    uniforms.zones.value = state.showZones ? 1 : 0
    if (aim.value || state.showZones) {
      for (let i = 0; i < 7; i++) {
        const strike = fx.spec.hits[i]
        const q = uniforms.contacts.value[i]
        if (strike) q.set(strike.x, strike.z, strike.radius, strike.at)
        else q.set(0, 0, 0, 0)
      }
    }
    uniforms.origin.value.set(state.point.x, state.point.z)
    uniforms.kind.value = fx.spec.surface
    for (const [i, a] of fx.lights.entries()) {
      const p = a.p,
        s = state.size
      uniforms.anchors.value[i].set(state.point.x + p.x * s, p.y * s, state.point.z + p.z * s, p.w * s)
      uniforms.lights.value[i].copy(a.c)
    }
    const [yaw, elevation, zoom] = view.moving ? shot(index, t) : [view.yaw, view.elevation, view.zoom]
    const rad = Math.PI / 180,
      e = rad * elevation,
      a = yaw * rad
    const tide = fx.spec.surface === 5
    const height = Math.max(tide ? 14.23 : fx.spec.surface === 3 ? 12.1 : 11.6, 14.9 / camera.aspect) / zoom
    const dist = height / (2 * Math.tan((rad * camera.fov) / 2))
    focus.set(0, tide ? 2.71 : fx.spec.surface === 3 ? 1.68 : 1.34, tide ? -0.32 : 0)
    if (view.moving) {
      if (index === 1) focus.y += 0.51
      if (index === 3) focus.y += 0.58 * (1 - step(2.06, 2.96, t))
      if (tide) focus.y = 1.71 + 1.14 * step(0.08, 0.82, t) - 1.91 * step(1.96, 3.56, t)
    }
    eyes.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e))
    camera.position.copy(eyes).multiplyScalar(dist).add(focus)
    const x = t - fx.spec.hit
    const tick = t - (fx.spec.hits.filter((ev) => ev.at <= t).at(-1)?.at ?? 100)
    const force = tick < 0 || !state.shake ? 0 : (x >= 0 ? 0.115 : 0.05) * Math.exp(-8.3 * tick)
    focus.x += force * Math.sin(tick * 61)
    focus.z += force * Math.sin(tick * 90)
    camera.lookAt(focus)
    camera.updateMatrixWorld()
    if (state.showFloor) {
      refCam.copy(camera)
      refCam.position.y *= -1
      refCam.lookAt(focus.x, -focus.y, focus.z)
      ground.visible = false
      renderer.setRenderTarget(pipe.mirror)
      renderer.render(room, refCam)
    }
    ground.visible = state.showFloor
    renderer.setRenderTarget(pipe.main)
    renderer.render(room, camera)
    const screen = state.point
        .clone()
        .addScaledVector(v(mainEvent.x, 0.02, mainEvent.z), state.size)
        .project(camera),
      post = pipe.grade.uniforms
    post.bloom.value = state.bloom
    post.epicenter.value.set(screen.x * 0.5 + 0.5, screen.y * 0.5 + 0.5)
    post.elapsed.value = state.showFloor ? x : -1
    post.impulse.value = state.shake ? 1 : 0
    post.ratio.value.set(camera.aspect, 1.24).multiplyScalar(1 / (zoom * state.size))
    pipe.finish()
    if (errors.length) throw Error(errors.join('\n'))
  }
  return { state, render, point, aim, resize }
}
