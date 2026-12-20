import type { EntityView, SimEvent, SimSnapshot } from '../contract'

import { chargeLevel } from '../engine/feedback'
export { chargeLevel } from '../engine/feedback'
export const ceased = (e: EntityView) => e.harmful && e.fireIn === -1
// M0 descends during combat and slides horizontally only during withdrawal.
export const sliding = (e: EntityView) => e.x !== e.px && e.y === e.py

type Interrupted = {
  tick: number
  id: number
  x: number
  y: number
  cx: number
  cy: number
  remaining: number
}
export function chargeHistory() {
  // Snapshot entities mutate in place. Remember only scalar values for exactly one tick.
  const previous = new Map<number, number>()
  const cuts = new Map<number, Interrupted>()
  let last = -1
  function reset() {
    last = -1
    previous.clear()
    cuts.clear()
  }
  function advance(s: SimSnapshot, events: readonly SimEvent[]) {
    if (s.tick !== last + 1) reset()
    last = s.tick
    for (const [id, cut] of cuts) if (s.tick - cut.tick >= 20) cuts.delete(id)
    for (const e of events) {
      const id = e.t === 'coreBreak' ? e.ship : e.t === 'kill' && e.kind === 'gunship' ? e.id : 0
      if (!id || cuts.has(id)) continue
      const remaining = previous.get(id) ?? -1
      if (!chargeLevel(remaining) || events.some((f) => f.t === 'enemyFire' && f.id === id)) continue
      const core = events.find((f) => f.t === 'coreBreak' && f.ship === id)
      const hull = events.find((f) => f.t === 'kill' && f.id === id)
      const x = hull?.x ?? e.x,
        y = hull?.y ?? e.y - 44
      cuts.set(id, { id, tick: s.tick, x, y, cx: core?.x ?? x, cy: core?.y ?? y + 40, remaining })
    }
    previous.clear()
    for (const e of s.entities) if (e.kind === 'gunship') previous.set(e.id, e.fireIn)
  }
  return { advance, reset, cuts }
}

// Paired, tapered traces along the gun housing leave the socket and the fan unobstructed.
export function weaponLights(ctx: CanvasRenderingContext2D) {
  function stroke(x: number, y: number, u: number, v: number, w: number, color: string) {
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(u, v)
    ctx.strokeStyle = color
    ctx.lineWidth = w
    ctx.stroke()
  }
  function charge(x: number, y: number, q: number, offset: number) {
    ctx.save()
    ctx.globalAlpha = 0.48 + 0.52 * q
    if (Math.abs(offset) > 48) {
      const side = Math.sign(offset)
      const f = Math.min(1, q * 3)
      stroke(x + side * 56, y + 24, x + side * (56 - 22 * f), y + 24 - 15 * f, 3, '#eca3ff')
    }
    for (const sign of [-1, 1]) {
      const sx = x + sign * 21
      const end = x + sign * (21 - 12 * q)
      const ey = y - 12 + 27 * q
      stroke(sx, y - 12, end, ey, 6, '#b454fb6b')
      stroke(sx, y - 12, end, ey, 2.4, '#ebadff')
      stroke(end, ey, end + sign * 3, ey - 5, 2.3, '#fbcfff')
    }
    ctx.restore()
  }
  function exhaust(x: number, y: number, dx: number, tick: number) {
    const dir = Math.sign(dx)
    for (const side of [-1, 1]) {
      const sx = x + side * 23,
        sy = y - 41
      const len = 19 + Math.min(12, Math.abs(dx) * 5) + 3 * Math.sin(tick * 0.66 + side)
      stroke(sx, sy, sx - dir * len * 0.68, sy - len * 0.52, 7, '#9868f24a')
      stroke(sx, sy, sx - dir * len * 0.46, sy - len * 0.34, 3, '#ba92fedb')
      stroke(sx, sy, sx - dir * 6, sy - 4, 2, '#f5ceff')
    }
  }
  function collapse(cut: Interrupted, age: number) {
    const q = Math.min(1, age / 7)
    for (const side of [-1, 1]) {
      const x = cut.cx + (cut.x + side * 31 - cut.cx) * q
      const y = cut.cy + (cut.y - 19 - cut.cy) * q
      stroke(x, y, x + side * 6, y - 9, 4, '#bf65fc99')
      stroke(x, y, x + side * 6, y - 9, 1.8, '#f2baff')
    }
  }
  return { charge, exhaust, collapse }
}
