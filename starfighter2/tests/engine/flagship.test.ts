import { expect, it, vi } from 'vitest'
import { Effects } from '../../src/audio/effects'
import { BEAM_TICKS, previewSettings } from '../../src/engine/vfx'
import { lockHints } from '../../src/render/lockHints'
import { createSim, jumpTo, runReplay } from '../../src/sim'
import { LEVEL_M1, LEVEL_M1B } from '../../src/sim/data/levels'
import { Entity } from '../../src/sim/world'
import { flagshipPrompt } from '../../src/ui/flagship'
import { lockerBot } from '../../tools/sim/bots'
import { runBot } from '../../tools/sim/common'

const init = { levelId: 'm1b', seed: 1 } as const

it('isolates the B variant and restores partial damage, audio timing and the second salvo', () => {
  const a = runBot(lockerBot(true), { ...init, levelId: 'm1' }).replay
  const { replay, events } = runBot(lockerBot(true), init)
  expect(LEVEL_M1B.spawns.find((r) => r.tick === 9540)?.spec).toMatchObject({
    name: 'flagship',
    core: { hp: 8 },
  })
  expect(LEVEL_M1.spawns.find((r) => r.tick === 9540)?.spec).toMatchObject({
    name: 'flagship',
    core: { hp: 4 },
  })
  expect(replay.hashes.slice(0, 158)).toEqual(a.hashes.slice(0, 158))
  expect(replay.hashes[158]).not.toEqual(a.hashes[158])
  expect(replay).toMatchObject({ contract: '0.6.0', sim: '0.5.0', ticks: 10800, final: { status: 'won' } })
  const check = runReplay(replay)
  expect(check.ok).toBe(true)
  expect(runReplay({ ...a, contract: '0.5.0' }).warnings).toEqual([])
  const first = events.filter((e) => e.tick === 9728)
  expect(first.some((e) => e.t === 'coreBreak' || e.t === 'cancel' || e.t === 'kill')).toBe(false)
  const { sim, recorder } = jumpTo(replay, 9728)
  const s = sim.snapshot
  const core = s.entities.find((e) => e.flagship)!
  expect(core).toMatchObject({ hp: 4, lockHp: 8, locks: 0, coreHit: { amount: 4, tick: 9728 } })
  const sound = new Effects(undefined, true, true)
  vi.spyOn(sound, 'status', 'get').mockReturnValue('ready')
  const trigger = vi.fn()
  Object.assign(sound, { trigger })
  for (const event of first) if (event.t === 'damage') sound.play(event, s.entities)
  expect(trigger.mock.calls.filter(([cue]) => cue === 'fracture')).toEqual([['fracture', 1, 0.9, BEAM_TICKS]])
  expect(flagshipPrompt(s, core, true)).toBe('齐射中')
  for (const input of check.inputs.slice(s.tick)) {
    recorder.step(sim, input)
    if (s.tick === 9730)
      expect(
        flagshipPrompt(
          s,
          s.entities.find((e) => e.flagship)!,
          true,
        ),
      ).toContain('剩 4')
    if (s.tick === 9811)
      expect(
        flagshipPrompt(
          s,
          s.entities.find((e) => e.flagship)!,
          true,
        ),
      ).toContain('拆核清弹')
    if (s.tick === 9812) expect(s.entities.some((e) => e.flagship)).toBe(false)
  }
  expect(recorder.finish(sim).final).toEqual(replay.final)
}, 15000)

it('guides an off-axis third lock back to the core, without promising a kill or points', () => {
  const s = createSim(init).snapshot
  const core = new Entity(1, 'core', 'below', 100, 180)
  Object.assign(core, { flagship: true, hp: 8, lockHp: 8, locks: 3, targetable: true })
  const frame = { ...s, entities: [core], player: { ...s.player, lockTotal: 3 } }
  const hints = lockHints(previewSettings(''))
  hints.advance(frame)
  expect(hints.guide).toBe(core.id)
  expect(hints.box).toBeUndefined()
  expect(flagshipPrompt(frame, core, true)).toContain('回扫补 1')
  core.hp = 1
  core.locks = 1
  frame.player.lockTotal = 1
  expect(flagshipPrompt(frame, core, false)).toContain('空格')
})

