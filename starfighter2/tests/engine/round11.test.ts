import { readFileSync } from 'node:fs'
import { reviewLocks } from '../../tools/sim/fourlock'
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

it('isolates the two encounters and skips only one lift in each of the eleven flights', () => {
  const results = Array.from({ length: 11 }, (_, i) => {
    const file = 'tests/fixtures/replays/sf2-m0-3600' + (i ? '-' + (i + 1) : '') + '.json'
    return reviewLocks(JSON.parse(readFileSync(file, 'utf8')))
  })
  for (const { first } of results) expect(first.status).toBe('无机会')
  expect(results.flatMap(({ first }, i) => ('hitDelta' in first && first.hitDelta ? [i + 1] : []))).toEqual([
    4, 5, 10, 11,
  ])
  expect(results[0].second).toMatchObject({
    status: '无机会',
    fourth: null,
    hitDelta: 1,
    scoreDelta: -60,
    nextVolley: { tick: 2647, cause: 'timeout', locks: 3 },
  })
  for (const { second } of results.slice(1)) {
    expect(second).toMatchObject({ status: '有机会', fourth: { sameNext: true }, hitDelta: 0 })
  }
  expect(results.slice(1).map(({ second }) => 'scoreDelta' in second && second.scoreDelta)).toEqual([
    380, 430, 330, 330, 400, 330, 440, 320, 420, 340,
  ])
  expect(results[10].second).toMatchObject({
    actual: { tick: 2233 },
    heldTicks: 26,
    timeoutBudget: 124,
    fourth: { tick: 2280, delay: 47 },
    nextVolley: { tick: 2325, cause: 'lift', locks: 4 },
  })
})
