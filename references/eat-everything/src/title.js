// Letter the logo at high resolution so its border and arc scale together.
export async function letter(canvas) {
  await document.fonts.load('170px Lucky')
  const c = canvas.getContext('2d'),
    mid = canvas.width / 2
  c.lineJoin = c.lineCap = 'round'
  const ink = '#1f173c'
  function word(txt, y, max, font, tilt, top, bottom, edge) {
    c.font = font + 'px Lucky'
    c.textAlign = 'center'
    const widths = Array.from(txt, (x) => c.measureText(x).width - 3)
    const total = widths.reduce((a, b) => a + b, 0)
    const grad = c.createLinearGradient(0, y - font * 0.76, 0, y)
    grad.addColorStop(0, top)
    grad.addColorStop(0.53, top)
    grad.addColorStop(1, bottom)
    function layer(offset, weight, color, fill = false) {
      c.save()
      c.translate(mid, y + offset)
      c.scale(max / total, 1)
      let pos = -total / 2
      Array.from(txt).forEach((ch, i) => {
        const x = pos + widths[i] / 2
        c.save()
        const nx = (x * 2) / total
        c.translate(x, tilt * nx * nx + [0, 5, -5, 4][i % 4])
        c.rotate(nx * 0.049 + [-0.043, 0.026, -0.031, 0.022][i % 4])
        c.lineWidth = weight
        c.strokeStyle = color
        c.fillStyle = color
        if (fill) c.fillText(ch, 0, 0)
        else c.strokeText(ch, 0, 0)
        c.restore()
        pos += widths[i]
      })
      c.restore()
    }
    layer(31, 47, ink)
    layer(0, 47, ink)
    layer(16, 22, edge)
    layer(5, 21, ink)
    layer(-1, 12, ink)
    layer(0, 0, grad, true)
  }
  function line(x, y, dx, dy) {
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + dx, y + dy)
    c.strokeStyle = ink
    c.lineWidth = 40
    c.stroke()
    c.strokeStyle = '#ffdf33'
    c.lineWidth = 18
    c.stroke()
  }
  for (const s of [-1, 1]) {
    line(mid + s * 349, 154, 97 * s, -60)
    line(mid + s * 383, 211, 98 * s, -15)
    line(mid + s * 311, 93, 23 * s, -44)
  }
  word('EAT', 223, 535, 248, 13, '#ffffff', '#d2f4ff', '#7289cf')
  word('EVERYTHING', 413, 1351, 228, 33, '#ffe531', '#ff9c12', '#e45021')
}
