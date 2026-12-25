import { expect, it } from 'vitest'
import { Quality } from '../../src/engine/quality'
import { FrameMeter } from '../../src/engine/frames'

function feed(q: Quality, n: number, ms = 1000 / 30, cpu = 3, first = 60) {
  for (let i = 0; i < n; i++) q.sample(ms, first + i * 2, cpu)
}

it('keeps medium for sustained rounded 30 Hz with spare submission time and rare compensated delays', () => {
  const q = new Quality()
  for (let i = 0; i < 5400; i++) {
    const phase = i % 150
    const dt = phase === 80 ? 49 : phase === 81 ? 17 : [33, 33, 34][i % 3]
    q.sample(dt, i * 2, i === 100 ? 15 : 3)
  }
  expect(q.tier).toBe(1)
  expect(q.pacing).toEqual({ detectedAt: 298 })
  expect(q.changes).toEqual([])
  q.reset()
  expect(q.pacing.detectedAt).toBeUndefined()
  feed(q, 120, 33, 18)
  expect(q.tier).toBe(0)
})

it('rejects slow, CPU-heavy and uneven openings even when average fps is 30', () => {
  for (const [ms, work] of [[35, 2], [40, 2], [33, 14], [33, NaN]]) {
    const q = new Quality()
    feed(q, 120, ms, work)
    expect(q.tier).toBe(0)
    expect(q.pacing.detectedAt).toBeUndefined()
  }
  const q = new Quality()
  for (let i = 0; i < 120; i++) q.sample(i % 2 ? 25 : 41, 60 + i, 2)
  expect(q.tier).toBe(0)
})

it('still reacts to real stalls, extra CPU load and gradual drift during 30 Hz play', () => {
  for (const [ms, work] of [[46, 3], [33, 17]]) {
    const q = new Quality()
    feed(q, 120)
    feed(q, 6, ms, work, 300)
    expect(q.tier).toBe(1)
    q.sample(ms, 312, work)
    expect(q.tier).toBe(0)
    expect(q.pacing.endedAt).toBe(312)
  }
  const q = new Quality()
  feed(q, 120)
  feed(q, 120, 36, 3, 300)
  expect(q.tier).toBe(0)
})

it('clears the 30 Hz history when 60 Hz resumes and rejects a later 60 to 30 slowdown', () => {
  const q = new Quality()
  feed(q, 120)
  feed(q, 180, 17, 3, 300)
  expect(q.tier).toBe(1)
  expect(q.pacing.endedAt).toBe(312)
  feed(q, 7, 33, 3, 660)
  expect(q.tier).toBe(0)
  q.reset()
  feed(q, 120, 17)
  feed(q, 7, 33, 3, 300)
  expect(q.tier).toBe(0)
  expect(q.pacing.detectedAt).toBeUndefined()
})

it('leaves manual tiers alone and logs the real DPR of the first displayed quality frame', () => {
  for (const tier of [0, 1, 2] as const) {
    const q = new Quality(tier)
    feed(q, 180)
    expect(q.tier).toBe(tier)
    expect(q.pacing.detectedAt).toBeUndefined()
  }
  const meter = new FrameMeter()
  expect([7194, 7195, 7200, 7230, 7231].filter(t => meter.traceFrame(t))).toEqual([7195, 7200, 7230])
  meter.record(100, 299)
  meter.transition('quality', 301, 1.5)
  meter.record(134, 301)
  expect(meter.report().transitions).toEqual([{ kind: 'quality', tick: 301, intervalMs: 34, worldDpr: 1.5 }])
})
