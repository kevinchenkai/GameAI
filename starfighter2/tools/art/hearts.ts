import { FIELD_W, FIELD_H, type Replay, type SimEvent } from '../../src/contract'
import { createSim, decodeInputs } from '../../src/sim'
import { createOverlay } from '../../src/render/overlay'
import { previewSettings } from '../../src/engine/vfx'

// H1–H5: use the real HUD rasterizer. No WebGL readback or simulated colour blending.
export function checkHearts(flights: Replay[]) {
  const canvas = document.createElement('canvas')
  document.body.append(canvas)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  let inspectDiscs: (() => void) | undefined
  const overlay = createOverlay(
    canvas,
    (signal) => {
      if (signal === 'discs') inspectDiscs?.()
    },
    previewSettings('?vfx=1'),
  )
  const sx = canvas.width / FIELD_W,
    sy = canvas.height / FIELD_H
  const counts = { dpr: devicePixelRatio, frames: 0, discs: 0, glints: 0, crossing: 0, inBox: 0 }
  const pixel = (x: number, y: number) => ctx.getImageData(x, y, 1, 1).data
  function run(replay: Replay, round: number, stress = false) {
    const sim = createSim(
      stress ? { ...replay.init, mode: { volley: 'lift', invincible: true } } : replay.init,
    )
    const events: SimEvent[] = []
    overlay.reset()
    for (const input of decodeInputs(replay.inputs)) {
      sim.step(input)
      events.length = 0
      sim.drainEvents(events)
      const s = sim.snapshot,
        p = s.player
      overlay.advance(s, events)
      const bullets = s.entities.filter((e) => e.harmful && (e.kind === 'bullet' || e.kind === 'flak'))
      const box = overlay.hintBox
      // Force an overlap once. The real placement normally prevents this H5 case.
      const inject = round === 11 && s.tick === 2231 && !stress
      if (inject) {
        if (!box || !bullets.length) throw Error('missing H5 fixture')
        const x = box.x + box.width / 2,
          y = box.y + 12
        bullets.push({ ...bullets[0], id: 999999, x, y, px: x, py: y })
      }
      if (stress) {
        const [start, end] = round === 9 ? [3424, 3432] : [3556, 3557]
        if (s.tick > end) break
        if (s.tick < start) continue
      } else if (
        !inject &&
        !events.some((e) => e.t === 'enemyFire' || e.t === 'flakSolid' || e.t === 'playerHit') &&
        !bullets.some((e) => Math.hypot(e.x - p.x, e.y - p.y) < 24)
      )
        continue
      for (const a of [0.5, 1]) {
        const where = 'r' + round + ' t' + s.tick + ' a=' + a + ' stress=' + stress
        const x = (p.px + (p.x - p.px) * a) * sx,
          y = (p.py + (p.y - p.py) * a) * sy
        const centres = bullets
          .map((e) => ({
            x: Math.floor((e.px + (e.x - e.px) * a) * sx),
            y: Math.floor((e.py + (e.y - e.py) * a) * sy),
            id: e.id,
          }))
          .filter((b) => b.x >= 0 && b.x < canvas.width && b.y >= 0 && b.y < canvas.height)
        inspectDiscs = () => {
          for (const b of centres) {
            const [r, g, blue] = pixel(b.x, b.y)
            if (r < 250 || g < 200 || blue < 100 || blue > 125) throw Error('H4 disc ' + b.id + ' ' + where)
            counts.discs++
          }
        }
        const view = inject ? { ...s, entities: [...s.entities, bullets[bullets.length - 1]] } : s
        overlay.draw(view, sim.tuning, a, false, true)
        counts.frames++
        if (stress) counts.crossing++
        for (const b of centres) {
          const [r, g, blue] = pixel(b.x, b.y)
          if (r < 244 || g < 225 || blue < 130 || blue > 180)
            throw Error('H3/H5 glint ' + b.id + ' ' + where + ' rgb=' + [r, g, blue])
          counts.glints++
          if (b.id === 999999) counts.inBox++
        }
        // Sample fully covered interior pixels. The only allowed intrusion is
        // the last glint pass, including its outline and rasterized fringe.
        const radius = p.coreR * Math.min(sx, sy) - 1
        const pad = Math.ceil(radius)
        const left = Math.floor(x) - pad,
          top = Math.floor(y) - pad,
          size = pad * 2 + 1
        const data = ctx.getImageData(left, top, size, size).data
        let white = 0
        for (let v = 0; v < size; v++)
          for (let u = 0; u < size; u++) {
            const i = u + left,
              j = v + top
            if (Math.hypot(i + 0.5 - x, j + 0.5 - y) > radius) continue
            const k = (u + v * size) * 4
            if (Math.min(data[k], data[k + 1], data[k + 2]) >= 248) {
              white++
              continue
            }
            const glint = Math.max(1.1 * sx, 0.82) + 0.8 * sx + Math.SQRT1_2
            if (!centres.some((b) => Math.hypot(i - b.x, j - b.y) <= glint))
              throw Error('H1/H2 heart covered ' + where + ' at ' + i + ',' + j)
          }
        if (!white) throw Error('H2 no visible heart ' + where)
      }
    }
  }
  try {
    flights.forEach((r, i) => run(r, i + 1))
    for (const round of [2, 9]) run(flights[round - 1], round, true)
    if (counts.crossing !== 22 || !counts.discs || counts.discs !== counts.glints || counts.inBox !== 2)
      throw Error('Incomplete H1–H5 samples ' + JSON.stringify(counts))
    return counts
  } finally {
    canvas.remove()
  }
}
