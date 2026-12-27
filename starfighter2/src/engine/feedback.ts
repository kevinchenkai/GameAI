import { FIELD_W, FIELD_H, type EntityView, type SimEvent } from '../contract'

// lockHp is the original pip count on a damaged turret. A salvo only needs the HP still standing.
export function canDestroy(e: Pick<EntityView, 'targetable' | 'hp' | 'locks'>) {
  return e.targetable && e.hp > 0 && e.locks >= e.hp
}

export function effectDelay(e: SimEvent) {
  return e.t === 'kill' && e.kind === 'gunship' && e.by === 'lock' ? 8 : 0
}

export function effectLifetime(e: SimEvent) {
  switch (e.t) {
    case 'enemyFire':
      return 4
    case 'damage':
    case 'flakSolid':
      return 6
    case 'volley':
      return 18
    case 'cancel':
      return 32
    case 'playerHit':
    case 'despawn':
      return 14
    case 'kill':
      return e.kind === 'gunship' ? 36 : 30
    default:
      return 30
  }
}

export function warningRadius(radius: number, trans: number) {
  return radius + 9 * (1 - trans)
}

export function isCandidate(e: EntityView) {
  return e.targetable && e.locks < e.hp && e.x >= 0 && e.x <= FIELD_W && e.y >= 0 && e.y <= FIELD_H
}

// A shared clock for the audible and visible charge.
export const CHARGE_TICKS = 30
export const chargeLevel = (n: number) =>
  n >= 1 && n <= CHARGE_TICKS ? (CHARGE_TICKS + 1 - n) / CHARGE_TICKS : 0

// Centre of the 28 x 22 label. Reserve the same rectangle for captions and drawing.
export function multiplier(x: number, y: number, r: number, ice: boolean) {
  return {
    x: x > FIELD_W - r - 44 ? x - r - 25 : x + r + 21,
    y: Math.min(FIELD_H - 14, Math.max(14, y + (ice ? 32 : 0))),
  }
}

export function beamOpacity(entities: readonly Readonly<EntityView>[], px: number, py: number, a: number) {
  let d2 = 88 ** 2
  for (const e of entities) {
    if (!e.harmful || (e.kind !== 'bullet' && e.kind !== 'flak')) continue
    const dx = e.px + a * (e.x - e.px) - px
    const dy = e.py + a * (e.y - e.py) - py
    d2 = Math.min(d2, dx * dx + dy * dy)
  }
  return .3 + .7 * Math.max(0, (d2 - 32 ** 2) / (88 ** 2 - 32 ** 2))
}
