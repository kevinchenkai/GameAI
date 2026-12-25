export type Tier = 0 | 1 | 2

const recoveryMs = [10000, 30000, 60000]

// 7 slow intervals put the 114th ordered sample above the threshold.
// Count them directly instead of sorting an array on every frame.
export class Quality {
  tier: Tier
  private slow = 0
  private fast = 0
  private count = 0
  private elapsed = 0
  private recoveries = 0
  private readonly window = new Float64Array(120)
  private readonly steady = new Uint8Array(120)
  private steadyCount = 0
  private sum = 0
  private checked = false
  private lowRefresh = false
  readonly pacing: { detectedAt?: number; endedAt?: number } = {}
  readonly changes: { tick: number; from: Tier; to: Tier; slowFrames: number }[] = []
  constructor(readonly fixed?: Tier) {
    this.tier = fixed ?? 1
  }
  private clearWindow() {
    this.elapsed = this.count = this.slow = this.fast = 0
    this.steadyCount = this.sum = 0
    this.steady.fill(0)
    this.window.fill(0)
  }
  reset() {
    this.clearWindow()
    this.tier = this.fixed ?? 1
    this.checked = this.lowRefresh = false
    this.pacing.detectedAt = this.pacing.endedAt = undefined
    this.recoveries = this.changes.length = 0
  }
  // submitMs belongs to the preceding display frame, just like the interval.
  // Only classify the opening window. A mid-fight slowdown must still lower quality.
  sample(ms: number, tick: number, submitMs?: number) {
    // Keep cold-start stalls in FrameMeter, out of the adaptation window.
    if (this.fixed !== undefined || tick < 60 || ms <= 0 || !Number.isFinite(ms)) return
    const i = this.count % 120,
      prev = this.window[i]
    this.slow += Number(ms > 20) - Number(prev > 20)
    // A stable 60 Hz panel can return to medium. High still requires headroom.
    const ceiling = this.tier === 0 ? 18.5 : 14
    this.fast += Number(ms >= ceiling) - Number(prev >= ceiling)
    if (!this.checked || this.lowRefresh) {
      this.sum += ms - prev
      const steady = Number(ms >= 30 && ms <= 36 && submitMs !== undefined && submitMs >= 0 && submitMs < 14)
      this.steadyCount += steady - this.steady[i]
      this.steady[i] = steady
    }
    this.window[i] = ms
    if (++this.count < 120) return
    if (!this.checked) {
      this.checked = true
      if (this.steadyCount >= 114 && Math.abs(this.sum / 120 - 1000 / 30) <= 0.8) {
        this.lowRefresh = true
        this.pacing.detectedAt = tick
      }
    }
    if (this.lowRefresh) {
      // Ignore only intervals that look like a 30 Hz cadence with spare CPU time.
      // Seven other slow frames still trigger the normal downgrade below.
      if (this.slow - this.steadyCount <= 6 && this.sum / 120 <= 34.5) {
        if (120 - this.slow <= 6) return
        // Faster callbacks resumed. Don't count the previous 30 Hz samples as stalls.
        this.lowRefresh = false
        this.pacing.endedAt = tick
        this.clearWindow()
        return
      }
      this.lowRefresh = false
      this.pacing.endedAt = tick
    }
    this.elapsed = this.fast > 6 ? 0 : this.elapsed + ms
    const from = this.tier
    const waitMs = from === 0 ? recoveryMs[Math.min(this.recoveries, 2)] : 10000
    if (this.slow > 6 && from > 0) this.tier = from === 2 ? 1 : 0
    else if (this.elapsed >= waitMs && from < 2) {
      if (from === 0) this.recoveries++
      this.tier = from === 0 ? 1 : 2
    } else return
    this.changes.push({ tick, from, to: this.tier, slowFrames: this.slow })
    this.clearWindow()
  }
}
