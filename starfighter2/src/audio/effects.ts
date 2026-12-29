import fractureUrl from './crystal-fracture.wav?inline'
import { layerSound, type ExtraCue } from './layers'
import { BEAM_TICKS, burstDelay } from '../engine/vfx'
import { canDestroy, isCandidate, chargeLevel, CHARGE_TICKS } from '../engine/feedback'
import type { EntityView, LevelId, SimEvent } from '../contract'

// One-shot sound design: duration, start/end frequency of a transient, noise mix,
// peak level. Pre-render once per context so the cannon only allocates a source.
const presets = {
  latch: [0.22, 1550, 315, 0.62, 0.48],
  launch: [0.42, 135, 860, 0.65, 0.43],
  cannon: [0.085, 1100, 180, 0.45, 0.14],
  impact: [0.068, 480, 100, 0.87, 0.24],
  lockReady: [0.125, 2350, 3700, 0.25, 0.39],
  lockGained: [0.09, 1750, 2900, 0.14, 0.22],
  volley: [0.32, 1800, 110, 0.46, 0.47],
  kill: [0.31, 300, 48, 0.88, 0.54],
  coreBreak: [0.55, 240, 42, 0.74, 0.6],
  cancel: [0.33, 3100, 670, 0.86, 0.28],
  enemyFire: [0.16, 370, 115, 0.76, 0.27],
  playerHit: [0.34, 540, 75, 0.62, 0.64],
  flakSolid: [0.072, 1180, 290, 0.58, 0.48],
} as const

type Cue = keyof typeof presets
export function cueFor(
  event: SimEvent,
  entities: readonly EntityView[] = [],
  events: readonly SimEvent[] = [],
): Cue | undefined {
  switch (event.t) {
    case 'spawn':
      return event.kind === 'shot' ? 'cannon' : undefined
    case 'damage':
      return event.by === 'shot' && event.hp > 0 ? 'impact' : undefined
    case 'kill':
      return event.kind === 'gunship' && event.by === 'lock' ? undefined : 'kill'
    case 'lockGained': {
      // The snapshot is post-volley. A spent lock may no longer have a live target.
      for (const e of events) {
        if (e.t === 'damage' && e.by === 'lock' && e.tick === event.tick && e.id === event.target)
          return e.hp <= 0 ? 'lockReady' : 'lockGained'
      }
      const target = entities.find((e) => e.id === event.target)
      return target && canDestroy(target) ? 'lockReady' : 'lockGained'
    }
    case 'enemyFire':
    case 'volley':
    case 'coreBreak':
    case 'cancel':
    case 'playerHit':
    case 'flakSolid':
      return event.t
  }
}

export function renderCue(name: Cue, rate: number) {
  const [duration, from, to, hiss, level] = presets[name]
  const samples = new Float32Array(Math.ceil(duration * rate))
  let phase = 0,
    noise = 0
  for (let i = 0; i < samples.length; i++) {
    const u = i / samples.length
    const frequency = from * Math.pow(to / from, Math.sqrt(u))
    phase += (2 * Math.PI * frequency) / rate
    noise += (Math.random() * 2 - 1 - noise) * (0.08 + Math.min(0.63, frequency / 2600))
    const env = Math.min(i / (rate * 0.002), 1) * (1 - u) ** (name === 'launch' ? 1.1 : 2.5)
    if (name === 'latch') {
      // A single mechanical latch: noisy snap plus a short inharmonic body resonance.
      const t = i / rate
      samples[i] =
        level *
        env *
        Math.tanh(
          1.6 * noise +
            0.38 * Math.sin(phase) +
            0.28 * Math.sin(phase * 2.37) +
            0.2 * Math.sin(phase * 3.83) +
            0.43 * Math.exp(-Math.abs(t - 0.049) * 160) * noise,
        )
      continue
    }
    samples[i] = level * env * Math.tanh((1 - hiss) * Math.sin(phase) + hiss * noise * 2.8)
  }
  return samples
}

type AudioStatus = 'off' | 'ready' | 'pending' | 'unavailable'
type SessionNavigator = Navigator & { audioSession?: { type: string } }

