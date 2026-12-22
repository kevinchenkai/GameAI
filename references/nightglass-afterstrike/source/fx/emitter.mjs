import * as T from 'three'
import { instances, attribute, v, tau } from './core.mjs'

export function particles(fx) {
  const batches = {},
    rand = fx.rng
  function emit(style, t, point, velocity, rad, life, color, gravity = 13, drag = 0.68, stretch = 1) {
    const b = (batches[style] ??= { birth: [], drift: [], physics: [], pigment: [] })
    b.birth.push(...point, t)
    b.drift.push(...velocity, rad)
    b.physics.push(life, gravity, drag, stretch)
    b.pigment.push(...color)
  }
  function fan(t, p, style, count, opts = {}) {
    const {
      speed = 6,
      height = 6,
      life = 1,
      delay = 0.16,
      r = 0.026,
      color = fx.spec.color,
      gravity = 13,
      drag = 0.85,
      aim = 0,
      spread = tau,
      stretch = 1,
      lift = 0.0,
      rim = 0,
      alternate = null,
      bias = [0, 0, 0]
    } = opts
    for (let i = 0; i < count; i++) {
      const a = aim + (rand() - 0.5) * spread,
        s = (0.22 + 0.83 * rand()) * speed,
        q = rand(),
        k = rand()
      const c = (alternate && rand() > 0.5 ? alternate : color).map((x) => x * (0.52 + 0.98 * rand()))
      const d = rim * (0.82 + 0.35 * rand())
      emit(
        style,
        t + rand() * delay,
        [p[0] + Math.cos(a) * d, p[1] + lift * rand(), p[2] + Math.sin(a) * d],
        [Math.cos(a) * s + bias[0], (0.14 + q * 0.95) * height + bias[1], Math.sin(a) * s + bias[2]],
        r * (0.24 + 0.91 * k * k),
        life * (0.44 + 0.72 * rand()),
        c,
        gravity,
        drag,
        stretch
      )
    }
  }
  function finish() {
    for (const [style, b] of Object.entries(batches)) {
      const geom =
        style === 'rock'
          ? new T.DodecahedronGeometry(1, 0)
          : style === 'petal' || style === 'paper'
            ? new T.PlaneGeometry(2, 2, 5, 4)
            : new T.PlaneGeometry(2, 2)
      const geo = instances(geom, b.birth.length / 4, rand)
      for (const [name, arr] of Object.entries(b)) attribute(geo, name, arr, name === 'pigment' ? 3 : 4, true)
      const type = ['star', 'spark', 'mist', 'rock', 'petal', 'paper', 'foam', 'glitter'].indexOf(style)
      if (type < 0) throw Error('Unknown particle type ' + style)
      fx.draw(
        geo,
        'motion.vert',
        'motion.frag',
        { mode: type },
        type === 2 ? 'alpha' : type >= 3 && type <= 5 ? 'glass' : 'add',
        type === 2 ? 3 : type >= 3 && type <= 5 ? 6 : 13
      )
    }
  }
  return { emit, fan, finish }
}

export function strips(fx, count, slices, rows, vert, frag, extras = {}, mode = 'add', layer = 10) {
  const g = instances(new T.PlaneGeometry(1, 1, slices, rows), count, fx.rng)
  attribute(
    g,
    'ribbon',
    Array.from({ length: count }, (_, i) => i),
    1,
    true
  )
  return fx.draw(g, vert, frag, extras, mode, layer)
}
export function decal(fx, size, x, z, frag, values = {}, mode = 'add', order = -3, height = 0.035) {
  const m = fx.draw(new T.PlaneGeometry(size, size), 'plane.vert', frag, values, mode, order)
  m.rotation.x = -Math.PI * 0.5
  m.position.set(x, height, z)
  return m
}
export function pressure(fx, x, z, at, size, duration, hue, style = 0, amp = 1) {
  const m = decal(
    fx,
    size * 2.8,
    x,
    z,
    'pressure.frag',
    { at, size, duration, paint: v(...hue), style, amp },
    'add',
    1,
    0.058
  )
  return m
}
