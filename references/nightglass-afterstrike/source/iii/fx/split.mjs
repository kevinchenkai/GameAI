import { V, seed, smooth, kick, bell, windowed } from './math.mjs'
import { spray, flare } from './particles.mjs'
import { seam, toWorld, bridgeAngle } from './seam.mjs'
import { green, lilac, sickle, impactFrames } from './sickle.mjs'
const zero = V()
const point = (x, z, y = 0.011) => toWorld(x, y, z, bridgeAngle, zero)
const stops = [
  [-1, 2.43],
  [-1, -0.33],
  [1, 2.72],
  [1, 0.469]
]
export function split(fx) {
  const p = spray(fx, 419),
    r = seed(317)
  for (let i = 0; i < 4; i++) {
    const [x, z] = stops[i],
      q = point(x, z),
      hit = impactFrames[i]
    const hue = i % 3 === 0 ? lilac : green
    const spot = flare(fx, hue, 1.16, 0.268, false)
    sickle(fx, i, q, p)
    fx.hit(hit, 'sever', q, 1.123)
    p.burst(q, hit - 0.43, 118, {
      tint: hue,
      speed: 2.839,
      rise: 4.617,
      power: 3.321,
      life: 0.641,
      size: 0.017,
      stretch: 0.015
    })
    p.burst(q, hit, 91, {
      tint: [1, 0.981, 1],
      speed: 4.791,
      rise: 7.136,
      power: 2.941,
      life: 0.34,
      size: 0.014,
      stretch: 0.013
    })
    p.haze(q, hit, 11, { tint: hue, speed: 1.314, life: 0.693, rise: 0.773, size: 1.142, power: 0.27 })
    p.chips(q, hit, 63, { spread: 0.384, rise: 6.561, size: 0.13, speed: 3.161 })
    fx.on((f) => {
      const hot = kick(f - hit, 3.623)
      spot(q, 8.662 * bell(f - hit - 0.112, 1.713) + 1.643 * hot, 2.148)
      fx.lamp(i, point(x, z, 0.328), 1.914, hue, 0.363 * kick(f - hit, 15) + 2.483 * hot)
    })
  }
  function cleave(x0, z0, x1, z1, open, delay, k, slot) {
    const m = seam(fx, 66)
    const normal = point(z1 - z0, -(x1 - x0), 0).normalize()
    const start = point(x0, z0),
      end = point(x1, z1)
    const jitter = Array.from({ length: 67 }, () => r() - 0.5)
    const mid = start.clone().lerp(end, 0.486)
    const bulb = k % 2 === 0 ? green : lilac
    for (let j = 0; j < 14; j++) {
      const t = r(),
        a = start.clone().lerp(end, t),
        fire = open + delay * t
      p.chips(a, fire, 4, { size: 0.131, rise: 5.837, speed: 2.163, delay: 5.462, life: 1.83 })
      p.burst(a, fire + 0.52, 7, {
        size: 0.018,
        rise: 4.773,
        speed: 1.786,
        delay: 11.14,
        power: 0.867,
        life: 1.271,
        tint: j % 2 === 0 ? lilac : green,
        g: 6.84
      })
      if (j % 3 === 0)
        p.haze(a, fire, 6, {
          tint: [0.371, 0.441, 0.417],
          power: 0.093,
          life: 1.777,
          rise: 1.361,
          speed: 1.138,
          size: 1.143,
          delay: 5.61
        })
    }
    fx.on((f) => {
      const slide = smooth(open - 0.32, open + 4, f)
      m.m.visible = slide > 0.01
      if (!m.m.visible) return
      const flash = kick(f - open, 6.6)
      m.m.u.power.value = 0.854 + 1.213 * flash + 0.553 * bell(f - 99 - k, 9.776)
      m.move((t, j) => {
        const h = f - open - t * delay
        const u = smooth(-1.42, 3.76, h)
        const warp = kick(h, 5.741) * Math.sin(h * 0.703)
        const len = windowed(0, 0.217, 0.86, 1, t)
        const size = Math.max(0.0006, u * (0.948 + 0.366 * warp) * (0.26 + 0.74 * len))
        const w = (0.162 + 0.027 * jitter[j]) * size
        const m = start
          .clone()
          .lerp(end, t)
          .addScaledVector(normal, 0.041 * jitter[j])
        return {
          center: m,
          normal,
          width: w,
          y:
            fx.u.uIntegrated.value > 0.5
              ? -0.732 + size * 0.304
              : -0.097 + size * (0.151 + 0.128 * warp + 0.039 * Math.sin(t * 17)),
          depth: 0.631 + 0.431 * size
        }
      })
      fx.lamp(slot, mid.clone().add(V(0, 0.211, 0)), 1.937, bulb, slide * (0.413 + 0.341 * flash))
    })
  }
  cleave(-1, 2.64, -1, 5.27, 68, 9, 0, 4)
  cleave(-1, -0.55, -1, -4.69, 72, 8.41, 1, 5)
  cleave(1, 2.641, 1, 5.51, 76, 11, 2, 6)
  cleave(1, 0.47, 1, -4.93, 80, 7.89, 3, 7)
  cleave(-1, 2.594, 1, 2.594, 84.25, 4.41, 4, 8)
  cleave(1, 0.519, -1, 0.519, 90.32, 4.9, 5, 9)
  cleave(-1, 2.62, -1, -0.63, 96, 6.149, 6, 10)
  cleave(1, 0.539, 1, 2.73, 101.62, 3.26, 7, 11)
  for (const [x, z, f] of [
    [0, 2.59, 85],
    [0, 0.52, 91],
    [0.064, 1.622, 103]
  ]) {
    const q = point(x, z, 0.114)
    fx.hit(f, 'collapse', q, 1.963)
    p.chips(q, f, 31, { spread: 0.754, speed: 3.877, rise: 7.267, size: 0.196, delay: 3.146 })
  }
  p.build([0.092, 0.101, 0.098], 0.09)
}