it.each([
  ['turret', 'turret', 2, 800],
  ['core', 'mine', 3, 450],
] as const)(
  'shows the combined kill premium for %s and %s only while the target is visible',
  (first, second, n, gain) => {
    const s = createSim(init).snapshot
    const a = new Entity(1, first, 'below', 240, 450)
    const b = new Entity(2, second, 'below', 60, 200)
    a.targetable = b.targetable = true
    a.locks = a.hp = n
    const frame = { ...s, entities: [a, b], player: { ...s.player, lockTotal: n } }
    const hints = lockHints(previewSettings(''))
    hints.advance(frame)
    expect(hints.box?.gain).toBe(gain)
    expect(hints.guide).toBe(2)
    b.y = -1
    hints.advance(frame)
    expect(hints.box).toBeUndefined()
    expect(hints.guide).toBe(-1)
  },
)

it('previews a double battery from the first lock and does not count off-screen partners', () => {
  const s = createSim(init).snapshot
  const a = new Entity(1, 'turret', 'below', 240, 450)
  const b = new Entity(2, 'turret', 'below', 60, 200)
  a.targetable = b.targetable = true
  a.locks = 1
  const frame = { ...s, entities: [a, b], player: { ...s.player, lockTotal: 1 } }
  const hints = lockHints(previewSettings(''))
  hints.advance(frame)
  expect(hints.box?.gain).toBe(800)
  expect(hints.guide).toBe(2)
  b.y = -1
  hints.advance(frame)
  expect(hints.box).toBeUndefined()
})

it('finds a split 1+1 finish, then drops the incentive once a live fan can be cancelled', () => {
  const s = createSim(init).snapshot
  const a = new Entity(1, 'core', 'below', 240, 450)
  const b = new Entity(2, 'mine', 'below', 60, 200)
  const bullet = new Entity(3, 'bullet', 'plane', 320, 280)
  bullet.owner = a.parent = 4
  bullet.harmful = true
  a.targetable = b.targetable = true
  a.locks = 2
  const frame = { ...s, entities: [a, b, bullet], player: { ...s.player, lockTotal: 2 } }
  const hints = lockHints(previewSettings(''))
  hints.advance(frame)
  expect(hints.box?.gain).toBe(450)
  b.locks = 1
  frame.player.lockTotal = 3
  hints.advance(frame)
  expect(hints.guide).toBe(1)
  b.locks = 0
  a.locks = 3
  hints.advance(frame)
  expect(hints.box).toMatchObject({ gain: 0, count: 1 })
  expect(hints.guide).toBe(-1)
  expect(hints.teaching).toBe(false)
  expect(hints.clearNow).toBe(true)
  const sound = new Effects(undefined, true, true)
  sound.beginTick([], frame.entities, false, hints.clearNow)
  vi.spyOn(sound, 'status', 'get').mockReturnValue('ready')
  const trigger = vi.fn()
  Object.assign(sound, { trigger })
  sound.play(
    { t: 'lockGained', x: a.x, y: a.y, tick: 6262, target: a.id, targetLocks: 3, total: 3 },
    frame.entities,
  )
  expect(trigger.mock.calls[0][0]).toBe('lockReady')
  const gainOnly = lockHints(previewSettings('?lockHints=gain'))
  gainOnly.advance(frame)
  expect(gainOnly.box).toBeUndefined()
})

it('stops requesting new locks outside the sight bounds while preserving an earned salvo', () => {
  const s = createSim(init).snapshot
  const core = new Entity(1, 'core', 'below', -18, 250)
  Object.assign(core, { flagship: true, targetable: true, hp: 1, lockHp: 8 })
  expect(flagshipPrompt(s, core, true)).toContain('再锁')
  core.x = -18.1
  expect(flagshipPrompt(s, core, true)).toBe('')
  expect(flagshipPrompt(s, core, true, { ...createSim(init).tuning, boundsLeft: 10 })).toContain('再锁')
  core.locks = 1
  expect(flagshipPrompt(s, core, true)).toContain('拆核清弹')
})

it('shows the same 2+2 premium for a damaged flagship or a turret locked first', () => {
  const s = createSim(init).snapshot
  const a = new Entity(1, 'core', 'below', 240, 200)
  const b = new Entity(2, 'turret', 'below', 100, 350)
  a.flagship = true
  a.lockHp = 8
  a.hp = b.hp = 2
  a.targetable = b.targetable = true
  for (const target of [a, b]) {
    a.locks = Number(target === a)
    b.locks = Number(target === b)
    for (const entities of [
      [a, b],
      [b, a],
    ]) {
      const hints = lockHints(previewSettings(''))
      hints.advance({ ...s, entities, player: { ...s.player, lockTotal: 1 } })
      expect(hints.box?.gain).toBe(1000)
      expect(hints.guide).toBe(target === a ? b.id : a.id)
    }
  }
})
