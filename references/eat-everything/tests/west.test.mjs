import test from 'node:test'
import assert from 'node:assert/strict'
import { Run } from '../src/island.js'
import { christmas, campaign, maps, west } from '../src/adventure.js'
import { bank, restore, select, startReceipt } from '../src/progress.js'
import { choices, results } from '../src/choices.js'
import { bake } from '../src/mesh.js'
import { westModels } from '../src/west-models.js'

test('every Wild West model has finite vertices and a valid bounding sphere', () => {
  for (const [name, make] of Object.entries(westModels)) {
    const geometry = bake(make)
    assert.ok(geometry.attributes.position.array.every(Number.isFinite), name + ' has invalid vertices')
    geometry.computeBoundingSphere()
    const { radius } = geometry.boundingSphere
    assert.ok(Number.isFinite(radius) && radius > 0, name + ' has invalid bounds')
  }
})

test('Wild West opens on a fresh save and pays Gold rush once without changing other clears', () => {
  assert.ok(select(restore(), 'map', west))
  for (const cleared of [0, 3, campaign.length]) {
    const profile = restore({ xp: 300, cleared, map: christmas, christmas: 1 })
    assert.equal(profile.map, christmas)
    assert.equal(profile.west, 0)
    assert.ok(select(profile, 'map', west))
    const run = new Run(748, west)
    Object.assign(run, { finish: 0.01, t: 30, dashes: 2, xp: 80 })
    const award = startReceipt(profile)
    bank(profile, run, award)
    assert.equal(award.first, true)
    assert.equal(award.next, null)
    assert.equal(award.bonus, 500)
    assert.equal(profile.xp, 880)
    const copy = restore(JSON.parse(JSON.stringify(profile)))
    assert.equal(copy.map, west)
    assert.equal(copy.west, 1)
    assert.equal(copy.christmas, 1)
    assert.equal(copy.cleared, cleared)
    const world = { views: maps.map((m) => m.name), stamps: { bandit: 'badge' } }
    assert.match(choices('map', copy, world), /Wild West[^"]*Cleared/)
    const html = results(run, copy, award, world)
    assert.match(html, /Wild West cleared!/)
    assert.match(html, /Gold rush/)
    assert.doesNotMatch(html, /Christmas|undefined/)
    const replay = startReceipt(copy)
    bank(copy, run, replay)
    assert.equal(replay.first, false)
    assert.equal(replay.bonus, 0)
  }
})

test('each of the eight horseshoes refills Dash once without adding time', () => {
  const run = new Run(748, west)
  const shoes = run.items.filter((o) => o.kind === 'horseshoe')
  assert.equal(shoes.length, 8)
  assert.ok(run.dash())
  for (const shoe of shoes) {
    run.grab(shoe)
    assert.equal(run.cool, 0)
    assert.ok(run.dash())
    run.grab(shoe)
    assert.ok(run.cool > 0)
  }
  assert.equal(run.events.filter((ev) => ev.type === 'horseshoe').length, 8)
  assert.equal(run.timeLimit, 35)
})

test('tumbleweeds push sideways, interrupt active dashes and jam ready ones', () => {
  for (const dashing of [false, true]) {
    const run = new Run(1, west)
    run.items = []
    const h = run.hazards.find((h) => h.lane === 3 && Math.abs(h.x) < 10)
    run.x = h.x
    run.z = h.z
    run.started = true
    if (dashing) assert.ok(run.dash())
    run.step(0.01)
    assert.ok(run.vx > 0)
    assert.equal(run.boost, 0)
    assert.ok(run.cool > 0)
    assert.equal(run.dash(), false)
  }
})
