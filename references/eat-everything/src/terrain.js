import { PI, random, TAU } from './island.js'
import { bells } from './expansion.js'
import { drawExpansion, christmasGround } from './expansion-terrain.js'
import { maps, lakes, christmas, west } from './adventure.js'
import { westGround } from './west-terrain.js'
import * as T from 'three'
export function shore(map) {
  const path = new T.Shape()
  if (maps[map].round) {
    path.absarc(0, 0, 34.76, 0, TAU, false)
  } else {
    const corners = [
      [-35, -20],
      [-20, -35],
      [20, -35],
      [35, -20],
      [35, 20],
      [20, 35],
      [-20, 35],
      [-35, 20],
    ]
    path.moveTo(...corners[0])
    for (const a of corners.slice(1)) path.lineTo(...a)
    path.closePath()
  }
  return path
}
export function paintGround(c, w, map) {
  const rnd = random(37)
  c.save()
  c.scale(w / 70, w / 70)
  c.translate(35, 35)
  const blob = (x, y, r, h, col, a = 0) => {
    c.beginPath()
    c.ellipse(x, y, r, h, a, 0, TAU)
    c.fillStyle = col
    c.fill()
  }
  const line = (pts, col, width) => {
    c.beginPath()
    c.moveTo(...pts[0])
    for (const pt of pts.slice(1)) c.lineTo(...pt)
    c.lineWidth = width
    c.strokeStyle = col
    c.stroke()
  }
  const circle = (radius, col, width) => {
    c.beginPath()
    c.arc(0, 0, radius, 0, TAU)
    c.strokeStyle = col
    c.lineWidth = width
    c.stroke()
  }
  if (map === west) {
    westGround(c, rnd, blob, line)
  } else if (map === christmas) {
    christmasGround(c, rnd, blob, line, circle, bells)
  } else if (map >= 3) {
    drawExpansion(c, map, rnd, blob, line, circle)
  } else if (map === 1) {
    c.fillStyle = '#ffd375'
    c.fillRect(-35, -35, 70, 70)
    blob(0, 0, 33.6, 33.6, '#11a062')
    blob(0, 0, 33, 33, '#6ed244')
    for (let i = 0; i < 900; i++) {
      const a = rnd() * TAU,
        d = 31 * Math.sqrt(rnd())
      blob(
        Math.sin(a) * d,
        Math.cos(a) * d,
        0.31 + rnd() * 2,
        0.22 + rnd() * 2,
        i % 2 ? '#62c63c' : '#80d83f',
        a,
      )
    }
    for (const [w, col] of [
      [4.44, '#65ad29'],
      [4.1, '#f7b95d'],
      [3.6, '#ffda82'],
    ]) {
      for (let i = 0; i < 4; i++) {
        c.rotate(PI / 4)
        line(
          [
            [0, -32],
            [0, 32],
          ],
          col,
          w * 0.788,
        )
      }
      for (const d of [8.36, 20.87]) circle(d, col, w)
      blob(0, 0, w, w, col)
    }
    for (let i = 0; i < 4400; i++) {
      const x = rnd() * 68 - 34,
        y = rnd() * 68 - 34
      blob(
        x,
        y,
        0.026 + rnd() * 0.161,
        0.039 + rnd() * 0.06,
        i % 2 ? '#fffbad61' : '#87572136',
        rnd() * PI,
      )
    }
    for (let i = 0; i < 640; i++) {
      const a = rnd() * TAU,
        d = [5.6, 12, 17.95, 24.967, 29.07, 32.636][i % 6] * (1 + (rnd() - 0.5) * 0.078)
      if (Math.abs(Math.sin(a * 4)) < 0.399) continue
      const x = d * Math.cos(a),
        y = d * Math.sin(a)
      for (let j = 0; j < 3; j++)
        blob(x + j * 0.13, y, 0.095, 0.251, ['#409d30', '#257f3c', '#e2f152'][j], j - 1)
      if (i % 4 === 0) {
        const col = i % 8 === 0 ? '#ff3f6c' : '#fffbeb'
        for (let j = 0; j < 5; j++)
          blob(
            x + Math.cos((j * TAU) / 5) * 0.134,
            y + Math.sin((j * TAU) / 5) * 0.134,
            0.113,
            0.135,
            col,
          )
        blob(x, y, 0.111, 0.111, '#ffaf00')
      }
    }
    // A shallow stream encircles the fruit grove, with planks across each of the eight trails.
    for (const [w, col] of [
      [2.43, '#288541'],
      [2.11, '#bfeb72'],
      [1.85, '#16abd2'],
      [1.47, '#38ded6'],
    ])
      circle(14.793, col, w)
    for (let i = 0; i < 124; i++) {
      const a = rnd() * TAU,
        d = 14.13 + rnd() * 1.24
      blob(d * Math.cos(a), d * Math.sin(a), 0.192, 0.038, '#b6ffed', a + PI / 2)
    }
    for (let i = 0; i < 8; i++) {
      c.rotate(PI / 4)
      c.fillStyle = '#783720'
      c.fillRect(-1.72, 12.66, 3.44, 4.228)
      for (let j = 0; j < 9; j++) {
        c.fillStyle = j % 2 ? '#e19a42' : '#fac466'
        c.fillRect(-1.64, 12.72 + 0.463 * j, 3.28, 0.401)
        for (const s of [-1, 1]) blob(s * 1.388, 12.92 + 0.463 * j, 0.063, 0.062, '#5b3c2a')
      }
    }
  } else {
    c.fillStyle = '#d2ecff'
    c.fillRect(-35, -35, 70, 70)
    for (let i = 0; i < 440; i++) {
      blob(
        rnd() * 70 - 35,
        rnd() * 70 - 35,
        0.5 + rnd() * 3,
        0.34 + rnd() * 1.2,
        i % 2 ? '#bcdcff' : '#eefcff',
        -0.32,
      )
    }
    for (let i = 0; i < 2100; i++)
      blob(rnd() * 70 - 35, rnd() * 70 - 35, rnd() * 0.12 + 0.053, 0.075, '#ffffff')
    for (const [x, y, a, b] of lakes) {
      blob(x, y, a + 0.36, b + 0.36, '#fff')
      blob(x, y, a, b, '#4184df')
      const g = c.createLinearGradient(x - a, y - b, x + a, y + b)
      g.addColorStop(0, '#8dfbff')
      g.addColorStop(0.421, '#48c7f7')
      g.addColorStop(1, '#87eaff')
      blob(x, y + 0.09, a - 0.12, b - 0.18, g)
      c.save()
      c.clip()
      for (let i = 0; i < 16; i++) {
        const u = rnd() * 2 * a + x - a,
          v = rnd() * b * 2 + y - b
        line(
          [
            [u, v],
            [u + 5, v - 2.32],
          ],
          '#e4fcff6a',
          i % 2 ? 0.56 : 0.163,
        )
      }
      for (let i = 0; i < 7; i++) {
        const t = (i * TAU) / 7,
          u = x + Math.cos(t) * a,
          v = y + Math.sin(t) * b
        line(
          [
            [u, v],
            [u - (u - x) * 0.221, v - (v - y) * 0.171],
            [u - (u - x) * 0.19 + 0.51, v - (v - y) * 0.21 + 0.36],
            [u - (u - x) * 0.39, v - (v - y) * 0.341],
          ],
          '#f4fdffae',
          0.107,
        )
      }
      for (let i = 0; i < 12; i++) {
        const u = rnd() * a * 2 + x - a,
          v = rnd() * b * 2 + y - b
        blob(u, v, 0.056, 0.312, '#fff')
        blob(u, v, 0.241, 0.045, '#fff')
      }
      c.restore()
    }
    for (let i = 0; i < 4; i++) {
      c.rotate(PI / 2)
      for (const k of [-1, 1]) {
        const q = 19 + k * 0.82
        c.setLineDash([0.355, 0.21])
        line(
          [
            [-24, q],
            [19, q],
          ],
          '#5c89bd66',
          0.326,
        )
      }
      c.setLineDash([])
    }
  }
  c.restore()
}
export function paintSky(c, w, h, map) {
  const colors = [
    ['#1da8fd', '#6adeff', '#c8f9ff', '#fff9d3'],
    ['#17bbd9', '#85eff9', '#fff6aa', '#ffe4a3'],
    ['#373592', '#7790ed', '#ffc7ed', '#fff9eb'],
    ['#9976fa', '#ff96d8', '#ffd8d2', '#fff1b8'],
    ['#782166', '#ff5643', '#ffb347', '#fff376'],
    ['#131347', '#302c87', '#914ae6', '#ff9cdf'],
    ['#0c194a', '#115075', '#55cbbd', '#f1fffc'],
    ['#3c68bc', '#ff9872', '#ffcd71', '#fff0ab'],
  ][map]
  const g = c.createLinearGradient(0, 0, 0, h)
  colors.forEach((color, i) => g.addColorStop(i / 3, color))
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  if (map === west) {
    c.fillStyle = '#ffef9d'
    c.beginPath()
    c.arc(w * 0.72, h * 0.36, h * 0.135, 0, TAU)
    c.fill()
  }
  if (map === 5) {
    const rnd = random(42)
    for (let i = 0; i < 530; i++) {
      const x = rnd() * w,
        y = rnd() * h
      c.fillStyle = i % 2 ? '#fffbef' : '#b8b8ff'
      c.fillRect(x, y, 1.85, 1.85)
      if (i % 11 === 0) {
        c.fillRect(x - 3, y + 0.3, 8, 1)
        c.fillRect(x + 0.3, y - 3, 1, 8)
      }
    }
    c.save()
    c.translate(w * 0.832, h * 0.323)
    c.rotate(-0.41)
    c.fillStyle = '#ffb054'
    c.beginPath()
    c.arc(0, 0, 41, 0, TAU)
    c.fill()
    c.strokeStyle = '#ffb3ed'
    c.lineWidth = 8
    c.beginPath()
    c.ellipse(0, 0, 67, 13, 0, 0, TAU)
    c.stroke()
    c.restore()
  }
  if (map === 2 || map === christmas) {
    const rnd = random(96)
    for (let i = 0; i < 315; i++) {
      const u = rnd() * w,
        y = rnd() * h * 0.59
      c.fillStyle = '#fff9'
      c.fillRect(u, y, 2, 2)
    }
    for (let i = 0; i < w; i++) {
      const y = h * (0.211 + 0.089 * Math.sin(i * 0.0112) + 0.062 * Math.cos(0.0176 * i))
      const g = c.createLinearGradient(0, y - 0.232 * h, 0, y + 0.045 * h)
      g.addColorStop(0, '#82dcf800')
      g.addColorStop(0.812, '#4dffe5b2')
      g.addColorStop(1, '#9affd600')
      c.fillStyle = g
      c.fillRect(i, y - 0.234 * h, 1, 0.29 * h)
    }
  }
}
