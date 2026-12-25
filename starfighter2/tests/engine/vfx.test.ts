import { layerSound } from '../../src/audio/layers'
import type { EntityView } from '../../src/contract'
import { afterEach, expect, it, vi } from 'vitest'
import { Effects, lockRate, volleyGain } from '../../src/audio/effects'
import { burstDelay, killLife, previewSettings, Quality, type Kill } from '../../src/engine/vfx'

const at = { tick: 1, x: 120, y: 300, id: 5 }
const gunship: Kill = { ...at, t: 'kill', kind: 'gunship', by: 'lock', mult: 4, score: 1200 }
afterEach(() => vi.unstubAllGlobals())
it('defaults to V2 and keeps the round-six and bare modes available', () => {
  expect(previewSettings('')).toMatchObject({ enabled: true, bare: false })
  expect(previewSettings('?perf=1')).toMatchObject({ enabled: true, bare: false })
  expect(previewSettings('?vfx=0')).toMatchObject({ enabled: false, bare: false })
  expect(previewSettings('?vfx=off')).toMatchObject({ enabled: false, bare: true })
  expect(previewSettings('?vfx=1&quality=low')).toMatchObject({
    enabled: true,
    bare: false,
    quality: { tier: 0 },
  })
})
it('synchronizes hull, beam, and direct hits with the kill event', () => {
  expect(burstDelay(gunship)).toBe(8)
  expect(killLife(gunship)).toBe(100)
  expect(burstDelay({ ...gunship, by: 'shot' })).toBe(0)
  expect(killLife({ ...gunship, by: 'shot' })).toBe(100)
  expect(burstDelay({ ...gunship, kind: 'turret' })).toBe(2)
  expect(killLife({ ...gunship, kind: 'turret' })).toBe(26)
  expect(killLife({ ...gunship, kind: 'dart', by: 'shot' })).toBe(16)
})
it('excludes startup, recovers on a 60 Hz panel and backs off if medium stalls again', () => {
  const q = new Quality()
  let tick = 0
  const sample = (n: number, ms: number) => {
    for (let i = 0; i < n; i++) q.sample(ms, tick++)
  }
  sample(60, 80)
  sample(114, 20)
  sample(6, 21)
  expect(q.tier).toBe(1)
  sample(1, 21)
  expect(q.changes).toEqual([{ tick: 180, from: 1, to: 0, slowFrames: 7 }])
  sample(900, 19)
  sample(700, 1000 / 60)
  expect(q.tier).toBe(0)
  sample(20, 1000 / 60)
  expect(q.tier).toBe(1)
  sample(1200, 17)
  expect(q.tier).toBe(1)
  sample(7, 33)
  sample(1200, 17)
  expect(q.tier).toBe(0)
  sample(700, 17)
  expect(q.tier).toBe(1)
  q.reset()
  expect(q.changes).toHaveLength(0)
  sample(120, 33)
  expect(q.tier).toBe(0)
  q.reset()
  expect(q.tier).toBe(1)
})

it('requires sustained fast frames for high and respects all manual tiers', () => {
  const q = new Quality()
  for (let i = 0; i < 1200; i++) q.sample(14, i)
  expect(q.tier).toBe(1)
  for (let i = 0; i < 1300; i++) q.sample(10, 1200 + i)
  expect(q.tier).toBe(2)
  for (const tier of [0, 1, 2] as const) {
    const fixed = new Quality(tier)
    for (let i = 0; i < 2400; i++) fixed.sample(i < 500 ? 32 : 10, i)
    expect(fixed.tier).toBe(tier)
    expect(fixed.changes).toHaveLength(0)
  }
})