// Request the media route only after the player explicitly tests/enables sound.
// Leave other apps' playback alone on a normal launch.
function mediaRoute(active: boolean) {
  try {
    const session = (navigator as SessionNavigator).audioSession
    if (session) session.type = active ? 'playback' : 'auto'
  } catch {
    /* Audio Session is optional. */
  }
}

type Sound = Cue | ExtraCue | 'fracture'
export type WarmCue = { cue: Cue | ExtraCue; samples: Float32Array; rate: number }
export function synthesize(cue: WarmCue['cue'], rate: number, layered = true) {
  const base = cue in presets ? renderCue(cue as Cue, rate) : undefined
  return layered ? layerSound(cue, rate, base) : base!
}
const priority: Sound[] = [
  'cannon',
  'impact',
  'charge',
  'enemyFire',
  'lockGained',
  'kill',
  'cancel',
  'shipBurst',
  'volley',
  'fracture',
  'coreBreak',
  'launch',
  'latch',
  'extend',
  'lockReady',
  'flakSolid',
  'playerHit',
]
export const lockRate = (total: number) => 2 ** ([0, 4, 7, 12][Math.min(4, Math.max(1, total)) - 1] / 12)
export const volleyGain = (locks: number) => Math.min(1.27, 0.67 + 0.15 * locks)
type Voice = { cue: Sound; source: AudioBufferSourceNode; level: GainNode; gain: number }
export class Effects {
  enabled = true
  private ctx?: AudioContext
  private master?: GainNode
  private clips = new Map<Sound, AudioBuffer>()
  private last = new Map<Sound, number>()
  private requestedMedia = false
  private failed = false

  private voices: Voice[] = []
  private duckUntil = 0
  private clearNow = false
  private lastImpact = -3
  private lastSolid = -10
  private tickEvents: readonly SimEvent[] = []
  private wash?: AudioBufferSourceNode
  private level?: LevelId
  private charging?: { id: number; source?: AudioBufferSourceNode }
  stop() {
    this.tickEvents = []
    this.wash?.stop()
    this.wash = undefined
    this.charging = undefined
    for (const voice of this.voices) voice.source.stop()
    this.voices.length = 0
    this.last.clear()
    this.duckUntil = 0
  }
  resetTiming() {
    this.stop()
    this.lastSolid = -10
    this.lastImpact = -3
  }
  beginTick(events: readonly SimEvent[], entities: readonly EntityView[] = [], air = true, clearNow = false, level?: LevelId) {
    this.clearNow = clearNow
    this.tickEvents = events
    // Lock events can precede the warning transition within the same tick.
    for (const e of events) if (e.t === 'flakSolid') this.lastSolid = e.tick
    if (!this.v2 || this.status !== 'ready') return
    const ctx = this.ctx!
    if ((!air || this.level !== level) && this.wash) {
      this.wash.stop()
      this.wash = undefined
    }
    this.level = level
    if (air && !this.wash) {
      const source = ctx.createBufferSource()
      source.loop = true
      source.buffer = this.clip(level === 'ice' ? 'riftAir' : level === 'corona' ? 'mirrorAir' :
        level === 'm1b' || level === 'm1' ? 'dockAir' : 'engine')
      source.connect(this.master!)
      source.start()
      this.wash = source
    }
    // M0 has a single active gunship. Read its countdown even after seeking or resuming.
    const ship = entities.find((e) => e.kind === 'gunship' && chargeLevel(e.fireIn) > 0)
    if (this.charging?.id === ship?.id) return
    this.charging?.source?.stop()
    this.charging = ship
      ? { id: ship.id, source: this.trigger('charge', 1, 1, 0, (CHARGE_TICKS - ship.fireIn) / 60) }
      : undefined
  }
  constructor(
    private readonly changed: () => void = () => {},
    private readonly enhanced = false,
    private readonly v2 = false,
    private readonly prepared?: ReadonlyMap<WarmCue['cue'], WarmCue>,
  ) {}

  get activeContext() {
    return this.status === 'ready' ? this.ctx : undefined
  }

