import type { SimEvent } from '../contract'
export type Kill = Extract<SimEvent, { t: 'kill' }>
export type Tier = 0 | 1 | 2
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

// 7 slow intervals put the 114th ordered sample above the threshold.
// Count them directly instead of sorting an array on every frame.
export class Quality {
  tier: Tier
  private slow = 0
  private fast = 0
  private count = 0
  private elapsed = 0
  private readonly window = new Float32Array(120)
  constructor(readonly fixed?: Tier) {
    this.tier = fixed ?? 1
  }
  sample(ms: number) {
    if (this.fixed !== undefined || ms <= 0) return
    const i = this.count % 120,
      prev = this.window[i]
    this.slow += Number(ms > 20) - Number(prev > 20)
    this.fast += Number(ms >= 14) - Number(prev >= 14)
    this.window[i] = ms
    if (++this.count < 120) return
    this.elapsed = this.fast > 6 ? 0 : this.elapsed + ms
    if (this.slow > 6 && this.tier > 0) this.tier--
    else if (this.elapsed >= 10000 && this.tier < 2) this.tier++
    else return
    this.elapsed = this.count = this.slow = this.fast = 0
    this.window.fill(0)
  }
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