function mixer(v2 = false) {
  const voices: {
    when: number
    offset: number
    loop?: boolean
    buffer?: { length: number }
    playbackRate: { value: number }
    stop: ReturnType<typeof vi.fn>
    gain: ReturnType<typeof channel>
  }[] = []
  function channel() {
    return {
      value: 1,
      cancelScheduledValues: vi.fn(),
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
    }
  }
  vi.stubGlobal(
    'AudioContext',
    class {
      state = 'running'
      currentTime = 1
      sampleRate = 24000
      createGain() {
        return { gain: channel(), connect: vi.fn(), disconnect: vi.fn() }
      }
      createBuffer(_: number, n: number) {
        return { length: n, getChannelData: () => new Float32Array(n) }
      }
      createBufferSource() {
        const source = {
          when: 0,
          offset: 0,
          playbackRate: { value: 1 },
          stop: vi.fn(),
          gain: channel(),
          connect(node: { gain: ReturnType<typeof channel> }) {
            this.gain = node.gain
          },
          start(when = 0, offset = 0) {
            this.offset = offset
            this.when = when
            voices.push(this)
          },
        }
        return source
      }
    },
  )
  const audio = new Effects(() => {}, true, v2)
  audio.unlock('launch')
  return { audio, voices }
}
it('raises the pitch of successive lock transients and adds the latch only at the configured cap', () => {
  const { audio, voices } = mixer()
  for (let total = 1; total <= 4; total++) {
    audio.play({ ...at, t: 'lockGained', target: 1, total, targetLocks: total }, [], 4)
    expect(voices.length).toBe(1 + total + Number(total === 4))
    expect(voices[total].playbackRate.value).toBe(lockRate(total))
    if (total > 1) {
      expect(lockRate(total)).toBeGreaterThan(lockRate(total - 1))
      expect(volleyGain(total)).toBeGreaterThan(volleyGain(total - 1))
    }
  }
  expect(lockRate(4)).toBe(2)
  const custom = mixer()
  custom.audio.play({ ...at, t: 'lockGained', target: 1, total: 2, targetLocks: 2 }, [], 2)
  expect(custom.voices).toHaveLength(3)
})
it('keeps danger audible, attenuates the cannon for 300 ms and caps the mix at eight sources', () => {
  const { audio, voices } = mixer()
  audio.play({ ...at, t: 'spawn', kind: 'shot' })
  audio.play({ ...at, t: 'flakSolid' })
  audio.play({ ...at, t: 'volley', cause: 'lift', hits: [], locks: 4 })
  expect(voices[1].gain.setValueAtTime.mock.calls).toEqual([
    [0.5, 1],
    [0.5, 1.3],
  ])
  expect(voices[2].gain.setValueAtTime).not.toHaveBeenCalled()
  expect(voices[3].gain.value).toBe(volleyGain(4))
  for (let i = 0; i < 12; i++) audio.play({ ...gunship, kind: 'mine' })
  audio.play({ ...at, t: 'playerHit', by: 3, hull: 1, ticksSinceRelease: 5 })
  const live = voices.filter((v) => !v.stop.mock.calls.length)
  expect(live).toHaveLength(8)
  expect(live).toContain(voices[2])
  expect(live).toContain(voices.at(-1))
  expect(live).not.toContain(voices[1])
})

it('varies the two barrel transients based on the shot position and keeps the cue quiet on rapid hits', () => {
  const left = mixer(),
    right = mixer()
  left.audio.play({ ...at, t: 'spawn', kind: 'shot' }, [], 4, at.x + 7)
  right.audio.play({ ...at, t: 'spawn', kind: 'shot' }, [], 4, at.x - 7)
  expect(left.voices[1].playbackRate.value).toBe(0.97)
  expect(right.voices[1].playbackRate.value).toBe(1.03)
  for (const tick of [1, 2, 3]) left.audio.play({ ...at, tick, t: 'damage', amount: 1, by: 'shot', hp: 8 })
  expect(left.voices.length).toBe(3)
})

it('schedules only the lethal lock cue two ticks later around a flak transition', () => {
  const { audio, voices } = mixer()
  const target = { id: 1, targetable: true, hp: 2, locks: 2 } as import('../../src/contract').EntityView
  const solid = { ...at, t: 'flakSolid' as const, tick: 2843 }
  const ready = { ...at, t: 'lockGained' as const, target: 1, total: 2, targetLocks: 2 }
  audio.beginTick([ready, solid])
  audio.play({ ...ready, tick: 2843 }, [target])
  audio.play(solid)
  for (const tick of [2844, 2846, 2847]) audio.play({ ...ready, tick }, [target])
  audio.play({ ...ready, tick: 2844 }, [])
  audio.resetTiming()
  audio.play({ ...ready, tick: 2844 }, [target])
  const later = 1 + 2 / 60
  expect(voices.slice(1).map((v) => v.when)).toEqual([later, 0, later, later, 0, 0, 0])
})

