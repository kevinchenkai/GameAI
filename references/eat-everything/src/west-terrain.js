// Dusty crossroads, plank sidewalks and a rail line through the edge of town.
export function westGround(c, rnd, blob, line) {
  c.fillStyle = '#d87039'
  c.fillRect(-35, -35, 70, 70)
  for (let i = 0; i < 540; i++) {
    blob(
      70 * rnd() - 35,
      70 * rnd() - 35,
      0.5 + rnd() * 3,
      0.6 + rnd(),
      i % 2 ? '#f08b41' : '#e87a30',
      rnd() * 0.42,
    )
  }
  for (const [width, color] of [
    [8.3, '#ac4b27'],
    [7.8, '#ef9948'],
    [6.8, '#ffc76b'],
  ]) {
    for (const lane of [-14, 0, 14]) {
      line(
        [
          [lane, -35],
          [lane, 35],
        ],
        color,
        width,
      )
      line(
        [
          [-35, lane],
          [35, lane],
        ],
        color,
        width,
      )
    }
  }
  for (let i = 0; i < 1350; i++)
    blob(
      rnd() * 70 - 35,
      rnd() * 70 - 35,
      rnd() * 0.26 + 0.04,
      rnd() * 0.09 + 0.03,
      i % 2 ? '#f9e49966' : '#ac4a1a48',
      -0.24,
    )
  for (let side = 0; side < 4; side++) {
    c.rotate(Math.PI / 2)
    for (const lane of [-14, 0, 14]) {
      for (const offset of [-0.84, 0.84]) {
        c.setLineDash([1.37, 0.3, 0.78, 0.33])
        line(
          [
            [offset + lane, -34],
            [offset + lane, 34],
          ],
          '#bd603934',
          0.15,
        )
        c.setLineDash([])
      }
      for (const x of [-20, -7, 7, 20]) {
        if (lane < 0) continue
        for (let i = -7; i <= 7; i++) {
          c.fillStyle = i % 2 ? '#cc743c' : '#a65a34'
          c.fillRect(x + i * 0.44, lane + 3.56, 0.413, 1.41)
        }
      }
    }
    // A railroad with clipped corners echoes the octagonal shoreline.
    line(
      [
        [-20, -25],
        [20, -25],
        [25, -20],
      ],
      '#99452f',
      2.86,
    )
    for (let i = -20; i <= 20; i += 0.8)
      line(
        [
          [i, -26.26],
          [i, -23.74],
        ],
        '#653124',
        0.38,
      )
    for (const d of [-0.75, 0.75]) {
      const y = -25 + d,
        end = 20 - d * 0.4142
      const track = [
        [-end, y],
        [end, y],
        [-y, -end],
      ]
      line(track, '#462534', 0.29)
      line(track, '#e5be91', 0.135)
    }
  }
  blob(0, 0, 3.58, 3.58, '#853827')
  blob(0, 0, 3.32, 3.32, '#ffe192')
  blob(0, 0, 3.11, 3.11, '#186b71')
  c.beginPath()
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      r = i % 2 ? 1.51 : 2.79
    c.lineTo(Math.sin(a) * r, Math.cos(a) * r)
  }
  c.fillStyle = '#ffbf33'
  c.fill()
  blob(0, 0, 1.1, 1.1, '#ffe991')
}
