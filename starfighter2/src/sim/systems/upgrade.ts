import { TICK_HZ } from '../../contract'
import type { World } from '../world'

export const UPGRADES = [
  { level: 2, earliest: 30, guaranteed: 45, kills: 12 },
  { level: 3, earliest: 75, guaranteed: 90, kills: 28 },
  { level: 4, earliest: 120, guaranteed: 135, kills: 55 },
] as const

/** Resolve after collisions. A kill this tick can advance the next shot, never a shot in flight. */
export function updateWeapons(w: World) {
  const p = w.player
  p.defeated = w.kills
  const next = UPGRADES[(p.weaponLevel ?? 1) - 1]
  if (!next || w.status !== 'playing' || w.tick < next.earliest * TICK_HZ) return
  if (w.kills < next.kills && w.tick < next.guaranteed * TICK_HZ) return
  p.weaponLevel = next.level
  p.upgradedAt = w.tick
  p.barrel = 0
  p.shotTimer = 1
}
