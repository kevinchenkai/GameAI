import type { H1Id, StageId } from '../contract'
import { H1, STAGES, isH1, isStage } from '../sim'

export type TrialId = H1Id | StageId
export const trials = { ...H1, ice: STAGES.ice.h1, corona: STAGES.corona.h1 }
export const isTrial = (id: unknown): id is TrialId => isH1(id) || isStage(id)

// Frame intervals exclude time spent in pause, menus and replay scrubbing.
export class TrialFrames {
  private previous = 0
  private frames: number[] = []
  private slow: [number, number][] = []

  resume() {
    this.previous = 0
  }
  add(now: number, tick: number) {
    const ms = now - this.previous
    if (this.previous && ms > 0) {
      this.frames.push(ms)
      if (ms >= 25 && this.slow.length < 100) this.slow.push([tick, Math.round(ms * 10) / 10])
    }
    this.previous = now
  }
  summary() {
    const sorted = this.frames.slice().sort((a, b) => a - b)
    if (!sorted.length) return undefined
    const round = (v: number) => Math.round(v * 10) / 10
    return {
      frames: sorted.length,
      fps: round((1000 * sorted.length) / sorted.reduce((a, b) => a + b, 0)),
      p95Ms: round(sorted[Math.ceil(sorted.length * 0.95) - 1]),
      maxMs: round(sorted[sorted.length - 1]),
      over25: sorted.filter((v) => v >= 25).length,
      over50: sorted.filter((v) => v >= 50).length,
      first100SlowFrames: this.slow,
    }
  }
}

// All times are relative to the Launch gesture. Negative offsets mean preloaded.
// CPU submission costs do not include asynchronous GPU or audio output latency.
export class LaunchTrace {
  private readonly origin = performance.now()
  private readonly marks: Record<string, number> = {}
  private readonly samples: number[][] = []

  mark(name: string) {
    this.marks[name] ??= performance.now()
  }
  captures(tick: number) {
    return tick <= 30 || (tick >= 114 && tick <= 130) || (tick >= 480 && tick <= 620)
  }
  frame(tick: number, begin: number, stepped: number, world: number, raf: number, renderedTick: number) {
    if (!this.captures(tick) || this.samples.length >= (tick <= 30 ? 96 : tick <= 130 ? 160 : 600)) return
    const round = (n: number) => Math.round(n * 100) / 100
    this.samples.push([tick, round(begin - this.origin), round(stepped - begin),
      round(world - stepped), round(performance.now() - world), round(begin - raf), renderedTick])
  }
  summary(assets: Record<string, Record<string, number>>) {
    const offsets = (marks: Record<string, number>) => Object.fromEntries(
      Object.entries(marks).filter(([, t]) => Number.isFinite(t)).map(([k, t]) => [k, Math.round((t - this.origin) * 10) / 10]))
    return {
      ...offsets(this.marks),
      models: Object.fromEntries(Object.entries(assets).map(([k, v]) => [k, offsets(v)])),
      columns: ['fromTick', 'sinceLaunchMs', 'stepMs', 'worldMs', 'overlayAndHudMs', 'rafAgeMs', 'renderedTick'],
      samples: this.samples,
    }
  }
}
