import { pipeline } from './pipeline.mjs'
import { stage } from './level.mjs'
import { createAttack } from '../fx/index.mjs'
import shaders from './shaders.mjs'
export function studio(canvas, config = {}) {
  const pipe = pipeline(canvas, config)
  const opt = {
    level: true,
    orbit: 0,
    zoom: 1,
    pitch: 0,
    motion: true,
    bloom: 1,
    shake: 1,
    exposure: 1,
    shadows: true,
    reflections: true
  }
  const keep = config.capacity ?? 2
  const cache = new Map()
  function scene(i) {
    let s = cache.get(i)
    if (!s) {
      if (cache.size >= keep) {
        const first = cache.keys().next().value
        cache.get(first).fx.dispose()
        cache.delete(first)
      }
      s = stage(createAttack(i, { grain: pipe.grain, shaders, displaceWater: true }))
    }
    cache.delete(i)
    cache.set(i, s)
    return s
  }
  function render(i, time, samples = 1) {
    const s = scene(i)
    s.level.visible = opt.level
    s.fx.u.uIntegrated.value = opt.level ? 1 : 0
    pipe.expose(s, time, opt, samples)
  }
  function warm(i) {
    if (cache.has(i) || cache.size >= keep) return
    pipe.warm(scene(i), opt)
  }
  function dispose() {
    for (const s of cache.values()) s.fx.dispose()
    cache.clear()
    pipe.dispose()
  }
  return { render, warm, dispose, opt, resize: pipe.resize }
}