  get status(): AudioStatus {
    if (!this.enabled) return 'off'
    if (this.failed) return 'unavailable'
    return this.ctx?.state === 'running' ? 'ready' : 'pending'
  }

  mute() {
    this.stop()
    this.enabled = false
    if (this.master) this.master.gain.value = 0
    if (this.requestedMedia) mediaRoute(false)
    this.requestedMedia = false
    this.changed()
  }

  unlock(intent: 'resume' | 'preview' | 'launch' = 'resume', trace?: { mark(name: string): void }) {
    if (!this.enabled) return
    this.failed = false
    if (intent === 'preview') this.requestedMedia = true
    if (this.requestedMedia) mediaRoute(true)
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        trace?.mark('contextRequest')
        const ctx = new AudioContext()
        trace?.mark('contextCreated')
        const master = ctx.createGain()
        master.connect(ctx.destination)
        this.master = master
        this.ctx = ctx
        this.stop()
        this.clips.clear()
        trace?.mark('graphConnected')
        if (ctx.decodeAudioData) {
          // One short embedded recording. Keep impact available while the context is starting.
          void fetch(fractureUrl)
            .then((res) => res.arrayBuffer())
            .then((bytes) => ctx.decodeAudioData(bytes))
            .then((clip) => {
              if (this.ctx === ctx) this.clips.set('fracture', clip)
            })
            .catch(() => {})
        }
        if (this.v2 && !this.prepared)
          for (const name of ['engine', 'shipBurst', 'charge', 'cancel', 'coreBreak'] as const)
            this.clip(name)
        ctx.onstatechange = () => this.changed()
        trace?.mark('clipsRequested')
      }
      const ctx = this.ctx
      this.master!.gain.value = 0.83
      trace?.mark('beforeResume')
      if (ctx.state !== 'running') {
        void ctx.resume().then(() => trace?.mark('resumeResolved')).catch(() => this.changed())
      } else trace?.mark('alreadyRunning')
      trace?.mark('resumeReturned')
      // Start inside the same gesture, even when resume() is still pending.
      if (intent !== 'resume') this.trigger(intent === 'preview' ? 'volley' : 'launch')
      trace?.mark('cueScheduled')
    } catch {
      this.failed = true
      if (this.requestedMedia) mediaRoute(false)
    }
    this.changed()
  }

  play(event: SimEvent, entities: readonly EntityView[] = [], cap = 4, playerX?: number, withMusic = false) {
    if (this.status !== 'ready') return
    if (this.v2 && event.t === 'kill' && event.kind === 'gunship') {
      const pitch = this.level === 'ice' ? 1.16 : this.level === 'corona' ? .81 : 1
      this.trigger('shipBurst', pitch, 1, burstDelay(event))
      return
    }
    if (
      event.t === 'damage' &&
      event.by === 'lock' &&
      event.hp > 0 &&
      entities.some((e) => e.id === event.id && e.flagship && e.lockHp > 4)
    ) {
      this.trigger('fracture', 1, 0.9, BEAM_TICKS)
      return
    }
    const cue = cueFor(event, entities, this.tickEvents)
    if (!cue) return
    if (!this.enhanced) return this.trigger(cue)
    if (cue === 'cannon' && playerX !== undefined)
      return this.trigger(cue, event.x < playerX ? 0.97 : 1.03, withMusic ? 0.72 : 1)
    if (event.t === 'flakSolid') this.lastSolid = event.tick
    if (cue === 'impact') {
      const elapsed = event.tick - this.lastImpact
      if (elapsed >= 0 && elapsed < 3) return
      this.lastImpact = event.tick
    }
    if (event.t === 'lockGained') {
      const elapsed = event.tick - this.lastSolid
      // Spent locks have no remaining latch or extension to announce.
      const spent = this.tickEvents.some((e) => e.t === 'volley' && e.tick === event.tick)
      const wait = !spent && cue === 'lockReady' && elapsed >= 0 && elapsed <= 3 ? 2 : 0
      const extend =
        this.v2 &&
        !this.clearNow &&
        cue === 'lockReady' &&
        event.total < cap &&
        !spent &&
        entities.some(isCandidate)
      this.trigger(extend ? 'extend' : cue, lockRate(event.total), 1, wait)
      if (!spent && event.total === cap) this.trigger('latch')
    } else if (event.t === 'volley') this.trigger(cue, 1, volleyGain(event.locks))
    else if (event.t === 'coreBreak') this.trigger(cue, 1, 1, BEAM_TICKS)
    else if (event.t === 'kill')
      this.trigger(
        cue,
        event.kind === 'mine'
          ? 1.55
          : event.kind === 'drone'
            ? 1.22
            : event.kind === 'turret'
              ? 0.72
              : event.kind === 'dart'
                ? 1.38
                : 0.62,
        1,
        event.by === 'lock' ? BEAM_TICKS : 0,
      )
    else this.trigger(cue, this.v2 && cue === 'impact' ? 1.21 : 1)
  }

  private clip(cue: Sound): AudioBuffer {
    const ctx = this.ctx!
    let clip = this.clips.get(cue)
    if (cue === 'fracture') return clip ?? this.clip('impact')
    // A first gesture may beat worker warm-up. Adopt the new layer on the
    // next trigger without interrupting the currently playing fallback.
    const warm = this.prepared?.get(cue)
    if (!clip || (warm && clip.sampleRate !== warm.rate)) {
      const rate = warm?.rate ?? (cue.endsWith('Air') ? 16000 : ctx.sampleRate)
      const samples = warm?.samples ?? synthesize(cue, rate, this.v2)
      clip = ctx.createBuffer(1, samples.length, rate)
      clip.getChannelData(0).set(samples)
      this.clips.set(cue, clip)
    }
    return clip
  }
  private trigger(cue: Sound, rate = 1, gain = 1, delayTicks = 0, offset = 0) {
    const ctx = this.ctx!
    const now = ctx.currentTime
    const perTarget =
      this.enhanced && (cue === 'lockReady' || cue === 'lockGained' || cue === 'extend' || cue === 'kill')
    if (!perTarget && now - (this.last.get(cue) ?? -1) < 0.035) return
    if (this.enhanced && this.voices.length >= 8) {
      let low = 0
      for (let i = 1; i < this.voices.length; i++)
        if (priority.indexOf(this.voices[i].cue) < priority.indexOf(this.voices[low].cue)) low = i
      if (priority.indexOf(this.voices[low].cue) > priority.indexOf(cue)) return
      this.voices.splice(low, 1)[0].source.stop()
    }
    this.last.set(cue, now)
    const clip = this.clip(cue)
    const source = ctx.createBufferSource()
    source.buffer = clip
    if (!this.enhanced) source.connect(this.master!)
    else {
      source.playbackRate.value = rate
      const level = ctx.createGain()
      level.gain.value = gain
      source.connect(level)
      level.connect(this.master!)
      const voice = { cue, source, level, gain }
      this.voices.push(voice)
      source.onended = () => {
        const index = this.voices.indexOf(voice)
        if (index >= 0) this.voices.splice(index, 1)
        level.disconnect()
      }
      if (
        cue === 'coreBreak' ||
        cue === 'playerHit' ||
        cue === 'volley' ||
        cue === 'latch' ||
        (this.v2 && ['lockReady', 'extend', 'flakSolid', 'shipBurst'].includes(cue))
      )
        this.duckUntil = now + 0.3
      if (this.duckUntil > now)
        for (const v of this.voices) {
          if (v.cue !== 'cannon' && v.cue !== 'impact') continue
          v.level.gain.cancelScheduledValues(now)
          v.level.gain.setValueAtTime(v.gain * (this.v2 ? 0.32 : 0.5), now)
          v.level.gain.setValueAtTime(v.gain * (this.v2 ? 0.32 : 0.5), this.duckUntil)
          v.level.gain.linearRampToValueAtTime(v.gain, this.duckUntil + 0.02)
        }
    }
    source.start(delayTicks ? now + delayTicks / 60 : 0, offset)
    return source
  }
}
