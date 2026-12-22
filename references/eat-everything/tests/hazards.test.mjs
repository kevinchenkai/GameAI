import test from 'node:test'
import assert from 'node:assert/strict'
import { Run, levels } from '../src/island.js'
import { christmas, maps } from '../src/adventure.js'
import { crushLevel } from '../src/hazards.js'
import { swirlPads } from '../src/expansion.js'

function encounter(map, level = 0) {
  const r = new Run(747, map)
  const h = r.hazards[0]
  // Remove pickups so growth, wall collisions and jump pads don't mask the outcome.
  r.items = []
  Object.assign(r, {
    started: true, x: h.x, z: h.z, level, r: levels[level].size, mass: levels[level].mass,
  })
  return r
}
const hits = r => r.events.filter(e => e.type === 'hazard').length

test('every new island starts safe and has a distinct obstacle', () => {
  assert.deepEqual(new Run().hazards, [])
  const kinds = new Set()
  for (let i = 1; i < maps.length; i++) {
    const r = new Run(747, i)
    kinds.add(r.hazards[0].kind)
    assert.ok(r.stage.dodge && r.stage.hit)
    for (let step = 0; step < 100; step++) r.step(0.01)
    assert.equal(r.hazardTime, 0)
    assert.equal(r.events.length, 0)
    for (const h of r.hazards) assert.ok(Math.hypot(h.x, h.z) > h.radius + 2)
  }
  assert.equal(kinds.size, 7)
})

test('rolling logs push the monster away but a spring jump clears them', () => {
  const r = encounter(1)
  r.z += 0.5
  r.step(0.01)
  assert.ok(r.vz > 10)
  assert.equal(hits(r), 1)
  const jump = encounter(1)
  jump.spring = 0.6
  jump.step(0.01)
  assert.equal(hits(jump), 0)
})

test('ice sends the player along its path, and a dash restores control', () => {
  const r = encounter(2)
  r.step(0.01)
  assert.ok(r.skid > 0 && r.vx < -10)
  assert.equal(hits(r), 1)
  r.dash()
  assert.equal(r.skid, 0)
  for (let i = 0; i < 10; i++) r.step(0.01, 1, 0)
  assert.ok(r.vx > 0)
})

test('gum slows movement once on entry and never traps a player who dashes', () => {
  const r = encounter(3)
  for (let i = 0; i < 30; i++) r.step(0.01, 1, 0)
  assert.ok(r.sticky > 0 && r.vx < levels[0].speed * 0.6)
  r.dash()
  assert.equal(r.sticky, 0)
  const through = encounter(3)
  through.dash()
  through.step(0.01)
  assert.equal(hits(through), 0)
  const idle = encounter(3)
  for (let i = 0; i < 200; i++) idle.step(0.01)
  assert.equal(hits(idle), 1)
  assert.equal(idle.sticky, 0)
})

test('static hazards leave the swirls and pickups visible', () => {
  for (const map of [3, 4]) {
    const r = new Run(747, map)
    for (const h of r.hazards) {
      if (map === 3)
        for (const [x, z] of swirlPads) assert.ok(Math.hypot(h.x - x, h.z - z) > h.radius + 1.84)
      for (const it of r.items)
        if (it.tier < 3) assert.ok(Math.hypot(it.x - h.x, it.z - h.z) >= it.clear + h.radius)
    }
  }
})

test('vent warning is safe, eruption gives one kick and time keeps ticking', () => {
  const r = encounter(4)
  r.hazardTime = 2
  r.x += 0.5
  r.step(0.01)
  assert.ok(r.hazards[0].warning > 0)
  assert.equal(hits(r), 0)
  for (let i = 0; i < 60; i++) r.step(0.01)
  assert.ok(r.hazards[0].hot && r.vx > 0)
  assert.equal(hits(r), 1)
  assert.equal(r.xp, 0)
  assert.ok(r.t > 0.6)
})

test('gravity pulls toward the well, but a Moon Base jump clears its reach', () => {
  const r = encounter(5)
  r.x += 1
  r.step(0.01)
  assert.ok(r.vx < 0)
  assert.equal(hits(r), 1)
  const jump = encounter(5)
  jump.x += 1
  jump.dash()
  jump.step(0.01)
  assert.equal(jump.vx, 0)
  assert.equal(hits(jump), 0)
})

test('a whole train gives just one shove, including the two wagons', () => {
  const r = encounter(christmas)
  r.step(0.01)
  assert.ok(r.vz > 15)
  for (let i = 0; i < 130; i++) {
    Object.assign(r, { x: 4.6, z: 0, vx: 0, vz: 0 })
    r.step(0.01)
  }
  assert.equal(hits(r), 1)
})

test('size 4 breaks each obstacle without a penalty or repeated rewards', () => {
  for (let map = 1; map < maps.length; map++) {
    const r = encounter(map, crushLevel)
    r.step(0.01)
    r.step(0.01)
    assert.equal(hits(r), 0)
    assert.ok(r.hazards[0].broken)
    if (map === christmas) assert.ok(r.hazards.slice(0, 3).every(h => h.broken))
    assert.equal(r.events.filter(e => e.type === 'smash').length, 1)
    assert.equal(r.xp, 0)
    assert.equal(r.mass, levels[crushLevel].mass)
    assert.equal(r.sticky + r.skid, 0)
    assert.ok(!new Run(747, map).hazards[0].broken)
  }
})
