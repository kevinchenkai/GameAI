import type { Tuning } from '../../contract'

/** 全部手感数值集中在这里（延续前作 CONFIG 纪律）。时间单位 tick（1/60 s），距离单位逻辑像素。 */
export const DEFAULT_TUNING: Readonly<Tuning> = Object.freeze({
  dragSensitivity: 1.25,
  keySpeed: 5,
  boundsLeft: 22,
  boundsRight: 458,
  boundsTop: 140,
  boundsBottom: 680,
  spawnX: 240,
  spawnY: 600,
  coreRadius: 4,
  hullMax: 3,
  invulnTicks: 60,
  shotInterval: 5,
  shotSpeed: 15,
  shotDamage: 1,
  shotRadius: 4,
  barrelOffset: 7,
  reticleOffset: 120,
  reticleRadius: 40,
  lockTicks: 9,
  lockCap: 4,
  fullAutoTicks: 48,
  holdTimeoutTicks: 150,
  autoVolleyTicks: 36,
  shardScore: 10,
  coreBonus: 200,
  scrollFar: 0.4,
  scrollPlane: 2,
  scrollBelow: 1.5,
})

export function resolveTuning(overrides?: Partial<Tuning>): Tuning {
  const t: Tuning = { ...DEFAULT_TUNING }
  if (overrides) {
    for (const key of Object.keys(overrides) as Array<keyof Tuning>) {
      const v = overrides[key]
      if (typeof v === 'number' && Number.isFinite(v) && key in DEFAULT_TUNING) t[key] = v
    }
  }
  return t
}
