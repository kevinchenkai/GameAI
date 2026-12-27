import { TICK_HZ } from '../../contract'
import type { World } from '../world'

export const UPGRADES = [
  { level: 2, earliest: 30, guaranteed: 45, kills: 12 },
  { level: 3, earliest: 75, guaranteed: 90, kills: 28 },
  { level: 4, earliest: 120, guaranteed: 135, kills: 55 },
] as const

const H1_KILLS = { ice: [9, 23, 50], corona: [7, 23, 48] } as const

/** Resolve after collisions. A kill this tick can advance the next shot, never a shot in flight. */
export function updateWeapons(w: World) {
  const p = w.player
  p.defeated = w.kills
  const next = UPGRADES[(p.weaponLevel ?? 1) - 1]
  const clip = w.level.h1
  const tick = w.tick + (clip?.offset ?? 0)
  if (!next || w.status !== 'playing' || tick < next.earliest * TICK_HZ) return
  const required = clip ? H1_KILLS[clip.scene][next.level - 2] : next.kills
  if (w.kills < required && tick < next.guaranteed * TICK_HZ) return
  p.weaponLevel = next.level
  p.upgradedAt = w.tick
  p.barrel = 0
  p.shotTimer = 1
}
