import { FIELD_H, FIELD_W, type EntityView, type SimEvent, type SimSnapshot } from '../contract'

// Extra space shown around the field, in field units. The rules only ever know the field itself.
export type Bleed = Readonly<{ left: number; top: number; right: number; bottom: number }>
export const NO_BLEED: Bleed = { left: 0, top: 0, right: 0, bottom: 0 }

export const fieldOf = (canvas: HTMLElement): HTMLElement => canvas.closest?.('section') ?? canvas

// Safe-area changes can shrink or shift the field without resizing the canvas.
// The main content box also changes when only the space above/below the field changes.
export function observeLayout(canvas: HTMLElement, resize: () => void) {
  const sizes = new ResizeObserver(resize)
  sizes.observe(canvas)
  sizes.observe(fieldOf(canvas))
  const main = canvas.closest?.('main')
  if (main) sizes.observe(main)
}

export function measureBleed(canvas: HTMLElement): Bleed {
  const field = fieldOf(canvas)
  if (field === canvas) return NO_BLEED
  const outer = canvas.getBoundingClientRect(),
    inner = field.getBoundingClientRect()
  // Ignore sub-pixel rounding, so the plain layout keeps its exact projection.
  if (!inner.width || (outer.width - inner.width < 1 && outer.height - inner.height < 1)) return NO_BLEED
  const x = FIELD_W / inner.width,
    y = FIELD_H / inner.height
  return {
    left: Math.max(0, inner.left - outer.left) * x,
    top: Math.max(0, inner.top - outer.top) * y,
    right: Math.max(0, outer.right - inner.right) * x,
    bottom: Math.max(0, outer.bottom - inner.bottom) * y,
  }
}

// Deck units enter just above the field, which a taller view can see. Let them unfold there.
export const unfold = (y: number) => Math.min(1, Math.max(0.02, (y + 22) / 34))

const MARGIN = 90

function inView(e: EntityView, b: Bleed) {
  return (
    (e.x !== e.px || e.y !== e.py) &&
    e.x > -b.left - MARGIN &&
    e.x < FIELD_W + b.right + MARGIN &&
    e.y > -b.top - MARGIN &&
    e.y < FIELD_H + b.bottom + MARGIN
  )
}

// The rules drop a unit shortly after it leaves the field. While that spot is still on
// screen, keep drawing it in a straight line until it is out of sight. Display only.
export class Departures {
  private last = new Map<number, EntityView>()
  readonly items: EntityView[] = []

  clear() {
    this.last.clear()
    this.items.length = 0
  }

  advance(s: SimSnapshot, events: readonly SimEvent[], bleed: Bleed) {
    if (bleed === NO_BLEED) {
      if (this.items.length || this.last.size) this.clear()
      return
    }
    for (const e of this.items) {
      const vx = e.x - e.px,
        vy = e.y - e.py
      e.px = e.x
      e.py = e.y
      e.x += vx
      e.y += vy
    }
    for (const e of events) {
      if (e.t !== 'despawn') continue
      const unit = this.last.get(e.id)
      if (!unit) continue
      this.last.delete(e.id)
      if (e.reason !== 'offscreen') continue
      unit.px = unit.x
      unit.py = unit.y
      unit.x = e.x
      unit.y = e.y
      unit.harmful = unit.targetable = false
      unit.hitFlash = 0
      this.items.push(unit)
    }
    // The socket determines the ship's handedness. Keep both until the hull leaves the view.
    for (let i = this.items.length - 1; i >= 0; i--) {
      const unit = this.items[i]
      const anchor = unit.kind === 'core' ? this.items.find((p) => p.id === unit.parent) : unit
      if (!anchor || !inView(anchor, bleed)) this.items.splice(i, 1)
    }
    for (const e of s.entities) {
      if (e.kind === 'shot' || e.kind === 'bullet' || e.kind === 'flak') continue
      if (e.x >= 0 && e.x <= FIELD_W && e.y <= FIELD_H) continue
      const cached = this.last.get(e.id)
      if (cached) Object.assign(cached, e)
      else this.last.set(e.id, { ...e })
    }
  }
}
