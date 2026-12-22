import { christmas, west } from './adventure.js'

export const bells = [[0, -10], [10, 0], [0, 10], [-10, 0]]
export const horseshoes = [[0, -9], [9, 0], [0, 9], [-9, 0], [-14, -14], [14, -14], [14, 14], [-14, 14]]
// The same coordinates drive the ground art, food trails and player bonuses.
const tau = 2 * Math.PI
export const swirlPads = [
  [0, -9],
  [0, 9],
  [-9, 0],
  [9, 0],
  [-15, -15],
  [-15, 15],
  [15, -15],
  [15, 15],
]
export const lavaCenter = (x) => 4.2 * Math.sin(x * 0.25)
export function lava(x, z) {
  return Math.abs(z - lavaCenter(x)) < 1.65 || Math.abs(x + lavaCenter(z)) < 1.65
}
export const spiral = (d, i) => (i * tau) / 6 + d * 0.047
export const orbitLanes = [7, 16, 25, 31]
export function expansionLayout(map, rnd, put, food, hazards) {
  const candy = map === 3,
    pepper = map === 4
  const sets = map === west
    ? [food, ['barrel'], ['wagon', 'cactus', 'cactusBloom'], ['sheriff', 'bank'], ['waterTower', 'mesa']]
    : map === christmas
      ? [food, ['gift', 'greenGift'], ['pine'], ['gingerHouse'], ['festiveTree']]
      : candy
        ? [food, ['drop', 'blueDrop'], ['lolly', 'cane'], ['cakeShop'], ['candyCastle']]
        : pepper
          ? [food, ['sauce'], ['cactus', 'cactusBloom'], ['tacoStand'], ['volcano']]
          : [food, ['beacon'], ['satellite'], ['lab'], ['rocket']]
  const spots = []
  function place(tier, x, z, angle, model) {
    const clear = [0.42, 0.57, 0.85, 2.38, 2.88][tier]
    if (Math.hypot(x, z) < 1.85) return
    if (candy && swirlPads.some(([a, b]) => (x - a) ** 2 + (z - b) ** 2 < (clear + 1.84) ** 2)) return
    // Keep the permanent gum patches and vent mouths visible under the moving camera.
    if ((candy || pepper) && tier < 3 &&
      hazards.some(h => (x - h.x) ** 2 + (z - h.z) ** 2 < (h.radius + clear) ** 2)) return
    if (spots.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (clear + o.clear) ** 2)) return
    const s = 0.91 + rnd() * 0.155
    const kind = model ?? sets[tier][Math.floor(rnd() * sets[tier].length)]
    const o = put(
      kind,
      x,
      z,
      tier,
      [0.39, 0.53, 1.02, 2.1, 2.55][tier] * s,
      [0.97, 1.43, 3.1, 4.5, 9.6][tier] * s,
      angle ?? (rnd() - 0.5) * (tier > 2 ? 0.79 : 1.65),
      s,
    )
    o.clear = clear
    spots.push(o)
  }
  function ring(tier, d, count, offset) {
    for (let i = 0; i < count; i++) {
      const a = offset + (tau * i) / count
      place(tier, d * Math.cos(a), d * Math.sin(a), tier >= 3 ? -a - tau / 4 : undefined)
    }
  }
  if (map === west) {
    for (const [x, z] of horseshoes) {
      const shoe = put('horseshoe', x, z, 0, 0.61, 1.6, 0, 1.4)
      shoe.clear = 1.12
      spots.push(shoe)
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const face = sz < 0 ? 0 : Math.PI
      place(3, sx * 7, sz * 7, face, sx === sz ? 'sheriff' : 'bank')
      place(3, sx * 20, sz * 7, face, sx !== sz ? 'sheriff' : 'bank')
      place(3, sx * 7, sz * 20, face)
      place(4, sx * 20, sz * 20, face, 'waterTower')
      for (const [x, z] of [[7, 29], [29, 7], [17, 29], [29, 17]])
        place(4, sx * x, sz * z, face, x === 7 ? 'waterTower' : 'mesa')
      place(2, sx * 3.35, sz * 7, 0, 'wagon')
      place(2, sx * 7, sz * 3.38, 0, 'cactusBloom')
    }
    // Line the intersecting streets with food trails.
    for (const lane of [0, -14, 14, -25, 25]) {
      for (let i = -21; i <= 21; i++) {
        const d = i * 1.46
        if (Math.abs(d) + Math.abs(lane) > 49) continue
        const p = lane + 0.66 * Math.sin(d * 0.7)
        place(0, d, p)
        place(0, p, d)
        if (i % 3 === 0) {
          place(1, d, lane - 1.92)
          place(1, lane + 1.92, d)
        }
      }
    }
  } else if (map === christmas) {
    // Snowflake avenues lead to four bells, a village and a forest of star-topped firs.
    for (const [x, z] of bells) {
      const bell = put('goldBell', x, z, 0, 0.65, 1.64, 0, 1.55)
      bell.clear = 1.25
      spots.push(bell)
    }
    ring(4, 29, 12, tau / 24)
    ring(3, 12, 8, tau / 16)
    ring(3, 21, 8, tau / 16)
    ring(2, 7.5, 16, tau / 32)
    ring(2, 23.5, 32, tau / 64)
    for (let i = 0; i < 8; i++) {
      const a = i * tau / 8
      for (let d = 2; d < 32; d += 1.42) place(0, d * Math.cos(a), d * Math.sin(a))
    }
    ring(1, 6.25, 20, 0.12)
    ring(1, 14.45, 52, 0.11)
    ring(2, 17.8, 36, 0.04)
    ring(1, 32.2, 66, 0)
  } else if (candy) {
    // Six winding candy trails with castle gates between the exits.
    ring(4, 28.4, 12, tau / 24)
    ring(3, 13.1, 6, spiral(13.1, 0.5))
    ring(3, 22, 12, spiral(22, 0.25))
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 22; j++) {
        const d = 2 + j * 1.39,
          a = spiral(d, i)
        place(0, d * Math.cos(a), d * Math.sin(a))
      }
    ring(1, 6.3, 20, 0.08)
    ring(2, 10.4, 26, 0)
    ring(1, 17.25, 50, 0.11)
    ring(2, 25.1, 52, 0)
    ring(1, 31.55, 65, 0.29)
  } else if (pepper) {
    // A hot cross flanked by two offset rows of taco stands and a jagged outer rim.
    for (const side of [-1, 1]) {
      for (const j of [-19, -10, 9, 19]) {
        place(4, side * 29, j)
        place(4, j, side * 29)
      }
      for (const j of [-21, -11, 11, 21]) {
        place(3, j, side * 16.5, side > 0 ? Math.PI : 0)
        place(3, side * 16.5, j, (-side * Math.PI) / 2)
      }
      place(3, side * 8.7, -9.2)
      place(3, side * 8.7, 9.2, Math.PI)
    }
    for (let j = -24; j <= 24; j++) {
      const d = j * 1.31,
        a = lavaCenter(d)
      for (const side of [-1, 1]) {
        place(0, d, a + side * 1.27)
        place(0, -a + side * 1.27, d)
        place(1, d, side * 7.1)
        place(1, side * 21, d * 0.83)
        if (j % 2 === 0) {
          place(2, side * 12.3, d)
          place(2, d * 0.79, side * 24)
        }
      }
    }
  } else {
    // Rings joined by six runways. Leap over the labs to reach the rocket perimeter.
    ring(4, 28.7, 12, tau / 24)
    ring(3, 11.55, 6, tau / 12)
    ring(3, 20.7, 12, tau / 24)
    for (const d of orbitLanes) ring(d === 16 ? 1 : d === 31 ? 2 : 0, d, Math.floor(d * 3.29), 0.07)
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 19; j++) {
        const d = 2 + j * 1.58,
          a = (i * tau) / 6
        place(0, d * Math.cos(a), d * Math.sin(a))
      }
    ring(2, 14, 34, 0.03)
    ring(2, 23.4, 52, 0.09)
  }
  // Keep a snack within easy reach in every initial steering direction.
  for (let i = 0; i < 8; i++)
    for (let d = 2; d <= 7; d += 1.62) place(0, d * Math.cos((i * tau) / 8), d * Math.sin((i * tau) / 8))
  for (let i = 0; i < 470; i++) {
    const x = rnd() * 62 - 31,
      z = rnd() * 62 - 31
    if (pepper || map === west ? Math.abs(x) + Math.abs(z) < 50 : Math.hypot(x, z) < 31.7)
      place(i < 95 ? 2 : i % 2, x, z)
  }
}