it('schedules a socket crack then a single staggered hull burst, or an immediate direct kill', () => {
  const { audio, voices } = mixer(true)
  audio.play({ ...at, t: 'coreBreak', core: 6, ship: 5, bonus: 0 })
  audio.play(gunship)
  expect(voices.map((v) => v.when)).toEqual([0, 1 + 2 / 60, 1 + 8 / 60])
  audio.stop()
  expect(voices.every((v) => v.stop.mock.calls.length === 1)).toBe(true)
  audio.play({ ...gunship, by: 'shot' })
  expect(voices.at(-1)?.when).toBe(0)
})
it('seeks charge from fireIn, cuts on removal, keeps only one air loop and silences it on low tier or mute', () => {
  const { audio, voices } = mixer(true)
  const ship = { kind: 'gunship', id: 12, fireIn: 16 } as EntityView
  audio.beginTick([], [ship])
  audio.beginTick([], [{ ...ship, fireIn: 15 }])
  expect(voices).toHaveLength(3)
  expect(voices[1].loop).toBe(true)
  expect(voices[2].offset).toBeCloseTo(14 / 60)
  audio.beginTick([], [])
  expect(voices[2].stop).toHaveBeenCalled()
  audio.beginTick([], [{ ...ship, fireIn: -1 }], false)
  expect(voices[1].stop).toHaveBeenCalled()
  expect(voices).toHaveLength(3)
  audio.beginTick([], [])
  audio.mute()
  expect(voices[3].stop).toHaveBeenCalled()
  audio.beginTick([], [ship])
  expect(voices).toHaveLength(4)
})
it('keeps the extendable lethal cue behind flak and reserves the latch for a full salvo', () => {
  const { audio, voices } = mixer(true)
  const core = { id: 6, x: 220, y: 125, locks: 3, hp: 3, targetable: true } as EntityView
  const mine = { ...core, id: 7, locks: 0, hp: 1 }
  const lock = { ...at, t: 'lockGained' as const, target: 6, targetLocks: 3, total: 3 }
  audio.beginTick([{ ...at, t: 'flakSolid' }], [core, mine], false)
  audio.play(lock, [core, mine])
  expect(voices).toHaveLength(2)
  expect(voices[1].when).toBeCloseTo(1 + 2 / 60)
  audio.play({ ...lock, target: 7, total: 4, targetLocks: 1 }, [core, { ...mine, locks: 1 }])
  expect(voices).toHaveLength(4)
})
it('keeps the extra noise buffers bounded at phone sample rates', () => {
  for (const rate of [44100, 48000])
    for (const name of ['engine', 'shipBurst', 'charge', 'extend']) {
      const samples = layerSound(name, rate)
      expect(samples.every((x) => Number.isFinite(x) && Math.abs(x) <= 1)).toBe(true)
      expect(samples.some((x) => Math.abs(x) > 0.01)).toBe(true)
      if (name === 'shipBurst') expect(samples.length).toBeCloseTo(1.15 * rate)
    }
})

it('immediately uses the ready tone for a consumed lock even when another candidate is nearby', () => {
  const { audio, voices } = mixer(true)
  const gain = { ...at, t: 'lockGained' as const, target: 5, targetLocks: 1, total: 1 }
  const another = { id: 6, x: 2, y: 23, targetable: true, hp: 1, locks: 0 } as EntityView
  audio.beginTick(
    [
      gain,
      { ...at, t: 'volley', locks: 1, cause: 'lift', hits: [] },
      { ...at, t: 'damage', by: 'lock', amount: 1, hp: 0 },
      { ...at, t: 'flakSolid' },
    ],
    [another],
    false,
  )
  audio.play(gain, [another])
  expect(voices[1].when).toBe(0) // Web Audio start(0) plays immediately.
  expect(voices[1].buffer?.length).toBe(3000)
})
