import { TICK_HZ } from '../contract'

function summarize(values: number[]) {
  const count = values.length
  if (!count) return null
  const total = values.reduce((sum, value) => sum + value, 0)
  const sorted = [...values].sort((a, b) => a - b)
  return {
    count,
    fps: Math.round(((1000 * count) / total) * 10) / 10,
    p95Ms: Math.round(sorted[Math.ceil(count * 0.95) - 1] * 100) / 100,
    slowFrames: values.filter((ms) => ms > 33.3).length,
  }
}

// Wall-clock frame intervals grouped by simulation time. Never sample across a pause or seek.
export class FrameMeter {
  private previous?: number
  private startTick?: number
  private readonly firstTurret: number[] = []
  private readonly firstDart: number[] = []
  private readonly tiers = [0, 0, 0]
  private longest?: { ms: number; tick: number }
  private all: number[] = []
  private pressure: number[] = []
  private crossing: number[] = []
  private finale: number[] = []

  interrupt() {
    this.previous = undefined
  }

  record(now: number, tick: number, tier?: 0 | 1 | 2) {
    this.startTick ??= tick
    const dt = now - (this.previous ?? now)
    this.previous = now
    if (dt <= 0) return
    const second = tick / TICK_HZ
    this.all.push(dt)
    if (tier !== undefined) this.tiers[tier]++
    if (!this.longest || dt > this.longest.ms) this.longest = { ms: dt, tick }
    if (second >= 20 && second < 21) this.firstTurret.push(dt)
    if (second >= 22 && second < 23) this.firstDart.push(dt)
    if (second >= 42 && second < 52) this.pressure.push(dt)
    if (second >= 46.4 && second < 47.4) this.crossing.push(dt)
    if (second >= 50 && second <= 60) this.finale.push(dt)
  }

  report() {
    return {
      startTick: this.startTick,
      longest: this.longest && { tick: this.longest.tick, ms: Math.round(this.longest.ms * 100) / 100 },
      tiers: { low: this.tiers[0], medium: this.tiers[1], high: this.tiers[2] },
      firstTurret: summarize(this.firstTurret),
      firstDart: summarize(this.firstDart),
      all: summarize(this.all),
      pressure: summarize(this.pressure),
      crossing: summarize(this.crossing),
      finale: summarize(this.finale),
    }
  }
}
