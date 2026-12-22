import { spiral, swirlPads, lavaCenter, orbitLanes } from './expansion.js'
import { TAU, PI } from './island.js'

export function drawExpansion(c, map, rnd, blob, line, circle) {
  const candy = map === 3,
    pepper = map === 4
  c.fillStyle = candy ? '#fff5c6' : pepper ? '#a73545' : '#8070bc'
  c.fillRect(-35, -35, 70, 70)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  if (candy) {
    blob(0, 0, 33.7, 33.7, '#f17cb3')
    blob(0, 0, 33.1, 33.1, '#ffb4df')
    for (let i = 0; i < 950; i++) {
      const a = rnd() * TAU,
        d = Math.sqrt(rnd()) * 32.8
      blob(
        d * Math.cos(a),
        d * Math.sin(a),
        0.22,
        0.077,
        ['#fffdea', '#fe5597', '#4ee0dc', '#a767dc'][i % 4],
        a * 14,
      )
    }
    for (const [size, col] of [
      [3.9, '#e983b0'],
      [3.55, '#fff4ee'],
      [3, '#62dfca'],
      [2.62, '#a9fff1'],
    ]) {
      for (let i = 0; i < 6; i++) {
        const road = Array.from({ length: 92 }, (_, j) => {
          const d = j * 0.35,
            a = spiral(d, i)
          return [d * Math.cos(a), d * Math.sin(a)]
        })
        line(road, col, size)
      }
      circle(17.3, col, size * 0.71)
    }
    for (const [x, z] of swirlPads) {
      blob(x, z, 2.34, 2.34, '#e74077')
      blob(x, z, 2.16, 2.16, '#fffbee')
      blob(x, z, 1.91, 1.91, '#ff3180')
      line(
        Array.from({ length: 88 }, (_, i) => [
          x + Math.cos(i * 0.181) * i * 0.02,
          z + Math.sin(i * 0.181) * i * 0.02,
        ]),
        '#fff4d5',
        0.347,
      )
    }
  } else if (pepper) {
    c.fillStyle = '#ab5754'
    c.fillRect(-33.6, -33.6, 67.2, 67.2)
    for (let i = 0; i < 420; i++) {
      const a = rnd() * 70 - 35,
        b = rnd() * 70 - 35
      blob(a, b, 1.1 + rnd() * 2.1, 0.65 + rnd(), ['#974452', '#934357', '#c86b54'][i % 3], rnd() * PI)
    }
    for (let i = 0; i < 500; i++) {
      const x = rnd() * 68 - 34,
        z = rnd() * 68 - 34
      line(
        [
          [x, z],
          [x + 0.29, z - 0.19],
          [x + 0.79, z - 0.15],
        ],
        '#773144',
        0.086,
      )
    }
    for (const [size, col] of [
      [4.49, '#712039'],
      [4.07, '#ff4221'],
      [3.3, '#ff9012'],
      [2.5, '#ffda2d'],
    ]) {
      const river = Array.from({ length: 141 }, (_, i) => [i / 2 - 35, lavaCenter(i / 2 - 35)])
      line(river, col, size)
      line(
        river.map(([x, y]) => [-y, x]),
        col,
        size,
      )
    }
    for (let i = 0; i < 260; i++) {
      const x = rnd() * 69 - 34.5,
        y = lavaCenter(x) + rnd() * 2 - 1
      blob(x, y, 0.212, 0.078, '#fff980', rnd() - 0.5)
      blob(-y, x, 0.073, 0.211, '#fff980', rnd() - 0.5)
    }
  } else {
    blob(0, 0, 33.6, 33.6, '#393072')
    blob(0, 0, 33.1, 33.1, '#514591')
    for (let i = 0; i < 98; i++) {
      const a = rnd() * TAU,
        d = Math.sqrt(rnd()) * 31,
        r = 0.44 + rnd() * 1.56
      const x = d * Math.cos(a),
        z = d * Math.sin(a)
      blob(x, z, r, r * 0.86, '#7b69bc')
      blob(x, z - 0.14, r * 0.88, r * 0.76, '#302d69')
      blob(x, z - 0.27, r * 0.81, r * 0.642, '#433e83')
    }
    for (let i = 0; i < 800; i++)
      blob(rnd() * 66 - 33, rnd() * 66 - 33, 0.062, 0.063, i % 5 ? '#a59dec' : '#fff1aa')
    for (const [size, col] of [
      [2.49, '#2d265c'],
      [2.14, '#47dad5'],
      [1.96, '#7067ca'],
    ]) {
      for (const d of orbitLanes) circle(d, col, size)
      for (let i = 0; i < 3; i++) {
        const x = 31 * Math.cos((i * PI) / 3),
          z = 31 * Math.sin((i * PI) / 3)
        line(
          [
            [-x, -z],
            [x, z],
          ],
          col,
          size,
        )
      }
    }
    c.setLineDash([0.81, 1.07])
    for (const d of orbitLanes) circle(d, '#b6e9ff', 0.086)
    c.setLineDash([])
    blob(0, 0, 3.62, 3.62, '#332f75')
    circle(3.44, '#94ffdb', 0.149)
    circle(2.91, '#ff95ef', 0.088)
  }
}

