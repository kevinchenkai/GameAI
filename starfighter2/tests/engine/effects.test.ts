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
  effects.unlock(true)
  expect(session.type).toBe('playback')
  expect(effects.status).toBe('ready')
  ctx.state = 'interrupted'
  expect(effects.status).toBe('pending')
  effects.unlock()
  expect(resume).toHaveBeenCalledTimes(2)
  effects.mute()
  expect(session.type).toBe('auto')
  effects.unlock()
  expect(start).toHaveBeenCalledTimes(2)
  expect(gain.value).toBe(0)
  expect(effects.status).toBe('off')
})
