import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import type { Replay, SimEvent } from '../../src/contract'
import { previewSettings } from '../../src/engine/vfx'
import { lockHints } from '../../src/render/lockHints'
import { createSim, runReplay } from '../../src/sim'

const replay: Replay = JSON.parse(readFileSync('tests/fixtures/replays/sf2-m0-3600-11.json', 'utf8'))

// Keep every drag delta. Join the two gestures by skipping only the release at t2233.
function play(hold: boolean) {
  const { ok, inputs } = runReplay(replay)
  expect(ok).toBe(true)
  const sim = createSim(replay.init)
  const hints = lockHints(previewSettings(''))
  const guide: number[] = []
  const teaching: number[] = []
  const events: SimEvent[] = []
  const encounter: SimEvent[] = []
  for (const [index, input] of inputs.entries()) {
    const tick = index + 1
    if (tick === 2233) expect(input.fire).toBe('lift')
    if (hold && tick > 2233 && tick < 2325 && input.fire) throw Error('Unexpected release')
    sim.step(hold && tick >= 2233 && tick < 2325 ? { ...input, pointerDown: true, fire: null } : input)
    events.length = 0
    sim.drainEvents(events)
    hints.advance(sim.snapshot)
    if (hints.guide >= 0) guide.push(tick)
    if (hints.teaching) teaching.push(tick)
    if (tick >= 2100 && tick <= 2325) encounter.push(...events)
  }
  return { guide, teaching, encounter, result: sim.snapshot.result }
}

it('round 11 distinguishes the short directional cue from the longer teaching text', () => {
  const { guide, teaching, encounter, result } = play(false)
  expect([guide[0], guide.at(-1), guide.length]).toEqual([2207, 2232, 26])
  expect([teaching[0], teaching.at(-1)]).toEqual([2207, 2314])
  expect(encounter.filter((e) => e.t === 'volley')).toMatchObject([
    { tick: 2233, locks: 3 },
    { tick: 2325, locks: 2 },
  ])
  expect(result).toMatchObject({ score: 8040, hitsTaken: 0, cancels: 9 })
})

it('round 11 can reach four locks on the same path with one fewer lift', () => {
  const { encounter, result } = play(true)
  expect(encounter).toContainEqual(expect.objectContaining({ t: 'lockGained', tick: 2280, total: 4 }))
  expect(encounter.filter((e) => e.t === 'volley')).toMatchObject([{ tick: 2325, locks: 4, cause: 'lift' }])
  expect(result).toMatchObject({ score: 8380, hitsTaken: 0, cancels: 8, kills: 35 })
})
