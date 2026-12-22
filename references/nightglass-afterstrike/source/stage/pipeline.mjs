import * as T from 'three'
import glsl from './shaders.mjs'
import fx from '../fx/shaders.mjs'
const uni = (value) => ({ value })
function target(depth = false) {
  return new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: depth })
}
function pass(name, params) {
  const uniforms = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, uni(v)]))
  return new T.ShaderMaterial({
    uniforms,
    vertexShader: glsl['pass.vert'],
    fragmentShader: fx.noise + '\n' + glsl[name + '.frag'],
    depthTest: false,
    depthWrite: false
  })
}
export function pipeline(renderer) {
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2)),
    lens = new T.OrthographicCamera()
  quad.frustumCulled = false
  const main = target(true),
    mirror = target(true),
    mips = Array.from({ length: 6 }, () => target())
  const filter = pass('bloom', { image: null, pixel: new T.Vector2(), highPass: 0 })
  const grade = pass('grade', {
    base: main.texture,
    bloom: 0.8,
    epicenter: new T.Vector2(),
    ratio: new T.Vector2(),
    elapsed: -1,
    impulse: 1,
    ...Object.fromEntries(mips.map((b, i) => ['blur' + i, b.texture]))
  })
  const passTo = (buffer, mat) => {
    quad.material = mat
    renderer.setRenderTarget(buffer)
    renderer.render(quad, lens)
  }
  const stone = new T.WebGLRenderTarget(2048, 2048, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    wrapS: T.MirroredRepeatWrapping,
    wrapT: T.MirroredRepeatWrapping,
    anisotropy: 4
  })
  const masonry = pass('masonry', {})
  passTo(stone, masonry)
  renderer.setRenderTarget(null)
  masonry.dispose()
  return {
    main,
    mirror,
    grade,
    atlas: stone.texture,
    resize(w, h) {
      renderer.setSize(w, h, false)
      main.setSize(w, h)
      mirror.setSize(Math.ceil(w * 0.45), Math.ceil(h * 0.45))
      mips.forEach((b, i) => b.setSize(Math.ceil(w / (2 << i)), Math.ceil(h / (2 << i))))
    },
    finish() {
      let prev = main
      for (const buf of mips) {
        filter.uniforms.image.value = prev.texture
        filter.uniforms.pixel.value.set(1.38 / prev.width, 1.38 / prev.height)
        filter.uniforms.highPass.value = prev === main ? 1 : 0
        passTo(buf, filter)
        prev = buf
      }
      passTo(null, grade)
    }
  }
}
