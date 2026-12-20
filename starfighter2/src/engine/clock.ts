import { TICK_HZ as HZ } from '../contract'
const MAX_STEPS = 6
const UNITS_PER_TICK = 1_000_000

export class StepClock {
  private last: number | undefined
  private remainder = 0

  reset() {
    this.last = undefined
    this.remainder = 0
  }

  advance(nowMs: number, step: () => void) {
    // Quantize absolute timestamps, never individual frame durations.
    const now = Math.round(nowMs * HZ * (UNITS_PER_TICK / 1000))
    this.remainder += Math.max(0, now - (this.last ?? now))
    this.last = now
    const due = Math.floor(this.remainder / UNITS_PER_TICK)
    this.remainder %= UNITS_PER_TICK
    for (let i = 0; i < Math.min(due, MAX_STEPS); ++i) step()
    return this.remainder / UNITS_PER_TICK
  }
}
