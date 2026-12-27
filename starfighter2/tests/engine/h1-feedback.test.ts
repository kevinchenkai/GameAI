import { describe, expect, it } from 'vitest'
import { H1, runReplay } from '../../src/sim'
import { type H1Id, type SimEvent, type SimSnapshot } from '../../src/contract'
import { sampleH1 } from '../../src/h1/sample'
import { notices, echoMarks } from '../../src/h1/feedback'

type Loss = Extract<SimEvent, { t: 'coreBreak' }>
function frames(
  id: H1Id,
  through: number,
  observe: (s: SimSnapshot, tick: number, losses: Map<number, Loss>) => void,
) {
  const sample = sampleH1(id).replay
  const losses = new Map<number, Loss>()
  const events: SimEvent[] = []
  const offset = H1[id].offset
  const result = runReplay(sample, {
    untilTick: through - offset,
    onStep(sim) {
      events.length = 0
      sim.drainEvents(events)
      for (const e of events) if (e.t === 'coreBreak') losses.set(e.x, e)
      observe(sim.snapshot, sim.snapshot.tick + offset, losses)
    },
  })
  expect(result.sim.snapshot.tick + offset).toBe(through)
}

describe('H1 feedback at the review frames', () => {
  it('counts only the front of the linked volleys, keeping all rounds eligible for scoring', () => {
    frames('h1-anchors', 2958, (s, t, losses) => {
      if (t < 2829) return
      const tags = notices(s, losses, false)
      if (t === 2835) expect(tags.map((n) => n.text)).toEqual(['前方 9 发'])
      if (t === 2912) {
        expect(tags.map((n) => n.text)).toEqual(['前方 6 发', '前方 6 发'])
        expect(s.entities.filter((e) => e.gateGroup)).toHaveLength(21)
      }
      if (t === 2958) expect(s.cancels).toBe(12)
      for (const n of tags) {
        const covered = (x: number, y: number, r: number) =>
          Math.abs(x - n.x) < n.width / 2 + r && Math.abs(y - n.y) < 13 + r
        expect(covered(s.player.x, s.player.y, 40)).toBe(false)
        expect(covered(s.player.reticle.x, s.player.reticle.y, 42)).toBe(false)
        for (const e of s.entities) if (e.kind === 'bullet') expect(covered(e.x, e.y, 12)).toBe(false)
      }
    })
  })
  it('keeps the score on the side that was disabled for 54 ticks', () => {
    frames('h1-eclipse', 9450, (s, t, losses) => {
      if (t < 9396) return
      const label = notices(s, losses, false).find((n) => n.text === '左炮停火 +200')
      if (t === 9450) expect(label).toBeUndefined()
      else {
        expect(label!.x + label!.width / 2).toBeLessThan(240)
        expect(label!.y).toBeLessThan(100)
      }
    })
  })
  it('shows a shrinking timer above the sealed gun until the opening tick', () => {
    frames('h1-sealed', 9558, (s, t, losses) => {
      if (t < 9396) return
      const right = notices(s, losses, true).find((n) => n.x > 240)
      if (t === 9558) expect(right?.text).toBe('OPEN')
      else {
        expect(right?.remaining).toBeCloseTo((9558 - t) / 162)
        if (t === 9428) expect(right?.text).toBe('SEALED 2.2s')
      }
    })
  })
  it('keeps the original aim point until the last projectile has passed it', () => {
    frames('h1-echo', 600, (s, t) => {
      if (t < 390) return
      const marks = [...echoMarks(s, t)]
      if (t <= 573) expect(marks).toEqual([{ x: 240, y: 600, count: 2 }])
      if (t === 580) expect(marks).toEqual([{ x: 240, y: 600, count: 1 }])
      if (t === 600) expect(marks).toEqual([])
    })
  })
})
