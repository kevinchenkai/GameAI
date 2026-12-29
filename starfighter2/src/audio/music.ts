import { TICK_HZ, type LevelId, type SimEvent } from '../contract'
import ring from '../assets/sf2-ring.m4a?url'
import rift from '../assets/sf2-rift.m4a?url'
import corona from '../assets/sf2-corona.m4a?url'
import drill from '../assets/bwv847.mp3?url'

const scores = {
  drill: { id: 'bwv847', url: drill, seconds: 60, gain: 0.32 },
  ring: { id: 'sf2-ring', url: ring, seconds: 180, gain: 0.39 },
  rift: { id: 'sf2-rift', url: rift, seconds: 180, gain: 0.39 },
  corona: { id: 'sf2-corona', url: corona, seconds: 180, gain: 0.39 },
} as const

function scoreFor(id: LevelId) {
  if (id === 'ice') return scores.rift
  if (id === 'corona') return scores.corona
  if (id === 'm1b' || id === 'm1') return scores.ring
  return scores.drill
}

type Voice = { source: AudioBufferSourceNode; fader: GainNode; duck: GainNode; origin: number }

// Keep only the selected score decoded. Each stage has a continuous, tick-aligned timeline.
export class BattleMusic {
  enabled = true
  startTick?: number
  // Absolute page times, shared across restarts while the buffer is reused.
  readonly timing: {
    musicRequestMs?: number
    musicBytesMs?: number
    musicDecodeMs?: number
    musicReadyMs?: number
    musicStartMs?: number
  } = {}
  private score: (typeof scores)[keyof typeof scores] = scores.drill
  private selection = new AbortController()
  private buffer?: AudioBuffer
  private request?: Promise<ArrayBuffer | undefined>
  private readonly startTicks: number[] = []
  private resyncs = 0
  private failures = 0

  private loading = false
  private failed = false
  private ended = false
  private voice?: Voice
  private fading?: Voice

  get trackId() {
    return this.score.id
  }

  select(level: LevelId) {
    const next = scoreFor(level)
    if (next === this.score) return
    this.selection.abort()
    this.selection = new AbortController()
    this.reset()
    this.score = next
    this.buffer = this.request = undefined
    this.loading = false
    this.timing.musicRequestMs = this.timing.musicBytesMs = undefined
    this.timing.musicDecodeMs = this.timing.musicReadyMs = undefined
  }

  report() {
    return {
      starts: this.startTicks.length,
      startTicks: this.startTicks.slice(),
      resyncs: this.resyncs,
      failures: this.failures,
    }
  }

  // Fetch only compressed bytes in the hangar. No AudioContext or autoplay until a gesture.
  prefetch() {
    if (!this.enabled || this.buffer || this.request || this.loading) return
    this.timing.musicRequestMs = Math.round(performance.now())
    this.timing.musicBytesMs = this.timing.musicDecodeMs = this.timing.musicReadyMs = undefined
    const { signal } = this.selection
    this.request = fetch(this.score.url, { priority: 'auto', signal })
      .then((r) => (r.ok ? r.arrayBuffer() : undefined))
      .catch(() => undefined)
    // A failed speculative request must not prevent a retry at launch.
    void this.request.then((bytes) => {
      if (signal.aborted) return
      if (bytes) this.timing.musicBytesMs = Math.round(performance.now())
      else if (!this.loading) this.request = undefined
    })
  }

  get status() {
    if (!this.enabled) return 'off'
    if (this.failed) return 'unavailable'
    if (this.voice) return 'playing'
    return this.loading ? 'loading' : 'idle'
  }

  warm(ctx: AudioContext) {
    if (this.enabled && !this.buffer && !this.failed && !this.loading) void this.prepare(ctx)
  }

  private async prepare(ctx: AudioContext) {
    const { signal } = this.selection
    this.prefetch()
    this.loading = true
    try {
      const bytes = await this.request
      if (signal.aborted) return
      if (!bytes) throw Error('Music unavailable')
      this.timing.musicDecodeMs = Math.round(performance.now())
      const decoded = await ctx.decodeAudioData(bytes)
      // decodeAudioData itself cannot be aborted. Ignore stale results even on A → B → A.
      if (signal.aborted) return
      if (Math.abs(decoded.duration - this.score.seconds) > 0.15) throw Error('Incomplete music')
      this.buffer = decoded
      this.timing.musicReadyMs = Math.round(performance.now())
    } catch {
      if (signal.aborted) return
      this.failures++
      this.failed = true
    } finally {
      if (!signal.aborted) {
        this.request = undefined
        this.loading = false
      }
    }
  }

  retry() {
    this.stop()
    this.failed = false
  }

  reset() {
    this.retry()
    this.startTicks.length = this.resyncs = this.failures = 0
    this.startTick = this.timing.musicStartMs = undefined
  }

  stop(fade = false) {
    this.ended = false
    if (this.fading) {
      this.fading.source.stop()
      this.fading.fader.disconnect()
      this.fading = undefined
    }
    const v = this.voice
    if (!v) return
    this.voice = undefined
    const now = v.source.context.currentTime
    if (fade) {
      this.fading = v
      v.fader.gain.cancelScheduledValues(now)
      v.fader.gain.setTargetAtTime(0, now, 0.055)
      v.source.stop(now + 0.29)
    } else {
      v.source.stop()
      v.fader.disconnect()
    }
  }

  step(ctx: AudioContext | undefined, tick: number, events: readonly SimEvent[], levelLength = 60 * TICK_HZ) {
    if (!ctx || !this.enabled || this.failed) {
      if (this.voice) this.stop()
      return
    }
    if (!this.buffer) {
      this.warm(ctx)
      return
    }
    const now = ctx.currentTime,
      position = tick / TICK_HZ
    if (this.ended || tick >= levelLength || position >= this.buffer.duration) return
    // A background interruption or a long dropped-frame interval can separate
    // the wall clock from the fixed-step simulation. Ignore normal frame jitter.
    if (
      this.voice &&
      (this.voice.source.context !== ctx || Math.abs(now - this.voice.origin - position) > 0.35)
    ) {
      this.resyncs++
      this.stop()
    }
    if (!this.voice) {
      const source = ctx.createBufferSource(),
        fader = ctx.createGain(),
        duck = ctx.createGain()
      source.buffer = this.buffer
      source.connect(duck)
      duck.connect(fader)
      fader.connect(ctx.destination)
      fader.gain.setValueAtTime(0, now)
      fader.gain.linearRampToValueAtTime(this.score.gain, now + 0.18)
      this.voice = { source, fader, duck, origin: now - position }
      source.onended = () => {
        source.disconnect()
        duck.disconnect()
        fader.disconnect()
        // Ignore a late callback from an old voice after resume or resync.
        if (this.voice?.source === source) {
          this.voice = undefined
          this.ended = true
        }
        if (this.fading?.source === source) this.fading = undefined
      }
      source.loop = false
      source.start(now, position)
      this.startTicks.push(tick)
      this.startTick ??= tick
      this.timing.musicStartMs ??= Math.round(performance.now())
    }
    if (
      events.some(
        (e) =>
          e.t === 'flakSolid' ||
          e.t === 'playerHit' ||
          e.t === 'coreBreak' ||
          e.t === 'lockGained' ||
          (e.t === 'kill' && e.kind === 'gunship'),
      )
    ) {
      const gain = this.voice.duck.gain
      gain.cancelScheduledValues(now)
      gain.setTargetAtTime(0.54, now, 0.007)
      gain.setTargetAtTime(1, now + 0.1, 0.06)
    }
  }
}
