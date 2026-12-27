import { multiplier } from '../engine/feedback'
import { DEFAULT_TUNING } from '../sim'
import type { SimEvent, SimSnapshot, Tuning } from '../contract'
import { trials, isTrial } from './trials'
import type { H1Unit } from '../contract/h1'

// Only the two returning blades in h2.3 start at x=481. Earlier tapes
// have the same birth ticks but different approach paths.
export function enteringRight(u: Readonly<H1Unit>, tick: number) {
  return u.role === 'crook' && u.origin === 481 && (u.born === 3810 || u.born === 8730)
    && tick >= u.born + 16 && tick < u.warnAt
}

export function missingLock(s: SimSnapshot, tuning: Readonly<Tuning> = DEFAULT_TUNING) {
  const p = s.player
  if (s.levelId !== 'ice' || p.lockTotal !== 3 || p.lockCap !== 4 || s.status !== 'playing') return
  const anchor = s.entities.find(e => e.h1?.role === 'mooring' && e.targetable && e.locks === 1 && e.hp === 2)
  if (!anchor) return
  // Locks use the anchor centre before it scrolls. An off-reticle anchor
  // needs a full dwell on return. Never guess accumulated charge in the circle.
  const { x, y, r } = p.reticle
  const bottom = tuning.boundsBottom - tuning.reticleOffset + r
  if (anchor.y > bottom) return
  const outside = Math.hypot(x - anchor.x, y - anchor.y) > r
  if (outside) {
    const travel = Math.max(0, anchor.y - anchor.py) * (tuning.lockTicks - 1)
    if (anchor.y + travel > bottom || (p.autoFireIn >= 0 && p.autoFireIn < tuning.lockTicks)) return
  }
  return anchor
}

type Loss = Extract<SimEvent, { t: 'coreBreak' }>
export interface Caption {
  x: number
  y: number
  width: number
  text: string
  remaining?: number
}

/** Work in field units. Labels are dispensable when the flight path is busy. */
export function notices(s: SimSnapshot, losses: ReadonlyMap<number, Loss>, en: boolean, alpha = 1) {
  const out: Caption[] = []
  if (!isTrial(s.levelId)) return out
  const tick = trials[s.levelId].offset + s.tick
  const p = s.player
  const px = p.px + (p.x - p.px) * alpha,
    py = p.py + (p.y - p.py) * alpha
  const ry = py + p.reticle.y - p.y
  function place(x: number, y: number, width: number, text: string, remaining?: number) {
    const close = (cx: number, cy: number, r: number) =>
      Math.abs(cx - x) < width / 2 + r && Math.abs(cy - y) < 13 + r
    if (close(px, py, 42) || close(px, ry, p.reticle.r + 10)) return
    const mult = multiplier(px, ry, p.reticle.r, s.levelId === 'ice')
    if (p.lockTotal >= 2 && close(mult.x, mult.y, 17)) return
    if (
      s.entities.some(
        (b) => b.kind === 'bullet' && close(b.px + (b.x - b.px) * alpha, b.py + (b.y - b.py) * alpha, 14),
      )
    )
      return
    out.push({ x, y, width, text, remaining })
  }
  for (const loss of losses.values()) {
    if (s.tick - loss.tick >= 54) continue
    const side = loss.x < 240 ? -1 : loss.x > 240 ? 1 : 0
    const title =
      side === 0
        ? en
          ? 'CORE'
          : '拆核'
        : side < 0
          ? en
            ? 'L-GUN OFF'
            : '左炮停火'
          : en
            ? 'R-GUN OFF'
            : '右炮停火'
    place(240 + side * 120, 62, 154, title + ' +' + loss.bonus)
  }
  for (const e of s.entities) {
    const u = e.h1
    if (!u || u.stopped) continue
    if (
      u.role === 'mooring' &&
      (s.levelId === 'h1-anchors' || s.levelId === 'ice') &&
      e.locks &&
      e.targetable &&
      e.y <= 500
    ) {
      // Scoring still includes all in-flight rounds, even those below the ship.
      const n = s.entities.filter((b) => b.gateGroup === u.group && b.y < p.y + 16).length
      // Choose the outside edge of the original pair, even if one winch is already gone.
      const peer = trials[s.levelId].entries.find(o=>o.role==='mooring' && o.group===u.group+(u.group%2?1:-1))
      if (n)
        place(
          Math.max(52, Math.min(428, e.x + (peer && peer.x > e.x ? -96 : 96))),
          e.py + (e.y - e.py) * alpha,
          90,
          en ? n + ' ahead' : '前方 ' + n + ' 发',
        )
    }
    if (u.role !== 'socket') continue
    const x = 240 + u.side * 120
    if (u.sealedUntil > tick) {
      const loss = losses.get(480 - e.x)
      const duration = loss ? u.sealedUntil - trials[s.levelId].offset - loss.tick : 198
      const left = u.sealedUntil - tick
      place(
        x,
        62,
        146,
        (en ? 'SEALED ' : '闭甲 ') + (Math.ceil(left / 6) / 10).toFixed(1) + 's',
        left / duration,
      )
    } else if (e.targetable) {
      if (u.sealedUntil && tick - u.sealedUntil < 24) place(x, 62, 106, en ? 'OPEN' : '已开甲')
      else if (!u.side && e.hp === 2 && e.locks < 2) place(x, 62, 108, en ? '2 more' : '还差 2 锁')
      else if (e.locks >= e.hp) {
        const owner = u.side ? e.id : e.parent
        const n = s.entities.filter((b) => b.owner === owner && b.kind === 'bullet').length
        if (n) place(x, 62, 108, en ? 'Clear ' + n : n + ' 发待清')
      }
    }
  }
  return out
}

// A mark outlives the shooter only while a real projectile can still reach it.
// Rebuilding from the snapshot also handles seeks, cancellations and overlap between salvos.
export function echoMarks(s: SimSnapshot, tick: number) {
  type Point = Readonly<{ x: number; y: number }>
  const points = new Map<string, { x: number; y: number; count: number }>()
  function add(point: Point, n: number) {
    const key = point.x + ',' + point.y
    const entry = points.get(key)
    if (entry) entry.count += n
    else points.set(key, { ...point, count: n })
  }
  for (const e of s.entities) {
    const u = e.h1
    if (u?.aim && u.aim.y > (u.side ? 180 : 160)) {
      const n = tick < u.fireAt ? 2 : 1
      add(u.aim, n)
    }
    const mark = e.echoPoint
    if (!mark) continue
    const vx = e.x - e.px,
      vy = e.y - e.py
    const ahead = (mark.x - e.x) * vx + (mark.y - e.y) * vy
    if (ahead >= -3.5 * (e.radius + s.player.coreR)) add(mark, 1)
  }
  return points.values()
}
