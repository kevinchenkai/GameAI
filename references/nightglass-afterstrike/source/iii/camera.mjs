export function orbitControls(canvas, opt, paint, cast) {
  const touches = new Map()
  let moved = false,
    span = 0
  function distance() {
    const [a, b] = touches.values()
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  function zoom(factor) {
    opt.zoom = Math.min(2.96, Math.max(0.83, opt.zoom * factor))
    paint()
  }
  function reset() {
    Object.assign(opt, { orbit: 0, pitch: 0, zoom: 1 })
    paint()
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    if (!touches.size) moved = false
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    canvas.setPointerCapture(e.pointerId)
    if (touches.size > 1) {
      moved = true
      span = distance()
    }
  })
  canvas.addEventListener('pointermove', (e) => {
    const prev = touches.get(e.pointerId)
    if (!prev) return
    const dx = e.clientX - prev.x,
      dy = e.clientY - prev.y
    if (!moved && Math.hypot(dx, dy) < 4) return
    moved = true
    prev.x = e.clientX
    prev.y = e.clientY
    if (touches.size === 1) {
      opt.orbit -= (dx * Math.PI * 1.51) / canvas.clientWidth
      opt.pitch = Math.min(0.82, Math.max(-0.19, opt.pitch + (dy * 1.68) / canvas.clientHeight))
      paint()
    } else {
      const size = distance()
      if (span && size) zoom(size / span)
      span = size
    }
  })
  canvas.addEventListener('pointerup', (e) => {
    if (!touches.delete(e.pointerId)) return
    if (!moved) cast()
  })
  for (const name of ['pointercancel', 'lostpointercapture'])
    canvas.addEventListener(name, (e) => touches.delete(e.pointerId))
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoom(
        Math.exp(
          Math.max(
            -0.24,
            Math.min(0.24, -e.deltaY * (e.deltaMode === 1 ? 0.032 : e.ctrlKey ? 0.012 : 0.00185))
          )
        )
      )
    },
    { passive: false }
  )
  return reset
}
