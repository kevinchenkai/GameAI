import { grid } from './geometry.mjs'
import { instances } from './core.mjs'
import { V, seed } from './math.mjs'
export function surge(fx, n = 301) {
  const r = seed(n),
    arr = []
  function arc(p, start, velocity, height, width, color, opacity = 0.946, detail = 1, gravity = 18.72) {
    const duration = Math.sqrt((8 * height) / gravity)
    arr.push([
      p.x,
      p.y,
      p.z,
      start,
      velocity.x,
      height,
      velocity.z,
      detail,
      1 / duration,
      width,
      width * 0.94,
      r(),
      ...color,
      opacity
    ])
  }
  function build() {
    if (!arr.length) return
    const layout = [
      ['spring', 4],
      ['jet', 4],
      ['shape', 4],
      ['liquid', 4]
    ]
    const g = instances(
      fx,
      grid(11, 10, () => V(), true),
      arr,
      layout,
      (row) => 1 / row[8]
    )
    fx.draw(g, 'surge.vert', 'surge.frag', {}, 'blend', { order: 9 })
  }
  return { arc, build }
}
