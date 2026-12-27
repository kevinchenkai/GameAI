import type { SimSnapshot, SimEvent, Tuning } from '../contract'
import { gatePositions } from '../sim'
import { trials, isTrial } from './trials'
import { echoMarks, notices, enteringRight, missingLock } from './feedback'
import { afterglow } from './afterglow'
import type { Kill } from '../engine/vfx'
import { currentLang } from '../ui/i18n'

// All warnings sit beneath the established lock/round/heart pass.
export function signals() {
  let defeated: Kill | undefined
  const losses = new Map<number, Extract<SimEvent, { t: 'coreBreak' }>>()
  const locks = new Map<number, number>()
  function advance(events: readonly SimEvent[]) {
    for (const e of events) {
      if (e.t === 'kill' && e.kind === 'gunship') defeated = e
      if (e.t === 'coreBreak') losses.set(e.x, e)
      if (e.t === 'lockGained') locks.set(e.target, e.tick)
    }
  }
  function captions(c: CanvasRenderingContext2D, s: SimSnapshot, a: number) {
    c.textAlign = 'center'
    c.font = 'bold 15px system-ui'
    for (const { x, y, width, text, remaining } of notices(s, losses, currentLang() === 'en', a)) {
      c.fillStyle = '#080c20ed'
      c.fillRect(x - width / 2, y - 13, width, 26)
      c.fillStyle = '#e3c5ff'
      c.fillText(text, x, y + 5, width - 6)
      if (remaining !== undefined) {
        c.fillStyle = '#483759'
        c.fillRect(x - width / 2, y + 11, width, 4)
        c.fillStyle = '#ceabff'
        c.fillRect(x - width / 2, y + 11, width * remaining, 4)
      }
    }
  }
  function paint(c: CanvasRenderingContext2D, s: SimSnapshot, a: number, tuning?: Readonly<Tuning>) {
    if (!isTrial(s.levelId)) return
    if (defeated && (s.levelId === 'ice' || s.levelId === 'corona'))
      afterglow(c, defeated, s.tick - 1 + a, s.levelId === 'ice')
    const tick = s.tick + trials[s.levelId].offset
    const lilac = '#d6b3ff',
      shadow = '#090922',
      dim = '#918faa'
    function stroke(points: number[], color = lilac, width = 2) {
      c.beginPath()
      c.moveTo(points[0], points[1])
      for (let j = 2; j < points.length; j += 2) c.lineTo(points[j], points[j + 1])
      c.strokeStyle = shadow
      c.lineWidth = width + 2
      c.stroke()
      c.strokeStyle = color
      c.lineWidth = width
      c.stroke()
    }
    let marked = false
    for (const { x, y, count } of echoMarks(s, tick)) {
      const underHull = Math.hypot(x - s.player.x, y - s.player.y) < 28
      if (s.levelId === 'corona' && underHull && !marked) {
        marked = true
        const px = s.player.px + (s.player.x - s.player.px) * a
        const py = s.player.py + (s.player.y - s.player.py) * a
        for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
          stroke([px + dx * 22, py + dy * 32, px + dx * 29, py + dy * 29,
            px + dx * 32, py + dy * 22], '#ceb6f6', 2.5)
        }
      }
      c.globalAlpha = underHull ? 0.25 : 1
      stroke([x - 7, y, x, y - 7, x + 4, y - 3])
      stroke([x + 7, y, x, y + 7, x - 4, y + 3])
      for (let i = 0; i < count; i++) {
        const cx = x + (i - (count - 1) / 2) * 7
        stroke([cx - 1, y - 13, cx + 1, y - 13], lilac, 3)
      }
      c.globalAlpha = 1
    }
    const gap = missingLock(s, tuning)
    if (gap) {
      const x = gap.x + 9, y = gap.py + (gap.y - gap.py) * a - 36
      stroke([x - 6, y - 6, x, y, x + 6, y - 6], '#90eddd', 3)
    }
    let next = Infinity
    for (const e of s.entities) {
      const u = e.h1
      if (u?.role === 'shutter' && !u.stopped && tick >= u.warnAt && tick < u.fireAt)
        next = Math.min(next, u.fireAt)
    }
    if (s.levelId === 'h1-anchors' || s.levelId === 'ice')
      for (const anchor of s.entities) {
        if (anchor.h1?.role !== 'mooring' || !anchor.h1.group || !anchor.locks) continue
        const age = s.tick - (locks.get(anchor.id) ?? -100)
        const ay = anchor.py + (anchor.y - anchor.py) * a
        for (const gate of s.entities) {
          if (gate.h1?.role !== 'shutter' || gate.h1.group !== anchor.h1.group || gate.h1.stopped) continue
          const gx = gate.x,
            gy = gate.py + (gate.y - gate.py) * a
          if (age < 12) {
            c.globalAlpha = 0.42 * (1 - age / 12)
            stroke([anchor.x, ay - 24, gx, gy + 14], lilac, 2)
            c.globalAlpha = 1
          }
          stroke(
            [gx - 27, gy - 1, gx - 27, gy - 15, gx, gy - 21, gx + 27, gy - 15, gx + 27, gy - 1],
            '#dfbaff',
            3,
          )
        }
        for (const bullet of s.entities) {
          if (bullet.gateGroup !== anchor.h1.group || bullet.y >= s.player.y + 16) continue
          const by = bullet.py + (bullet.y - bullet.py) * a
          stroke([bullet.x - 4, by - 13, bullet.x + 4, by - 13], lilac, 2)
        }
      }
    for (const e of s.entities) {
      const u = e.h1
      if (!u || u.stopped) continue
      const x = e.px + (e.x - e.px) * a,
        y = e.py + (e.y - e.py) * a
      if ((u.role === 'scribe' || u.role === 'chord') && u.sealedUntil > tick) {
        // An armoured fork keeps its targeting lines clear between the plates.
        const edge = u.role === 'chord' ? 23 : 13
        for (const d of [-1, 1])
          stroke([x + d * edge, y - 7, x + d * (edge - 4), y + 7, x + d * 4, y + 11],
            e.hitFlash ? '#c8cbfd' : '#a7aacc', 4)
      }
      if ((u.role === 'shutter' || u.role === 'scribe' || u.role === 'chord') &&
          e.hitFlash && u.sealedUntil > tick) {
        for (const d of [-1, 1]) {
          const travel = 3 - e.hitFlash
          const edge = u.role === 'chord' ? 13 : 7
          stroke([x + d * (edge + travel), y + 14, x + d * (edge + 9 + 2 * travel), y + 21], '#a6c4f8', 2)
          if (u.role !== 'shutter') stroke([x + d * edge, y + 17, x + d * (edge + 3), y + 23 + travel], '#c9cafa')
        }
      }
      if (u.sealedUntil > tick && (u.role === 'socket' || u.role === 'mooring' || u.role === 'relay')) {
        if (u.role === 'socket') {
          for (const h of [-7, 0, 7]) stroke([x - 12, y + h, x + 12, y + h], dim, 4)
        } else {
          for (const d of [-1, 1]) stroke([x + d * 19, y - 11, x + d * 14, y, x + d * 19, y + 11], dim, 4)
        }
      }
      // Match the winch to its row even before the first lock.
      if (s.levelId === 'ice' && u.group && (u.role === 'mooring' || u.role === 'shutter')) {
        const cy = y - (u.role === 'mooring' ? 21 : 24)
        for (const d of u.group % 2 ? [0] : [-4, 4])
          stroke([x + d - 2, cy + 3, x + d + 2, cy - 3], lilac, 2.5)
      }
      if (u.aim)
        for (const mx of u.role === 'chord' ? [x - 36, x + 36] : [x]) {
          const my = u.side ? 180 : 160,
            dx = u.aim.x,
            dy = u.aim.y
          if (dy <= my) continue
          const age = tick - u.warnAt
          const converge = u.role === 'chord' && age < 18
          const k = converge ? 1 : Math.min(
            1,
            (age < 4 ? 55 + (1 - age / 4) * 460 : 55) / Math.max(1, Math.hypot(dx - mx, dy - my)),
          )
          c.globalAlpha = converge ? 0.22 : age < 4 ? 0.34 : 1
          c.setLineDash([4, 6])
          stroke([mx, my, mx + (dx - mx) * k, my + (dy - my) * k], lilac, 2)
          c.setLineDash([])
          c.globalAlpha = 1
        }
      if (u.role === 'breaker' && tick >= u.warnAt && tick <= u.fireAt) {
        for (const cx of gatePositions((u.fireAt - 9312) / 108)) {
          stroke([cx - 14, 175, cx + 14, 175], dim, 6)
          for (const d of [-24, 0, 24]) stroke([cx + d, 172, cx + d, 180], lilac, 4)
        }
      }
      if (s.levelId === 'ice' && enteringRight(u, tick)) {
        // Fixed at the point of entry, not the current off-screen nose. The
        // regular horizontal wind-up takes over at age 60.
        const cx = 464 - 9 * Math.min(1, (tick - u.born - 16) / 30)
        c.fillStyle = '#060c20dc'
        c.beginPath()
        c.moveTo(cx - 8, 351)
        c.lineTo(cx + 10, 337)
        c.lineTo(480, 337)
        c.lineTo(480, 365)
        c.lineTo(cx + 10, 365)
        c.fill()
        stroke([cx + 13, 344, cx, 351, cx + 13, 358], '#e2ccff', 3.5)
        stroke([477, 368, 477, 409, 471, 415], dim, 2)
      }
      if (tick < u.warnAt || tick >= u.fireAt) continue
      const phase = (tick - u.warnAt) / (u.fireAt - u.warnAt)
      if (u.role === 'shutter' || u.role === 'breaker') {
        const boss = u.role === 'breaker'
        // Show later volleys as parked muzzle slots until the first row has fired.
        if (!boss && u.fireAt > next) {
          for (const d of [-24, 0, 24]) stroke([x + d, 149, x + d, 156 + phase * 13], dim, 3)
          continue
        }
        const centres = boss ? gatePositions((u.fireAt - 9312) / 108) : [x]
        const top = boss ? 180 : 150
        for (const cx of centres) {
          if (boss) stroke([240, 150, cx, top - 12, cx, top], dim, 4)
          for (const d of [-24, 0, 24]) {
            const xx = cx + d
            const notch = boss && cx === 240
            if (!notch) stroke([xx, top, xx, top + 16 + phase * 32], lilac, 1.6)
            const tip = notch ? top + 54 + phase * 10 : top + 17 + phase * 32
            stroke([xx - 3, tip - 5, xx, tip, xx + 3, tip - 5])
          }
          // Mark only edges facing a neighbouring emitter.
          for (const d of [-1, 1]) {
            const neighbour = boss
              ? centres.includes(cx + d * 168)
              : s.entities.some(
                  (o) =>
                    o.h1?.role === 'shutter' &&
                    !o.h1.stopped &&
                    o.h1.fireAt === u.fireAt &&
                    (o.x - cx) * d >= 110,
                )
            if (neighbour) stroke([cx + d * 49, top + 57, cx + d * 39, top + 57, cx + d * 39, top + 42])
          }
        }
      } else if (u.role === 'relay') {
        for (const d of [-1, 1]) {
          const edge = x + d * (10 + phase * 11)
          stroke([edge - d * 5, y - 8, edge, y - 5, edge, y + 5, edge - d * 5, y + 8])
        }
      } else if (u.role === 'crook') {
        if (s.levelId === 'ice' && e.y <= 166) {
          c.globalAlpha = 0.32
          c.setLineDash([7, 9])
          stroke([0, y, 480, y], lilac, 1.5)
          c.setLineDash([])
          c.globalAlpha = 1
          // Keep the warning inside narrow viewports without shifting the collider.
          const edge = u.origin < 240 ? 0 : 480
          const d = edge ? -1 : 1
          stroke([edge + d * 3, y - 12, edge + d * 17, y, edge + d * 3, y + 12], lilac, 3)
          if (s.player.y < e.y + 24) {
            const cx = s.player.x
            for (const i of [0, 1]) {
              const cy = e.y + 29 + i * 9
              c.globalAlpha = .78 + .22 * Math.sin(phase * Math.PI * 6 - i)
              stroke([cx - 9, cy - 6, cx, cy, cx + 9, cy - 6], '#e2cdff', 3)
            }
            c.globalAlpha = 1
          }
        }
        const d = u.origin < 240 ? 1 : -1
        for (const i of [0, 1]) {
          const m = x + d * (28 + i * 15 + phase * 16)
          stroke([m, y - 6, m + 7 * d, y, m, y + 6])
        }
      } else if (u.role === 'glider') {
        const d = u.origin < x ? -1 : 1
        stroke([x + 10 * d, y - 18, x + 20 * d, y - 28, x + 12 * d, y - 28])
      }
    }
  }
  return {
    paint,
    captions,
    get defeated() { return defeated },
    advance,
    clear: () => {
      defeated = undefined
      losses.clear()
      locks.clear()
    },
  }
}
