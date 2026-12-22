import * as T from 'three'
import glsl from './shaders.mjs'
import { makeGrain } from '../fx/grain.mjs'
import { positionCamera } from './rig.mjs'
function pass(frag, params) {
  const uniforms = Object.fromEntries(Object.entries(params).map(([k, value]) => [k, { value }]))
  return new T.ShaderMaterial({
    uniforms,
    depthWrite: false,
    depthTest: false,
    vertexShader: glsl['pass.vert'],
    fragmentShader: glsl[frag + '.frag']
  })
}
export function pipeline(canvas, options = {}) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    alpha: false
  })
  const grain = makeGrain()
  const hdr =
    renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float')
  const buffer = (depth = false) =>
    new T.WebGLRenderTarget(4, 4, {
      type: hdr ? T.HalfFloatType : T.UnsignedByteType,
      depthBuffer: depth
    })
  const main = buffer(true),
    mirror = buffer(true),
    preview = buffer(),
    mips = Array.from({ length: 6 }, () => buffer())
  const res = options.shadowSize ?? 2048
  const shadow = new T.WebGLRenderTarget(res, res, {
    depthTexture: new T.DepthTexture(res, res, T.UnsignedIntType)
  })
  shadow.depthTexture.minFilter = shadow.depthTexture.magFilter = T.NearestFilter
  const caster = new T.MeshDepthMaterial({ side: T.DoubleSide })
  caster.colorWrite = false
  const sun = new T.OrthographicCamera(-11, 11, 11, -11, 0.1, 65)
  sun.layers.set(1)
  const camera = new T.PerspectiveCamera(),
    other = new T.PerspectiveCamera()
  const screen = new T.OrthographicCamera(),
    quad = new T.Mesh(new T.PlaneGeometry(2, 2))
  quad.material.dispose()
  quad.frustumCulled = false
  const blur = pass('bloom', { image: null, pixel: new T.Vector2(), threshold: 1 })
  const grade = pass('grade', {
    image: main.texture,
    weight: 1,
    pixel: new T.Vector2(),
    bloom: 1,
    exposure: 1,
    stage: 0,
    vignette: 0.21,
    sharpen: 0.37,
    ...Object.fromEntries(mips.map((b, i) => ['blur' + i, b.texture]))
  })
  function draw(to, mat) {
    quad.material = mat
    renderer.setRenderTarget(to)
    renderer.render(quad, screen)
  }
  function resize(w, h) {
    renderer.setSize(w, h, false)
    main.setSize(w, h)
    const scale = options.mirrorScale ?? 0.55
    mirror.setSize(Math.ceil(w * scale), Math.ceil(h * scale))
    grade.uniforms.pixel.value.set(1 / w, 1 / h)
    mips.forEach((b, i) => b.setSize(Math.ceil(w / (2 << i)), Math.ceil(h / (2 << i))))
  }
  const zero = new T.Color()
  let accumulated,
    resolve,
    repeats = 1
  function render(shot, opt = {}, targetBuffer = null, clear = true) {
    const { scene, fx, level, spec } = shot
    const target = positionCamera(camera, fx, opt, main.width / main.height)
    const s = spec.index,
      u = fx.u
    const full = opt.level !== false
    level.visible = full
    u.uIntegrated.value = full ? 1 : 0
    const sky = zero.setRGB(...u.uHaze.value.toArray())
    renderer.setClearColor(full ? sky : 0x101218, 1)
    fx.root.updateMatrixWorld(true)
    if (full && opt.shadows !== false) {
      sun.position.copy(u.uSun.value).multiplyScalar(29)
      sun.position.z -= 1.7
      sun.lookAt(0, 0, -1.7)
      sun.updateMatrixWorld()
      u.uShadowPV.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse)
      u.uShadowMap.value = shadow.depthTexture
      u.uShadowPixel.value = 1 / res
      u.uShadow.value = 1
      renderer.setRenderTarget(shadow)
      scene.overrideMaterial = caster
      renderer.render(scene, sun)
      scene.overrideMaterial = null
    } else u.uShadow.value = 0
    if (full && opt.reflections !== false) {
      other.copy(camera)
      other.layers.set(2)
      other.position.y *= -1
      other.up.set(0, -1, 0)
      other.lookAt(target.x, -target.y, target.z)
      other.updateMatrixWorld()
      u.uReflecting.value = 1
      shot.reflection.value = null
      shot.refPV.value.multiplyMatrices(other.projectionMatrix, other.matrixWorldInverse)
      renderer.setClearColor(0x010101, 0)
      renderer.setRenderTarget(mirror)
      renderer.render(scene, other)
      u.uReflecting.value = 0
      shot.reflection.value = mirror.texture
      renderer.setClearColor(sky, 1)
    } else shot.reflection.value = null
    renderer.setRenderTarget(main)
    renderer.render(scene, camera)
    let prev = main
    for (const dst of mips) {
      blur.uniforms.image.value = prev.texture
      blur.uniforms.pixel.value.set(1.11 / prev.width, 1.11 / prev.height)
      blur.uniforms.threshold.value = prev === main ? [0.84, 2.5, 0.72, 0.92, 0.83][s] : 0
      draw(dst, blur)
      prev = dst
    }
    grade.uniforms.bloom.value = [0.52, 0.26, 0.49, 0.43, 0.51][s] * (opt.bloom ?? 1)
    grade.uniforms.exposure.value = opt.exposure ?? 1
    grade.uniforms.vignette.value = [0.27, 0.124, 0.23, 0.2, 0.203][s]
    grade.uniforms.stage.value = s
    renderer.autoClear = clear
    if (targetBuffer && clear) renderer.setClearColor(0x000000, 0)
    grade.uniforms.weight.value = 1 / repeats
    draw(targetBuffer, grade)
    renderer.autoClear = true
  }
  function expose(shot, time, opt, samples) {
    shot.fx.seek(time)
    if (samples <= 1 || !hdr) {
      render(shot, opt)
      return
    }
    if (!accumulated) {
      accumulated = buffer()
      resolve = pass('resolve', { image: accumulated.texture })
    }
    accumulated.setSize(main.width, main.height)
    grade.transparent = true
    grade.blending = T.AdditiveBlending
    repeats = samples
    for (let i = 0; i < samples; i++) {
      const jitter = [
        ((i * 0.75487766 + 0.5) % 1) - 0.5,
        ((i * 0.56984029 + 0.5) % 1) - 0.5,
        main.width,
        main.height
      ]
      if (!i) renderer.setClearColor(0x000000, 0)
      render(shot, { ...opt, jitter }, accumulated, !i)
    }
    repeats = 1
    grade.transparent = false
    grade.blending = T.NormalBlending
    draw(null, resolve)
  }
  function warm(shot, opt) {
    shot.fx.seek(shot.spec.hero)
    render(shot, opt, preview)
    shot.fx.seek(0)
    render(shot, opt, preview)
    renderer.setRenderTarget(null)
  }
  return {
    grain,
    resize,
    expose,
    warm,
    dispose() {
      accumulated?.dispose()
      resolve?.dispose()
      for (const b of [
        grain,
        main,
        mirror,
        preview,
        shadow,
        caster,
        ...mips,
        blur,
        grade,
        quad.geometry
      ])
        b.dispose()
      renderer.dispose()
    }
  }
}
