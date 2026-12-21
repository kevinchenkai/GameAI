import { TICK_HZ, type SimEvent } from '../contract'
import score from '../assets/bwv847.mp3?url'

const LEVEL = 0.32
type Voice = { source: AudioBufferSourceNode; fader: GainNode; duck: GainNode; origin: number }

// One public-domain score render, outside the eight short SFX voices. Rebuild the source
// from the current tick on resume, seek or late download. Never block the simulation.
export class BattleMusic {
  enabled = true
  startTick?: number
  private buffer?: AudioBuffer
  private request?: Promise<ArrayBuffer | undefined>
  private starts = 0
  private resyncs = 0
  private failures = 0

  private loading = false
  private failed = false
  private ended = false
  private voice?: Voice
  private fading?: Voice

  report() {
    return { starts: this.starts, resyncs: this.resyncs, failures: this.failures }
  }

  // Fetch only compressed bytes in the hangar. No AudioContext or autoplay until a gesture.
  prefetch() {
    if (!this.enabled || this.buffer || this.request || this.loading) return
    this.request = fetch(score, { priority: 'low' })
      .then((r) => (r.ok ? r.arrayBuffer() : undefined))
      .catch(() => undefined)
    // A failed speculative request must not prevent a retry at launch.
    void this.request.then((bytes) => {
      if (!bytes && !this.loading) this.request = undefined
    })
  }

  get status() {
    if (!this.enabled) return 'off'
    if (this.failed) return 'unavailable'
    if (this.voice) return 'playing'
    return this.loading ? 'loading' : 'idle'
  }

  private async prepare(ctx: AudioContext) {
    this.prefetch()
    this.loading = true
    try {
      const bytes = await this.request
      if (!bytes) throw Error('Music unavailable')
      const decoded = await ctx.decodeAudioData(bytes)
      if (Math.abs(decoded.duration - 60) > 0.15) throw Error('Incomplete music')
      this.buffer = decoded
    } catch {
      this.failures++
      this.failed = true
    } finally {
      this.request = undefined
      this.loading = false
    }
  }

  retry() {
    this.stop()
    this.failed = false
  }

  reset() {
    this.retry()
    this.starts = this.resyncs = this.failures = 0
    this.startTick = undefined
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

  step(ctx: AudioContext | undefined, tick: number, events: readonly SimEvent[]) {
    if (!ctx || !this.enabled || this.failed) {
      if (this.voice) this.stop()
      return
    }
    if (!this.buffer) {
      if (!this.loading) void this.prepare(ctx)
      return
    }
    const now = ctx.currentTime,
      position = tick / TICK_HZ
    if (this.ended || position >= Math.min(60, this.buffer.duration)) return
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
      fader.gain.linearRampToValueAtTime(LEVEL, now + 0.18)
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
      source.start(now, Math.min(position, this.buffer.duration))
      this.starts++
      this.startTick ??= tick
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
