import { readFileSync } from 'node:fs'
import type { Replay, SimEvent } from '../../src/contract'
import { createSim, decodeInputs } from '../../src/sim'
import { afterEach, expect, it, vi } from 'vitest'
import { cueFor, Effects, renderCue } from '../../src/audio/effects'

afterEach(() => vi.unstubAllGlobals())

it('plays the main cannon and nonlethal hits without doubling a core explosion', () => {
  const at = { tick: 1, x: 10, y: 12, id: 2 }
  expect(cueFor({ ...at, t: 'spawn', kind: 'shot' })).toBe('cannon')
  expect(cueFor({ ...at, t: 'spawn', kind: 'bullet' })).toBeUndefined()
  expect(cueFor({ ...at, t: 'damage', by: 'shot', amount: 1, hp: 2 })).toBe('impact')
  expect(cueFor({ ...at, t: 'kill', kind: 'gunship', by: 'lock', mult: 3, score: 900 })).toBeUndefined()
})

it.each(['launch', 'cannon', 'impact', 'volley', 'coreBreak', 'flakSolid'] as const)(
  'renders a finite, audible %s transient with smooth edges',
  (name) => {
    const samples = renderCue(name, 48000)
    const peak = samples.reduce((p, v) => Math.max(p, Math.abs(v)), 0)
    expect(peak).toBeGreaterThan(0.04)
    expect(peak).toBeLessThan(1)
    expect(Math.abs(samples[0])).toBe(0)
    expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.001)
  },
)

it('recovers from a failed gesture and interruption, and does not unmute on restart', () => {
  const start = vi.fn()
  const resume = vi.fn(async () => {
    ctx.state = 'running'
  })
  const gain = { value: 0 }
  const session = { type: 'auto' }
  const ctx = {
    state: 'suspended',
    currentTime: 0,
    sampleRate: 44100,
    resume,
    createGain: () => ({ connect: vi.fn(), gain }),
    createBuffer: (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
    createBufferSource: () => ({ connect: vi.fn(), start }),
  }
  vi.stubGlobal('navigator', { audioSession: session })
  vi.stubGlobal('AudioContext', undefined)
  const effects = new Effects()
  effects.unlock()
  expect(effects.status).toBe('unavailable')
  vi.stubGlobal(
    'AudioContext',
    class {
      constructor() {
        return ctx
      }
    },
  )
  effects.unlock('preview')
  expect(session.type).toBe('playback')
  expect(effects.status).toBe('ready')
  ctx.state = 'interrupted'
  expect(effects.status).toBe('pending')
  effects.unlock()
  expect(resume).toHaveBeenCalledTimes(2)
  expect(start).toHaveBeenCalledOnce()
  effects.unlock('launch')
  expect(start).toHaveBeenCalledTimes(2)
  effects.mute()
  expect(session.type).toBe('auto')
  effects.unlock()
  expect(start).toHaveBeenCalledTimes(2)
  expect(gain.value).toBe(0)
  expect(effects.status).toBe('off')
})

it('only attributes lethal lock damage to the matching target and tick', () => {
  const gain = { t: 'lockGained', target: 7, total: 1, targetLocks: 1, x: 80, y: 80, tick: 2 } as const
  const damage = { t: 'damage', by: 'lock', id: 7, amount: 1, hp: 0, x: 80, y: 80, tick: 2 } as const
  expect(cueFor(gain, [], [damage])).toBe('lockReady')
  expect(
    cueFor(
      gain,
      [],
      [
        { ...damage, id: 9 },
        { ...damage, tick: 1 },
        { ...damage, by: 'shot' },
      ],
    ),
  ).toBe('lockGained')
  expect(cueFor(gain, [], [{ ...damage, hp: 1 }])).toBe('lockGained')
})

it.each([
  [1, 735, true, 'lockGained', 0, false], // A: intact core
  [9, 3521, true, 'lockGained', 0, false], // B: another target dies
  [1, 753, true, 'lockReady', 0, false], // C: kill.id belongs to the parent
  [1, 1631, true, 'lockReady', 0, false], // D: simultaneous flakSolid
  [11, 2280, true, 'lockReady', 0, false], // E: fourth lock spent immediately
  [11, 2280, false, 'lockReady', 0, true], // held fourth lock
  [7, 2844, false, 'lockReady', 2, false], // still held one tick after flakSolid
] as const)('schedules the lock in r%i t%i (inject lift %s)', (round, tick, lift, cue, delay, latch) => {
  const path = 'tests/fixtures/replays/sf2-m0-3600' + (round === 1 ? '' : '-' + round) + '.json'
  const replay: Replay = JSON.parse(readFileSync(path, 'utf8'))
  const sim = createSim(replay.init)
  const effects = new Effects(undefined, true, true)
  const events: SimEvent[] = []
  const inputs = decodeInputs(replay.inputs)
  for (let t = 1; t <= tick; t++) {
    const input = inputs[t - 1]
    sim.step(
      round === 11 && t === 2233
        ? { ...input, fire: null }
        : lift && t === tick
          ? { ...input, fire: 'lift' }
          : input,
    )
    events.length = 0
    sim.drainEvents(events)
    effects.beginTick(events, sim.snapshot.entities, false)
  }
  expect(events.some((e) => e.t === 'volley')).toBe(lift)
  const lock = events.find((e) => e.t === 'lockGained')!
  expect(lock).toBeDefined()
  // Capture scheduling before Web Audio voices and rate limits.
  vi.spyOn(effects, 'status', 'get').mockReturnValue('ready')
  const trigger = vi.fn()
  Object.assign(effects, { trigger })
  effects.play(lock, sim.snapshot.entities, sim.snapshot.player.lockCap)
  expect(trigger.mock.calls.map(([name]) => name)).toEqual(latch ? [cue, 'latch'] : [cue])
  expect(trigger.mock.calls[0][3]).toBe(delay)
})
