import test from 'node:test'
import assert from 'node:assert/strict'
import { Run } from '../src/island.js'
import { maps, heroes } from '../src/adventure.js'
import {
  rankFloor,
  rankOf,
  restore,
  select,
  permitted,
  bank,
  startReceipt,
  earnedBadges,
  badges,
} from '../src/progress.js'
import { makeExpansionModels } from '../src/expansion-models.js'
import { makeWildModels } from '../src/wild-models.js'
import { makeModels } from '../src/models.js'
import { results, choices, preview, achievements, timeout } from '../src/choices.js'

test('build 1 migration credits cleared islands and badges once, preserving hero, map and sound', () => {
  const p = restore({ scores: [112180, 67902, 13002], character: 3, map: 2, audio: false })
  assert.equal(p.xp, 6750)
  assert.equal(p.cleared, 3)
  assert.equal(p.character, 3)
  assert.equal(p.map, 2)
  assert.equal(p.audio, false)
  assert.equal(earnedBadges(p).length, 3)
  assert.ok(permitted(p, 'map', 3))
  assert.ok(!permitted(p, 'map', 4))
  assert.equal(p.bites, 0)
  assert.deepEqual(restore(JSON.parse(JSON.stringify(p))), p)
  assert.equal(restore({ scores: [50, 0, 30] }).cleared, 1)
  assert.equal(restore({ scores: [50, 50, 50, 50] }).cleared, 3)
  assert.equal(restore(null, { best: 300 }).xp, 2200)
  assert.equal(restore({ xp: 0 }, { best: 300 }).xp, 0)
  assert.equal(restore({ xp: -50, cleared: -1 }).xp, 0)
})
test('XP ranks unlock both new heroes exactly at the thresholds, independent of map progress', () => {
  assert.deepEqual(rankOf(0), { rank: 1, earned: 0, needed: 1000 })
  for (let n = 2; n < 90; n++) {
    assert.equal(rankOf(rankFloor(n) - 1).rank, n - 1)
    assert.equal(rankOf(rankFloor(n)).rank, n)
    assert.equal(rankOf(rankFloor(n)).earned, 0)
  }
  for (const i of [4, 5]) {
    const p = restore({ xp: rankFloor(heroes[i].rank) - 1 })
    assert.equal(select(p, 'character', i), false)
    const r = new Run(),
      a = startReceipt(p)
    r.grab(r.items.find((o) => !o.tier))
    assert.ok(bank(p, r, a))
    assert.deepEqual(a.heroes, [i])
    assert.ok(select(p, 'character', i))
    assert.equal(restore(p).character, i)
    assert.equal(p.cleared, 0)
    assert.equal(select(p, 'map', 1), false)
  }
})
test('XP and badge bonuses survive a timeout, pausing, relaunch and replay without double payment', () => {
  const p = restore()
  for (const round of [0, 1]) {
    const r = new Run(27),
      a = startReceipt(p)
    r.dash()
    for (const item of r.items.filter((it) => it.tier === 0).slice(0, 50)) {
      r.grab(item)
      bank(p, r, a)
      bank(p, r, a)
    }
    const bonus = round === 0 ? 75 + 150 : 200
    assert.equal(a.bonus, bonus)
    assert.equal(p.xp - a.startXP, r.xp + bonus)
    assert.equal(p.bites, (round + 1) * 50)
    assert.equal(p.dashBites, p.bites)
    assert.equal(p.chain, 50)
    r.step(0.01, 0, 0, 60)
    assert.ok(bank(p, r, a))
    assert.equal(bank(p, r, a), false)
    assert.equal(a.first, false)
    assert.equal(p.cleared, 0)
    assert.deepEqual(restore(p), p)
  }
})
test('last bite, speed bonus, multiple badges and final receipt settle exactly once', () => {
  const r = new Run(1),
    p = restore({ xp: 980, bites: 1999 }),
    a = startReceipt(p)
  Object.assign(r, { started: true, t: 32, x: 0, z: -21, boss: { x: 0, z: -21, offset: 21, time: 0 } })
  r.step(0.01)
  assert.equal(r.xp, 320)
  bank(p, r, a)
  assert.equal(p.bites, 2000)
  assert.equal(p.spare, 12)
  assert.equal(p.noDash, 1)
  assert.equal(a.bonus, 200 + 250 + 300 + 500)
  assert.equal(p.xp, 980 + 320 + a.bonus)
  const after = structuredClone(p)
  for (let k = 0; k < 50; k++) {
    r.step(0.01)
    bank(p, r, a)
  }
  assert.deepEqual(p, after)
})
test('swirls, lava, moon hops, faster growth and phase dashes work only where intended', () => {
  const candy = new Run(10, 3)
  candy.z = -9
  candy.step(0.01, 0, -1)
  assert.equal(candy.pull, 2)
  assert.equal(candy.events.filter((e) => e.type === 'magnet').length, 1)
  for (let i = 0; i < 202; i++) candy.step(0.01)
  assert.equal(candy.pull, 0)
  const peak = new Run(10, 4)
  peak.cool = 1
  peak.step(0.01, 1, 0)
  assert.equal(peak.cool, 0.96)
  assert.ok(peak.onLava)
  const moon = new Run(10, 5)
  moon.dash()
  assert.equal(moon.spring, 0.6)
  for (let i = 0; i < 61; i++) moon.step(0.01)
  assert.equal(moon.spring, 0)
  const taffy = new Run(10, 0, 4)
  for (const it of taffy.items.filter((o) => o.tier === 0).slice(0, 6)) taffy.grab(it)
  assert.equal(taffy.mass, 7.5)
  assert.equal(taffy.level, 1)
  for (const i of [0, 5]) {
    const r = new Run(10, 0, i)
    r.items = [r.items.find((o) => o.tier === 3)]
    Object.assign(r.items[0], { x: 0, z: -4 })
    r.dash()
    for (let k = 0; k < 44; k++) r.step(0.01, 0, -1)
    assert.equal(r.z < -6, i === 5)
  }
})
test('all map props, chase targets and badge stamps exist and fit the mobile renderer', () => {
  const geometry = { ...makeModels(), ...makeWildModels(), ...makeExpansionModels() }
  for (const b of badges) assert.ok(b.art === 'clock' || geometry[b.art])
  assert.equal(badges.length, 14)
  for (const [i, m] of maps.entries()) {
    assert.ok(geometry[m.boss])
    assert.equal(new Set(m.food).size, 4)
    const r = new Run(862, i)
    const counts = Object.create(null)
    for (const it of r.items) {
      assert.ok(geometry[it.kind], it.kind)
      counts[it.kind] = (counts[it.kind] || 0) + 1
    }
    assert.ok(Math.max(...Object.values(counts)) < 256)
    assert.ok(r.items.length < 768)
  }
})
test('menus and end screens are valid for all maps and characters', () => {
  const world = {
    thumb: heroes.map((h) => h.name),
    views: maps.map((m) => m.name),
    stamps: Object.fromEntries(badges.map((b) => [b.art, b.art])),
  }
  const p = restore()
  const render = [choices('character', p, world), choices('map', p, world), achievements(p, world)]
  for (const i of [1, 2, 3, 4, 5]) {
    render.push(preview('map', i, world), preview('character', i, world))
  }
  for (const i of maps.keys()) {
    const r = new Run(1, i, i % heroes.length),
      a = startReceipt(p)
    Object.assign(r, { xp: 3100, finish: 0.01, t: 13 })
    bank(p, r, a)
    render.push(results(r, p, a, world), achievements(p, world, a), timeout(r, p, a, world))
  }
  assert.match(render.join(''), /All 6 islands cleared/)
  for (const html of render) assert.doesNotMatch(html, /undefined|NaN|points|\bpts\b|score/i)
})
