import test from 'node:test'
import assert from 'node:assert/strict'
import { Run, levels } from '../src/island.js'
import { heroes, maps, campaign } from '../src/adventure.js'
import { permitted, restore, select, bank, startReceipt } from '../src/progress.js'

test('each size before the chase has a one- or two-word growth prompt', () => {
  for (const stage of maps) {
    for (let size = 2; size < levels.length; size++) {
      const call = stage.calls[size - 1]
      assert.match(call, /^\S+( \S+)?$/, stage.name + ' size ' + size)
    }
  }
})

test('six first clears unlock islands in order and preserve the original character rewards', () => {
  let profile = restore()
  for (const [i, map] of campaign.entries()) {
    assert.ok(permitted(profile, 'map', i), map.name)
    if (i + 1 < campaign.length) assert.equal(select(profile, 'map', i + 1), false)
    if (i < 3) assert.equal(permitted(profile, 'character', i + 1), false)
    const run = new Run(35, i)
    const award = startReceipt(profile)
    Object.assign(run, { finish: 0.01, t: 21, xp: 315, dashes: 2 })
    assert.ok(bank(profile, run, award))
    assert.equal(award.first, true)
    assert.equal(award.next, i === campaign.length - 1 ? null : i + 1)
    assert.equal(award.badges[0].field, i)
    assert.equal(profile.cleared, i + 1)
    assert.equal(profile.map, Math.min(i + 1, campaign.length - 1))
    assert.equal(profile.character, Math.min(i + 1, 3))
    const copy = restore(JSON.parse(JSON.stringify(profile)))
    assert.deepEqual(copy, profile)
    profile = copy
    const repeat = startReceipt(profile)
    bank(profile, run, repeat)
    assert.equal(repeat.first, false)
    assert.equal(repeat.bonus, 0)
    assert.deepEqual(repeat.heroes, [])
    assert.equal(profile.xp, repeat.startXP + run.xp)
  }
  assert.ok(select(profile, 'map', 0))
  assert.equal(profile.character, 3)
  assert.equal(profile.cleared, 6)
})
test('a prior city clear carries forward, and invalid saved choices remain locked', () => {
  const p = restore(null, { best: 112180, audio: false })
  assert.equal(p.audio, false)
  assert.ok(permitted(p, 'map', 1))
  assert.ok(permitted(p, 'character', 1))
  assert.equal(permitted(p, 'map', 2), false)
  const q = restore({ map: 1, character: 3, scores: [-1, 540, 123] })
  assert.equal(q.cleared, 0)
  assert.equal(q.map, 0)
  assert.equal(q.character, 0)
  assert.equal(select(q, 'character', 4), false)
})
test('original powers change reach, combos, dash recovery and dash XP', () => {
  const [m, s, f, n] = heroes.map((_, i) => new Run(513, 0, i))
  for (const r of [m, s, f, n]) {
    r.items = r.items.filter((x) => x.tier === 0).slice(0, 1)
    Object.assign(r.items[0], { x: 1.93, z: 0 })
    r.started = true
    r.step(0.01)
  }
  assert.deepEqual([m.count, s.count, f.count, n.count], [0, 1, 0, 0])
  m.grab(m.items[0])
  assert.equal(m.chainTime, s.chainTime + 1)
  for (const r of [m, f, n]) r.dash()
  assert.equal(f.cool * 2, m.cool)
  f.grab(f.items[0])
  n.grab(n.items[0])
  assert.equal(n.xp, 2 * f.xp)
})
test('spring flowers refill dash, while frozen lakes add momentum', () => {
  const r = new Run(1, 1)
  r.z = -9.5
  r.cool = 1
  r.step(0.01, 0, -1)
  assert.ok(r.spring > 0)
  assert.equal(r.cool, 0)
  const ice = new Run(1, 2)
  ice.step(0.01, 1, 0)
  assert.ok(ice.sliding)
  for (let i = 0; i < 40; i++) ice.step(0.01, 1, 0)
  assert.ok(ice.vx > 7)
  ice.x = 0
  ice.z = 9
  ice.step(0.01, 0, 0)
  assert.ok(!ice.sliding)
})
for (const map of maps.keys()) {
  if (map === 0) continue
  test(maps[map].name + ' can be completed with every character across eight seeds', () => {
    for (let c = 0; c < heroes.length; c++)
      for (let seed = 741; seed < 749; seed++) {
        const r = new Run(seed, map, c)
        assert.ok(r.items.length > 330)
        assert.equal(
          r.items.some((o) => o.kind === 'cab'),
          false,
        )
        for (let i = 0; i < 7000 && !r.finish && !r.expired; i++) {
          // Rotate a fixed directional input, then steer towards the visible boss.
          const a = Math.floor(i / 156) * 1.89 - 0.323
          const x = r.boss ? r.boss.x - r.x : Math.sin(a)
          const z = r.boss ? r.boss.z - r.z : Math.cos(a)
          if (i % 260 === 0) r.dash()
          r.step(0.01, x, z)
          if (r.stage.round) assert.ok(Math.hypot(r.x, r.z) <= 34)
          else assert.ok(Math.abs(r.x) + Math.abs(r.z) < 54)
        }
        assert.equal(r.level, 5)
        assert.ok(r.finish > 0, heroes[c].name + ' seed ' + seed)
        assert.equal(r.events.filter((e) => e.type === 'island').length, 1)
      }
  })
}
