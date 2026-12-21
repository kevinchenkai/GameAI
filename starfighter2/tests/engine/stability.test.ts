import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import type { Replay, SimEvent } from '../../src/contract'
import { cueFor } from '../../src/audio/effects'
import { StepClock } from '../../src/engine/clock'
import { previewSettings } from '../../src/engine/vfx'
import { CameraPan } from '../../src/render/projection'
import { lockHints } from '../../src/render/lockHints'
import { timerFraction } from '../../src/render/overlay'
import { CATALOG, createSim, decodeInputs, DEFAULT_TUNING, runReplay } from '../../src/sim'

it('preserves all hint durations, avoids the hull and reads spent locks in eleven flights', () => {
  const displayed: number[] = []
  const spent: number[][] = []
  let gains = 0,
    jumps = 0,
    lethal = 0
  for (let round = 1; round <= 11; round++) {
    const name = 'sf2-m0-3600' + (round === 1 ? '' : '-' + round)
    const replay: Replay = JSON.parse(readFileSync('tests/fixtures/replays/' + name + '.json', 'utf8'))
    const hints = lockHints(previewSettings('?guide=0&perf=1'))
    const events: SimEvent[] = []
    let ticks = 0
    let last: { right: boolean; dy: number } | undefined
    const check = runReplay(replay, {
      onStep(sim) {
        const s = sim.snapshot
        events.length = 0
        sim.drainEvents(events)
        for (const event of events) {
          if (event.t !== 'lockGained') continue
          gains++
          const damage = events.find((e) => e.t === 'damage' && e.by === 'lock' && e.id === event.target)
          const hp = damage?.t === 'damage' ? damage.hp : s.entities.find((e) => e.id === event.target)?.hp
          const ready = damage ? hp === 0 : hp !== undefined && hp <= event.targetLocks
          expect(cueFor(event, s.entities, events)).toBe(ready ? 'lockReady' : 'lockGained')
          if (ready) lethal++
          if (damage && ready) spent.push([round, s.tick, event.target])
        }
        hints.advance(s)
        const box = hints.box
        if (!box) {
          last = undefined
          return
        }
        ticks++
        const reticle = s.player.reticle
        const next = { right: box.x > reticle.x, dy: box.y - Math.round(reticle.y) }
        if (last && (last.right !== next.right || Math.abs(last.dy - next.dy) > 6)) jumps++
        last = next
        for (const e of s.entities) {
          if (!e.harmful || (e.kind !== 'drone' && e.kind !== 'dart')) continue
          const gap = Math.hypot(
            Math.max(0, box.x - e.x, e.x - box.x - box.width),
            Math.max(0, box.y - e.y, e.y - box.y - box.height),
          )
          expect(gap, name + ' t' + s.tick).toBeGreaterThanOrEqual(CATALOG.kinds[e.kind].visualSize / 2)
        }
        const ship = s.entities.find((e) => e.kind === 'gunship')
        if (ship) {
          const dx = Math.abs(ship.x - box.x - box.width / 2) - box.width / 2
          const dy = Math.abs(ship.y - box.y - box.height / 2) - box.height / 2
          expect(dx >= 74 || dy >= 55, name + ' at ' + s.tick).toBe(true)
        }
      },
    })
    expect(check.ok).toBe(true)
    displayed.push(ticks)
  }
  expect(gains).toBe(284)
  expect(lethal).toBe(163)
  expect(jumps).toBeLessThanOrEqual(4)
  expect(spent).toEqual([
    [4, 2609, 552],
    [9, 398, 33],
  ])
  expect(displayed).toEqual([342, 141, 291, 172, 127, 114, 244, 86, 242, 218, 173])
})

it('samples the same camera trajectory at 30, 60 and 120 Hz', () => {
  const render = (hz: number) => {
    const camera = new CameraPan()
    const clock = new StepClock()
    const common: number[] = []
    let tick = 0
    for (let frame = 0; frame <= hz; frame++) {
      const alpha = clock.advance((frame * 1000) / hz, () => {
        camera.advance(++tick < 20 ? 70 : 310)
      })
      const pan = camera.sample(alpha)
      if (frame % (hz / 30) === 0) common.push(pan)
      if (frame === 3 && hz === 120) expect(pan).toBeCloseTo((170 * 0.32 * 0.093) / 2, 4)
    }
    camera.reset()
    expect(camera.sample(1)).toBe(0)
    expect(tick).toBe(60)
    return common
  }
  expect(render(30)).toEqual(render(60))
  expect(render(120)).toEqual(render(60))
})

it('keeps the last 20 ticks for K3 and uses the active timer in legacy auto replays', () => {
  const t = DEFAULT_TUNING
  expect(timerFraction(18, t, false, true, false)).toBe(0.5)
  expect(timerFraction(12, t, false, true, false, 24)).toBe(0.5)
  expect(timerFraction(12, t, false, true, true, 24)).toBe(0.6)
  expect(timerFraction(18, t, true, true, false)).toBe(0.5)
  expect(timerFraction(24, t, true, false, false)).toBe(0.5)
  expect(timerFraction(75, t, false, false, false)).toBe(0.5)
  expect(timerFraction(48, t, true, false, true)).toBe(1)
  expect(timerFraction(10, t, false, true, true)).toBe(0.5)
})

it('keeps shadows on unless a performance run explicitly disables them', () => {
  for (const query of ['', '?quality=low', '?shadows=0', '?perf=1'])
    expect(previewSettings(query).shadows).toBe(true)
  expect(previewSettings('?perf=1&shadows=0').shadows).toBe(false)
})

it.each([
  [8, 2218, 2234, 2293, 2326],
  [11, 2207, 2233, 2280, 2325],
])(
  'keeps the hint stable relative to the sight through the r%i hold variant',
  (round, first, skip, full, end) => {
    const replay: Replay = JSON.parse(
      readFileSync('tests/fixtures/replays/sf2-m0-3600-' + round + '.json', 'utf8'),
    )
    const sim = createSim(replay.init)
    const hints = lockHints(previewSettings('?guide=0'))
    const inputs = decodeInputs(replay.inputs)
    let previous: number | undefined
    for (let tick = 1; tick <= end; tick++) {
      const raw = inputs[tick - 1]
      sim.step(tick === skip ? { ...raw, fire: null } : raw)
      sim.drainEvents([])
      const s = sim.snapshot
      hints.advance(s)
      if (tick < first) continue
      const box = hints.box
      if (tick === end) {
        expect(box).toBeUndefined()
        break
      }
      expect(box?.height).toBe(40)
      expect(box!.full).toBe(tick >= full)
      expect(box!.x).toBeGreaterThan(s.player.reticle.x)
      const offset = box!.y - Math.round(s.player.reticle.y)
      if (previous !== undefined) expect(Math.abs(offset - previous), 't' + tick).toBeLessThanOrEqual(6)
      previous = offset
    }
  },
)
