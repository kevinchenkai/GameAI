import test from 'node:test'
import assert from 'node:assert/strict'
import { Run } from '../src/island.js'
import { maps } from '../src/adventure.js'

test('the countdown waits for movement or dash, then keeps ticking when stopped', () => {
  assert.deepEqual(
    maps.map((stage) => stage.seconds),
    [45, 35, 30, 30, 28, 26, 40, 35],
  )
  for (const [map, stage] of maps.entries()) {
    const run = new Run(42, map)
    run.step(0.01, 0, 0, 60)
    assert.equal(run.secondsLeft, stage.seconds)
    run.step(0.01, 1, 0)
    assert.equal(run.secondsLeft, stage.seconds)
    for (let i = 0; i < 99; i++) run.step(0.01)
    assert.equal(run.secondsLeft, stage.seconds - 1)
    const dash = new Run(42, map)
    dash.dash()
    dash.step(0.01, 0, 0, 1.5)
    assert.equal(dash.secondsLeft, stage.seconds - 1)
  }
})

test('the clock counts full elapsed time on slow frames and emits one timeout', () => {
  const run = new Run(231, 2, 2)
  run.step(0.01, 1, 0, 28.999)
  assert.equal(run.secondsLeft, 2)
  run.step(0.01, 0, 0, 1)
  assert.equal(run.secondsLeft, 1)
  assert.equal(run.expired, false)
  const before = [run.x, run.z, run.xp, run.count]
  run.step(0.01, 1, 0, 0.05)
  assert.equal(run.expired, true)
  assert.equal(run.secondsLeft, 0)
  assert.equal(run.t, run.stage.seconds)
  assert.equal(run.dash(), false)
  run.grab(run.items.find((o) => o.tier === 0))
  run.step(0.01, 1, 0)
  assert.deepEqual([run.x, run.z, run.xp, run.count], before)
  assert.deepEqual(
    run.events.map((e) => e.type),
    ['timeout'],
  )
  const retry = new Run(232, run.map, run.character)
  assert.equal(retry.secondsLeft, 30)
  assert.equal(retry.xp, 0)
  assert.equal(retry.started, false)
})

// Begin one step from catching the burger on the outer road.
function atBurger(secondsLeft) {
  const run = new Run(1)
  Object.assign(run, {
    started: true,
    t: run.stage.seconds - secondsLeft,
    x: 0,
    z: -21,
    boss: { x: 0, z: -21, offset: 21, time: 0 },
  })
  return run
}

test('a last-moment catch stops the clock throughout the ending', () => {
  const run = atBurger(0.02)
  run.step(0.01)
  assert.ok(run.finish)
  const clearTime = run.t
  for (let i = 0; i < 500; i++) run.step(0.01)
  assert.ok(run.finish > 4.29)
  assert.equal(run.t, clearTime)
  assert.equal(run.expired, false)
  assert.deepEqual(
    run.events.map((e) => e.type),
    ['island'],
  )
})

test('reaching zero during the chase cannot award a win or a catch bonus', () => {
  const run = atBurger(0.01)
  run.step(0.01)
  run.step(0.01, 1, 0)
  assert.equal(run.expired, true)
  assert.equal(run.finish, 0)
  assert.equal(run.xp, 0)
  assert.deepEqual(
    run.events.map((e) => e.type),
    ['timeout'],
  )
})
