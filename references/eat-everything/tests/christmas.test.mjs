import test from 'node:test'
import assert from 'node:assert/strict'
import { Run } from '../src/island.js'
import { christmas, campaign, maps } from '../src/adventure.js'
import { bank, restore, permitted, select, startReceipt, earnedBadges } from '../src/progress.js'
import { choices, results } from '../src/choices.js'

test('Christmas is always open and its badge never advances the campaign', () => {
  for (let cleared = 0; cleared <= campaign.length; cleared++) {
    const p = restore({ xp: 300, cleared })
    assert.ok(select(p, 'map', christmas))
    const before = campaign.map((_, i) => permitted(p, 'map', i))
    assert.ok(!earnedBadges(p).some(b => b.art === 'sleigh'))
    const r = new Run(1, christmas)
    Object.assign(r, { finish: 0.01, t: 36, dashes: 2, xp: 111 })
    const award = startReceipt(p)
    bank(p, r, award)
    assert.equal(award.first, true)
    assert.equal(award.next, null)
    assert.equal(award.bonus, 500)
    assert.equal(p.cleared, cleared)
    assert.deepEqual(campaign.map((_, i) => permitted(p, 'map', i)), before)
    const copy = restore(JSON.parse(JSON.stringify(p)))
    assert.equal(copy.map, christmas)
    assert.equal(copy.christmas, 1)
    const replay = startReceipt(copy)
    bank(copy, r, replay)
    assert.equal(replay.first, false)
    assert.equal(replay.bonus, 0)
    const world = { views: maps.map(m => m.name), stamps: { sleigh: 'sleigh' } }
    assert.match(results(r, p, award, world), /Christmas special cleared!/)
    assert.match(choices('map', p, world), /Christmas Village[^"]*Cleared/)
  }
})

test('the four golden bells extend the clock once each and reset on retry', () => {
  const r = new Run(747, christmas)
  const bells = r.items.filter(it => it.kind === 'goldBell')
  assert.equal(bells.length, 4)
  assert.equal(r.secondsLeft, 40)
  r.started = true
  r.t = 39.75
  for (const bell of bells) {
    r.grab(bell)
    r.grab(bell)
  }
  assert.equal(r.events.filter(e => e.type === 'bell').length, 4)
  assert.equal(r.secondsLeft, 9)
  r.step(0.01, 0, 0, 8.24)
  assert.equal(r.expired, false)
  r.step(0.01)
  assert.equal(r.expired, true)
  assert.equal(new Run(747, christmas).timeLimit, 40)
})
