import { TICK_HZ, type SimEvent } from '../contract'
import { burstDelay } from './vfx'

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

// Optional title-screen control. No scene or HUD updates during the sampling interval.
export class IdleBaseline {
  private times: number[] = []
  private first?: number
  private previous?: number
  result: ReturnType<typeof summarize> = null

  interrupt() {
    this.first = this.previous = undefined
    this.times.length = 0
  }

  sample(now: number) {
    this.first ??= now
    if (now - this.first < 300) return
    if (this.previous !== undefined && now > this.previous) this.times.push(now - this.previous)
    this.previous = now
    if (now - this.first >= 2300) this.result = summarize(this.times)
  }
}

type Transition = {
  kind: 'swift' | 'units' | 'quality' | 'gunship'
  tick: number
  intervalMs: number | null
  worldDpr?: number
}

// Keep actual display order, including repeated ticks on high-refresh panels.
// CPU phase times describe submission only. Nothing waits for the GPU here.
type FrameDetail = {
  tick: number
  tier: 0 | 1 | 2
  updateMs: number
  drawMs: number
  hudMs: number
  intervalMs: number | null
}

const roundMs = (ms: number) => Math.round(ms * 100) / 100

// Wall-clock frame intervals grouped by simulation time. Never sample across a pause or seek.
export class FrameMeter {
  private readonly details: FrameDetail[] = []
  private pendingDetail?: FrameDetail
  private previous?: number
  private startTick?: number
  // Sample the interval ending at the next animation frame, even if the simulation tick repeats.
  private transitions: Transition[] = []
  private pendingFrom = 0
  private readonly pauses: number[] = []
  pausedAt(tick: number) {
    this.pauses.push(tick)
  }
  transition(kind: Transition['kind'], tick: number, worldDpr?: number) {
    const entry: Transition = { kind, tick, intervalMs: null }
    if (worldDpr !== undefined) entry.worldDpr = worldDpr
    this.transitions.push(entry)
  }
  // Checkpoint windows use the tick displayed during the measured interval, even on a skipped tick.
  private readonly checkpoints = [
    60, 120, 132, 294, 600, 715, 1200, 1320, 2932, 3600, 4560, 4800, 5400, 7200, 8100, 9540, 9690, 10260,
  ].map((tick) => ({
    tick,
    values: [] as number[],
    maxMs: 0,
    peakTick: tick,
  }))
  private readonly cadence = { under25: 0, from25to40: 0, from40to50: 0, atLeast50: 0 }
  private readonly firstTurret: number[] = []
  private readonly firstDart: number[] = []
  private readonly tiers = [0, 0, 0]
  private longest?: { ms: number; tick: number }
  private all: number[] = []
  private ticks: number[] = []
  private bursts: { id: number; by: string; killTick: number; tick: number }[] = []

  private pressure: number[] = []
  private crossing: number[] = []
  private finale: number[] = []

  traceFrame(tick: number) {
    const last = this.bursts.at(-1)
    return (
      (tick >= 4700 && tick <= 4900) ||
      (tick >= 7195 && tick <= 7230) ||
      (last !== undefined && tick >= last.killTick && tick <= last.killTick + 30)
    )
  }

  submitted(tick: number, tier: 0 | 1 | 2, start: number, updated: number, drawn: number, end: number) {
    this.pendingDetail = {
      tick,
      tier,
      updateMs: roundMs(updated - start),
      drawMs: roundMs(drawn - updated),
      hudMs: roundMs(end - drawn),
      intervalMs: null,
    }
    this.details.push(this.pendingDetail)
  }

  observe(events: readonly SimEvent[]) {
    for (const e of events) {
      if (e.t === 'kill' && e.kind === 'gunship') {
        // Distinguish the first rendered death frame from the main burst 8 ticks later.
        this.transition('gunship', e.tick)
        this.bursts.push({ id: e.id, by: e.by, killTick: e.tick, tick: e.tick + burstDelay(e) })
      }
    }
  }

  interrupt() {
    this.previous = undefined
    this.pendingDetail = undefined
    this.pendingFrom = this.transitions.length
  }

  record(now: number, tick: number, tier?: 0 | 1 | 2) {
    this.startTick ??= tick
    const dt = now - (this.previous ?? now)
    this.previous = now
    if (this.pendingDetail) {
      if (dt > 0) this.pendingDetail.intervalMs = roundMs(dt)
      this.pendingDetail = undefined
    }
    if (dt <= 0) return
    while (this.pendingFrom < this.transitions.length)
      this.transitions[this.pendingFrom++].intervalMs = Math.round(dt * 100) / 100
    const second = tick / TICK_HZ
    this.all.push(dt)
    this.ticks.push(tick)
    // The old >33.3 counter also catches 34 ms intervals on a steady 30 Hz display.
    if (dt < 25) this.cadence.under25++
    else if (dt < 40) this.cadence.from25to40++
    else if (dt < 50) this.cadence.from40to50++
    else this.cadence.atLeast50++
    for (const window of this.checkpoints) {
      if (Math.abs(tick - window.tick) > 15) continue
      window.values.push(dt)
      if (dt > window.maxMs) {
        window.maxMs = dt
        window.peakTick = tick
      }
    }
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
      pauseTicks: this.pauses.slice(),
      details: this.details.map((frame) => ({ ...frame })),
      transitions: this.transitions.map((t) => ({ ...t })),
      cadence: { ...this.cadence },
      longest: this.longest && { tick: this.longest.tick, ms: Math.round(this.longest.ms * 100) / 100 },
      tiers: { low: this.tiers[0], medium: this.tiers[1], high: this.tiers[2] },
      // At report time include pre-kill samples, even when several ticks ran in one frame.
      gunshipBursts: this.bursts.map((burst) => {
        let peakTick: number | undefined,
          maxMs = 0
        const values = this.all.filter((dt, i) => {
          if (Math.abs(this.ticks[i] - burst.tick) > 15) return false
          if (dt > maxMs) {
            maxMs = dt
            peakTick = this.ticks[i]
          }
          return true
        })
        return {
          ...burst,
          sample: summarize(values),
          peakTick,
          maxMs: values.length ? Math.round(maxMs * 100) / 100 : null,
        }
      }),
      checkpoints: this.checkpoints
        .filter((w) => w.values.length)
        .map((w) => ({
          tick: w.tick,
          ...summarize(w.values),
          maxMs: Math.round(w.maxMs * 100) / 100,
          peakTick: w.peakTick,
        })),
      firstTurret: summarize(this.firstTurret),
      firstDart: summarize(this.firstDart),
      all: summarize(this.all),
      pressure: summarize(this.pressure),
      crossing: summarize(this.crossing),
      finale: summarize(this.finale),
      // The original pressure and finale windows cover the opening minute only.
      m1Crossfire: summarize(
        this.all.filter((_, i) => this.ticks[i] >= 127 * TICK_HZ && this.ticks[i] < 140 * TICK_HZ),
      ),
      m1Withdrawal: summarize(
        this.all.filter((_, i) => this.ticks[i] >= 169 * TICK_HZ && this.ticks[i] < 175 * TICK_HZ),
      ),
    }
  }
}
