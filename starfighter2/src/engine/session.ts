import {
  IDLE_INPUT,
  type InputIntent,
  type Replay,
  type ReplayMeta,
  type SimEvent,
  type SimInit,
} from '../contract'
import { isStage, isH1, createRecorder, createSim, jumpTo, runReplay } from '../sim'

// runReplay performs shared structural checks before expanding the input stream.
export function verifyReplay(data: unknown, scope: 'classic' | 'campaign' = 'classic') {
  const replay = data as Replay
  if (scope === 'classic' && isStage(replay?.init?.levelId)) throw Error('H2 → h2.html')
  if (isH1(replay?.init?.levelId)) throw Error('H1 → h1.html')
  const result = runReplay(replay)
  if (!result.ok) throw Error(result.errors[0] ?? '回放哈希不一致')
  if (!result.inputs.length) throw Error('回放没有可播放的输入')
  return { replay, inputs: result.inputs, warnings: result.warnings }
}

// Display-only counters. A lock can be acquired and spent within a single tick.
export class FlightStats {
  peakLocks = 0
  multiVolleys = 0

  observe(events: readonly SimEvent[]) {
    for (const e of events) {
      if (e.t === 'lockGained') this.peakLocks = Math.max(this.peakLocks, e.total)
      if (e.t === 'volley' && e.hits.some((hit) => hit.id !== e.hits[0].id)) this.multiVolleys++
    }
  }
}

export class Flight {
  stats = new FlightStats()
  sim
  recorder
  private playback?: InputIntent[]
  private jumped = false
  readonly events: SimEvent[] = []

  constructor(init: SimInit, meta: ReplayMeta = {}, playback?: InputIntent[]) {
    this.sim = createSim(init)
    this.recorder = createRecorder(init, meta)
    this.playback = playback
  }

  get watching() {
    return !!this.playback
  }
  get eligibleForRecord() {
    return !this.watching && !this.jumped
  }
  get finished() {
    return (
      this.sim.snapshot.status !== 'playing' ||
      (this.playback !== undefined && this.sim.snapshot.tick >= this.playback.length)
    )
  }

  step(input: InputIntent) {
    this.events.length = 0
    if (this.finished) return
    const scripted = this.sim.init.levelId === 'stub-gunship-01'
    this.recorder.step(this.sim, this.playback?.[this.sim.snapshot.tick] ?? (scripted ? IDLE_INPUT : input))
    this.sim.drainEvents(this.events)
    this.stats.observe(this.events)
  }

  export() {
    return this.recorder.finish(this.sim)
  }

  seek(replay: Replay, tick: number, takeOver = false) {
    if (!Number.isSafeInteger(tick) || tick < 0 || tick > replay.ticks) throw Error('无效的回放位置')
    const next = jumpTo(replay, tick)
    this.jumped = true
    this.sim = next.sim
    this.recorder = next.recorder
    if (takeOver) this.playback = undefined
    // jumpTo queues all events for the prefix. Fold them without replaying old audio or effects.
    const prefix: SimEvent[] = []
    this.sim.drainEvents(prefix)
    this.stats = new FlightStats()
    this.stats.observe(prefix)
    this.events.length = 0
    return prefix
  }
}
