import { describe, expect, it } from 'vitest'
import { IDLE_INPUT, type Replay, type SimEvent } from '../../src/contract'
import { createSim, jumpTo, runReplay } from '../../src/sim'
import { BOTS, lockerBot, shooterBot } from '../../tools/sim/bots'
import { runBot } from '../../tools/sim/common'
import { ofType } from './helpers'

const base = { seed: 1, levelId: 'gunship-01' } as const

describe('replay and determinism', () => {
  it('two runs with identical inputs produce identical hash streams', () => {
    const a = runBot(lockerBot(), base).replay
    const b = runBot(lockerBot(), base).replay
    expect(a.hashes).toEqual(b.hashes)
    expect(a.final).toEqual(b.final)
  })

  it.each(Object.keys(BOTS))('bot %s: replay survives a JSON round-trip and reproduces', name => {
    const { replay } = runBot(BOTS[name](), base)
    const check = runReplay(JSON.parse(JSON.stringify(replay)) as Replay)
    expect(check.warnings).toEqual([])
    expect(check.mismatches).toEqual([])
    expect(check.ok).toBe(true)
    expect(replay.hashes.length).toBe(Math.floor(replay.final.tick / 60))
  })

  it('detects a tampered input', () => {
    const { replay } = runBot(lockerBot(), base)
    const tampered = { ...replay, inputs: replay.inputs.replace(/,([0-9a-z]+)\.([-0-9a-z]+)\./, (_, c) => `,${c}.zz.`) }
    expect(runReplay(tampered).ok).toBe(false)
  })

  it('jumpTo replays from the seed and continues identically', () => {
    const { replay } = runBot(lockerBot(), base)
    const full = runReplay(replay)
    const { sim, recorder } = jumpTo(replay, 700)
    expect(sim.snapshot.tick).toBe(700)
    for (const input of full.inputs.slice(700)) recorder.step(sim, input)
    const resumed = recorder.finish(sim)
    expect(resumed.final.hash).toBe(replay.final.hash)
    expect(resumed.hashes).toEqual(replay.hashes)
    expect(resumed.inputs).toBe(replay.inputs)
  })
})

describe('gunship-01 encounter (I1)', () => {
  it('pure main shot can clear the level; the gunship dies by shot without cancelling', () => {
    const { replay, events } = runBot(shooterBot(), base)
    expect(replay.final.status).toBe('won')
    expect(ofType(events, 'kill').find(k => k.kind === 'gunship')?.by).toBe('shot')
    expect(replay.final.stats?.cancels).toBe(0)
  })

  it('locking the core breaks the ship and scores more than the pure main-shot run', () => {
    const locker = runBot(lockerBot(true), base)
    const shooter = runBot(shooterBot(), base)
    expect(locker.replay.final.stats?.coresBroken).toBe(1)
    expect(ofType(locker.events, 'coreBreak')).toHaveLength(1)
    expect(locker.replay.final.stats!.score).toBeGreaterThan(shooter.replay.final.stats!.score * 1.3)
  })

  it('shows the lock-core prompt when the tutorial core becomes targetable', () => {
    const sim = createSim(base)
    const events: SimEvent[] = []
    while (sim.snapshot.status === 'playing' && sim.snapshot.tick < 700) { sim.step(IDLE_INPUT); sim.drainEvents(events) }
    const prompts = ofType(events, 'prompt').map(e => e.id)
    expect(prompts).toContain('lift-to-fire')
    expect(prompts).toContain('lock-core')
  })
})

describe('stub-gunship-01', () => {
  it('scripts a full lock → volley → core break → cancel sequence on the public interface', () => {
    const sim = createSim({ seed: 1, levelId: 'stub-gunship-01' })
    const events: SimEvent[] = []
    while (sim.snapshot.status === 'playing') { sim.step(IDLE_INPUT); sim.drainEvents(events) }
    expect(sim.snapshot.status).toBe('won')
    expect(ofType(events, 'lockGained')).toHaveLength(4)
    expect(ofType(events, 'volley')[0]).toMatchObject({ cause: 'lift', locks: 4 })
    expect(ofType(events, 'coreBreak')).toHaveLength(1)
    expect(ofType(events, 'cancel')[0].shards).toBeGreaterThan(0)
    expect(sim.snapshot.player.hull).toBe(3)
  })
})
