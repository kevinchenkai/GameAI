import type { SimEvent } from '../contract'
import { Quality, type Tier } from './quality'

export type Kill = Extract<SimEvent, { t: 'kill' }>
export { Quality, type Tier } from './quality'

export const budgets = [
  { particles: 80, debris: 6, smoke: 0, chain: 1 },
  { particles: 200, debris: 12, smoke: 8, chain: 2 },
  { particles: 400, debris: 24, smoke: 16, chain: 3 },
] as const
export const BEAM_TICKS = 2
export function burstDelay(e: Kill) {
  if (e.by === 'shot') return 0
  return e.kind === 'gunship' ? 8 : BEAM_TICKS
}
export const lifetimes = { gunship: 100, drone: 18, dart: 16, turret: 24, mine: 12 } as const
export function killLife(e: Kill) {
  return e.kind === 'gunship' ? 100 : burstDelay(e) + (lifetimes[e.kind as keyof typeof lifetimes] ?? 18)
}

export function previewSettings(search: string) {
  const q = new URLSearchParams(search)
  const mode = q.get('vfx')
  const hints = q.get('lockHints') ?? 'both'
  const tier = ['low', 'medium', 'high'].indexOf(q.get('quality') ?? '')
  return {
    shadows: !(q.get('perf') === '1' && q.get('shadows') === '0'),
    enabled: mode !== '0' && mode !== 'off',
    bare: mode === 'off',
    guide: q.get('guide') !== '0',
    gainHint: hints === 'gain' || hints === 'both',
    clearHint: hints === 'both',
    quality: new Quality(tier < 0 ? undefined : (tier as Tier)),
  }
}
export type VfxSettings = ReturnType<typeof previewSettings>
