import * as T from 'three'
import { tau, instances, attribute, pulse, env, step } from './core.mjs'
import { particles, pressure, decal, strips } from './emitter.mjs'
export function fault(fx) {
  const h = fx.spec.hit,
    r = fx.rng,
    { fan, emit, finish } = particles(fx)
  const lava = [1.85, 0.12, 0.009],
    amber = [3.8, 0.91, 0.189],
    slag = [0.15, 0.053, 0.023]
  const blocks = []
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++)
      for (let z = 0; z < 4; z++)
        if (Math.max(Math.abs(x - 1.5), Math.abs(y - 1.5), Math.abs(z - 1.5)) > 1)
          blocks.push([x - 1.5, y - 1.5, z - 1.5, 0])
  for (let i = 0; i < 74; i++) blocks.push([r() * tau, 1.33 + 3.38 * r(), 2.88 + 1.43 * r(), 1])
  const g = instances(new T.BoxGeometry(2, 2, 2, 9, 9, 9), blocks.length, r)
  attribute(g, 'block', blocks.flat(), 4, true)
  fx.draw(g, 'basalt.vert', 'basalt.frag', {}, 'solid')
  fx.draw(new T.BoxGeometry(2, 2, 2, 7, 7, 7), 'furnace.vert', 'furnace.frag', {}, 'solid')
  const plates = instances(new T.BoxGeometry(2, 2, 2, 7, 6, 7), 40, r)
  attribute(
    plates,
    'indexNo',
    Array.from({ length: 40 }, (_, i) => i),
    1,
    true
  )
  fx.draw(plates, 'rift.vert', 'basalt.frag', {}, 'solid')
  decal(fx, 15.6, 0, 0, 'crater.frag', {}, 'alpha', -5, 0.03)
  strips(fx, 24, 111, 1, 'whorl.vert', 'whorl.frag')
  strips(fx, 53, 48, 4, 'geyser.vert', 'geyser.frag', {}, 'add', 3)
  pressure(fx, 0, 0, h, 8.63, 0.851, [1, 0.293, 0.072], 2, 1.57)
  pressure(fx, 0, 0, h + 0.043, 5.01, 0.563, lava, 1, 1.78)
  const glow = fx.flash([1, 0.144, 0.023], 0, 0.0)
  const boom = fx.flash([1, 0.143, 0.01], 0.17, 0.61)
  for (let i = 0; i < 1050; i++) {
    const t = r() * 2.61 - 0.64,
      a = tau * r(),
      d = r() ** 0.72 * 3.93
    const x = Math.cos(a),
      z = Math.sin(a)
    emit(
      'spark',
      t,
      [d * x, 0.06, d * z],
      [-z * 1.61, 1.56 + r() * 4.68, x * 1.61],
      0.008 + r() ** 2 * 0.041,
      0.29 + r() * 0.68,
      r() > 0.7 ? lava : amber,
      2.1,
      0.66,
      0.81
    )
    if (i % 13 === 0)
      emit(
        'mist',
        t,
        [d * x, 0.06, d * z],
        [-z * 1.48, 0.54 + 1.81 * r(), x * 1.48],
        0.7 + r() * 1.15,
        0.72 + r() * 0.85,
        [0.123, 0.083, 0.056],
        0.366,
        0.89
      )
  }
  fan(1.641, [0, 0.65, 0], 'spark', 155, {
    r: 0.034,
    color: lava,
    alternate: amber,
    height: 5.1,
    speed: 4.5,
    rim: 1.78,
    life: 0.53
  })
  fan(h, [0, 0.83, 0], 'spark', 1304, {
    r: 0.034,
    color: lava,
    alternate: amber,
    height: 10.06,
    speed: 13.8,
    rim: 0.61,
    delay: 0.28,
    life: 2.1,
    drag: 1.04,
    gravity: 15,
    stretch: 0.76
  })
  fan(h + 0.08, [0, 0.28, 0], 'rock', 395, {
    r: 0.304,
    color: slag,
    alternate: [0.712, 0.145, 0.04],
    height: 10.88,
    speed: 12.1,
    rim: 1.94,
    life: 2.17,
    drag: 1.51,
    gravity: 14.65
  })
  fan(h + 0.046, [0, 0.17, 0], 'mist', 122, {
    r: 2.05,
    color: [0.224, 0.137, 0.089],
    height: 1.98,
    speed: 10.6,
    rim: 1.9,
    life: 1.43,
    gravity: 0.18,
    drag: 1.21
  })
  fan(h + 0.176, [0, 1.21, 0], 'mist', 74, {
    r: 2.21,
    color: [0.111, 0.082, 0.071],
    height: 3.9,
    speed: 4.91,
    rim: 1.71,
    life: 2.39,
    gravity: -0.13,
    drag: 1.48,
    delay: 0.62
  })
  fan(h + 0.537, [0, 0.22, 0], 'star', 334, {
    r: 0.038,
    color: lava,
    height: 3.36,
    speed: 2.11,
    rim: 2.87,
    life: 1.62,
    gravity: 0.12,
    drag: 0.68,
    delay: 0.87
  })
  finish()
  fx.animate = (t, d) => {
    const split = env(0.18, 1.03, 1.31, 1.665, t)
    const potency = (0.55 + 1.3 * split + 0.63 * pulse(t - 1.65, 0.09)) * (1 - step(-0.12, 0.0, d))
    const strike = pulse(d - 0.056, 0.136),
      fire = env(-0.06, 0.05, 0.327, 1.87, d)
    const residual = env(0.23, 0.63, 1.32, 2.4, d)
    glow(0, 0.65, 0, potency * 0.034, 5.7)
    boom(0, 0.97, 0, 1.71 * strike + 0.19 * fire, 8.61)
    fx.lamp(0, 0, 1.55, 0, 3.64, lava, potency + strike + fire)
    for (let i = 0; i < 5; i++) {
      const a = (i * tau) / 5 + t * 0.32,
        k = 2.78 + 0.081 * Math.sin(7 * t + i)
      fx.lamp(
        i + 1,
        k * Math.cos(a),
        0.48,
        k * Math.sin(a),
        1.66,
        lava,
        fire * 0.9 + residual * 0.18 + potency * 0.12
      )
    }
    return potency * 0.54 + strike * 3.2 + fire * 1.58 + residual * 0.36
  }
}
