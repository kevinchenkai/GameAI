import { FIELD_H as H, FIELD_W as W, type SimSnapshot } from '../contract'
import { canDestroy, isCandidate } from '../engine/feedback'
import type { VfxSettings } from '../engine/vfx'
import { CATALOG } from '../sim'

export type HintBox = {
  x: number
  y: number
  width: number
  height: number
  gain: number
  count: number
  full: boolean
}
export function lockHints(settings: VfxSettings) {
  let box: HintBox | undefined
  let offsetY = 0
  let side = 0,
    changed = -12,
    taught = -1,
    teaching = false,
    guide = -1
  function advance(s: SimSnapshot) {
    const previous = box
    box = undefined
    guide = -1
    const p = s.player,
      { x, y } = p.reticle
    teaching = taught >= 0 && s.tick - taught < 108
    if (!p.lockTotal) {
      side = 0
      return
    }
    const full = p.lockTotal === p.lockCap
    let gain = 0,
      count = 0,
      nearest = Infinity,
      candidate = false
    for (const e of s.entities) {
      if (!full && isCandidate(e)) {
        candidate = true
        const d = Math.hypot(e.x - x, e.y - y)
        if (settings.guide && p.lockTotal === 3 && !e.locks && d < nearest) {
          guide = e.id
          nearest = d
        }
      }
      if (!canDestroy(e)) continue
      gain += CATALOG.kinds[e.kind === 'core' ? 'gunship' : e.kind].score
      if (settings.clearHint && e.kind === 'core')
        for (const o of s.entities)
          if (o.owner === e.parent && o.harmful && (o.kind === 'bullet' || o.kind === 'flak')) count++
    }
    if (guide >= 0 && taught < 0) {
      taught = s.tick
      teaching = true
    }
    if (!settings.gainHint || !candidate) gain = 0
    if (!gain && !count) return
    // The salvo only fills the reserved second line. Keep the same side for at least 12 ticks.
    const width = 96,
      height = settings.clearHint && (p.lockTotal >= 3 || count) ? 40 : 21
    const ship = s.entities.find((e) => e.kind === 'gunship')
    const traffic = s.entities.some((e) => (e.kind === 'drone' || e.kind === 'dart') && e.harmful)
    const preferred = side || (x < W / 2 ? 1 : -1)
    // The hull is a soft exclusion. Keep a safe fallback if both sides are crowded.
    let fallback: HintBox | undefined
    let fallbackSide = 0,
      fallbackCost = Infinity
    for (const sign of [preferred, -preferred]) {
      if (side && sign !== side && s.tick - changed < 12) continue
      const left = sign > 0 ? x + 78 : x - 78 - width
      if (left < 3 || left + width > W - 3) continue
      const nearHull = ship && Math.abs(ship.x - left - width / 2) < width / 2 + 75
      const offsets =
        nearHull && Math.abs(ship.y - y) < 155
          ? [Math.min(104, ship.y + 120 - y), 104, 58, 12, -82, -128, -36, -174]
          : traffic
            ? [58, 104, 12, -36, -82, -128, -174]
            : [-82, -128, -36, 12, 58, -174, 104]
      // Retain a safe position even after the hull has moved away.
      if (previous && sign === side) offsets.unshift(offsetY, offsetY + 6, offsetY - 6)
      for (const offset of offsets) {
        const top = Math.round(y + offset)
        if (top < 4 || top + height > H - 4) continue
        let contact = false
        const blocked = s.entities.some((e) => {
          const pad =
            (e.kind === 'drone' || e.kind === 'dart') && e.harmful
              ? CATALOG.kinds[e.kind].visualSize / 2 + 1
              : e.kind === 'core'
                ? 37
                : e.targetable
                  ? 31
                  : e.kind === 'flak' || (e.kind === 'bullet' && e.harmful)
                    ? e.radius + 9
                    : 0
          if (!pad) return false
          // Include interpolated positions between the previous and current snapshot.
          const dx = Math.max(left - Math.max(e.x, e.px), Math.min(e.x, e.px) - left - width, 0)
          const dy = Math.max(top - Math.max(e.y, e.py), Math.min(e.y, e.py) - top - height, 0)
          if (dx * dx + dy * dy >= pad * pad) return false
          if (e.kind !== 'drone' && e.kind !== 'dart') return true
          contact = true
          return false
        })
        if (blocked) continue
        // Prefer clipping the decorative hull edge to covering a contact enemy.
        const clipsHull = nearHull && Math.abs(ship.y - top - height / 2) < height / 2 + 56
        const cost = (clipsHull ? 1 : 0) + (contact ? 2 : 0)
        if (cost) {
          if (cost < fallbackCost) {
            fallbackCost = cost
            fallback = { x: Math.round(left), y: top, width, height, gain, count, full }
            fallbackSide = sign
          }
          continue
        }
        if (side !== sign) {
          changed = s.tick
          side = sign
        }
        offsetY = top - Math.round(y)
        box = { x: Math.round(left), y: top, width, height, gain, count, full }
        return
      }
    }
    if (fallback) {
      if (side !== fallbackSide) changed = s.tick
      side = fallbackSide
      offsetY = fallback.y - Math.round(y)
      box = fallback
    }
  }
  return {
    advance,
    get box() {
      return box
    },
    get teaching() {
      return teaching
    },
    get guide() {
      return guide
    },
    reset() {
      box = undefined
      side = 0
      changed = -12
      taught = guide = -1
      teaching = false
    },
  }
}