// The eight paths share the same bearings as the snack trails.
export function christmasGround(c, rnd, blob, line, circle, bells) {
  c.fillStyle = '#ccedff'
  c.fillRect(-35, -35, 70, 70)
  blob(0, 0, 33.9, 33.9, '#8abce6')
  blob(0, 0, 33.6, 33.6, '#eefcff')
  blob(0, 0, 32.9, 32.9, '#c4e4ff')
  c.lineCap = 'round'
  for (let i = 0; i < 340; i++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * 32.5
    blob(d * Math.sin(a), d * Math.cos(a), rnd() * 1.2, rnd() * 0.37, '#fff6', a)
  }
  for (const [width, color] of [[4.1, '#93b9e6'], [3.9, '#fbffff'], [3.36, '#98d9fa']]) {
    circle(15.6, color, width)
    circle(25, color, width)
    for (let i = 0; i < 4; i++) {
      const x = 31.9 * Math.cos(i * PI / 4), z = 31.9 * Math.sin(i * PI / 4)
      line([[-x, -z], [x, z]], color, width)
    }
  }
  for (let i = 0; i < 8; i++) {
    c.save()
    c.rotate(i * PI / 4)
    for (let j = 0; j < 35; j++) {
      const d = 4 + j * 0.82
      if (Math.abs(d - 15.6) < 2 || Math.abs(d - 25) < 2) continue
      for (const s of [-1,1]) {
        const x = 1.82 * s
        line([[x, d],[x, d + 0.44]], j % 2 ? '#e9425d' : '#039172', 0.22)
      }
    }
    c.restore()
  }
  for (let i = 0; i < 950; i++) {
    const a = rnd() * TAU, d = Math.sqrt(rnd()) * 33
    blob(d * Math.sin(a), d * Math.cos(a), 0.095, 0.045, '#fff9')
  }
  blob(0, 0, 3.8, 3.8, '#fffdf8')
  blob(0, 0, 3.54, 3.54, '#077660')
  circle(3.24, '#ffdd5f', 0.12)
  for (let i = 0; i < 6; i++) {
    c.rotate(TAU / 6)
    line([[0, 0], [0, 2.86]], '#d7fff8', 0.16)
    line([[-0.6, 2.4], [0, 1.88], [0.6, 2.4]], '#d7fff8', 0.16)
  }
  for (const [x, z] of bells) {
    blob(x, z, 1.38, 1.38, '#fff7b6')
    blob(x, z, 1.24, 1.24, '#f42d50')
    for (let i = 0; i < 12; i++) {
      const a = TAU * i / 12
      blob(x + Math.cos(a), z + Math.sin(a), 0.082, 0.082, '#ffe390')
    }
  }
}
