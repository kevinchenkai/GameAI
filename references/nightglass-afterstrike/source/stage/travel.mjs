import { step, pulse } from '../fx/core.mjs'
export function shot(index, t) {
  const u = Math.min(1, t / 4.24),
    arc = 0.42 * u + 0.58 * step(-0.42, 4.42, t)
  switch (index) {
    case 0:
      return [
        23 - 88 * arc,
        28 + 27 * arc,
        1.25 - 0.24 * arc + 0.14 * pulse(t - 2.39, 0.56) - 0.075 * step(2.68, 3.19, t)
      ]
    case 1: {
      const f = step(0.3, 3.97, t)
      return [-44 + 97 * f, 29 + 17 * f, 1.068 - 0.104 * f]
    }
    case 2:
      return [
        -36 + 116 * arc,
        24 + 37 * arc,
        1.2 - 0.24 * arc + 0.35 * pulse(t - 2.79, 0.43) - 0.13 * step(3.12, 3.57, t)
      ]
    case 3:
      return [
        69 - 142 * arc,
        31 + 19 * step(1.73, 3.56, t),
        1.055 + 0.143 * pulse(t - 2.26, 0.52) - 0.19 * step(2.47, 3.14, t)
      ]
    case 4:
      return [6 + 52 * arc, 42 - 17 * arc, 1.18 + 0.11 * pulse(t - 2.97, 0.45) - 0.17 * step(3.27, 3.91, t)]
    case 5:
      return [
        -24 + 87 * arc,
        31 + 19 * arc,
        1.06 - 0.1 * step(0.2, 1.21, t) + 0.159 * pulse(t - 2.41, 0.49) - 0.101 * step(2.99, 3.98, t)
      ]
    default:
      return [0, 46, 1]
  }
}
