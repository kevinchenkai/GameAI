import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { Run } from '../src/island.js'
import { maps, heroes } from '../src/adventure.js'
import { restore, badges } from '../src/progress.js'
import { buttonName, counters, gameActions } from '../src/analytics.js'
import { allowed, labels, islands } from '../receiver/catalog.js'

test('sharing is opt-in, and stopping sharing discards pending counts', () => {
  const sent = []
  const c = counters('web', async (_, req) => sent.push(req), 'https://example.test/api/counts')
  for (const profile of [undefined, { audio: true }, { shareCounts: 'yes' }]) {
    c.enable(restore(profile).shareCounts)
    c.count('button', 'play', 'Snack City')
    c.flush()
  }
  c.enable(restore({ shareCounts: true }).shareCounts)
  c.count('button', 'play', 'Snack City')
  c.enable(false)
  c.enable(true)
  c.flush()
  assert.equal(sent.length, 0)
  for (let i = 0; i < 33; i++) c.count('gameplay', 'bite', 'Snack City')
  c.count('button', 'private text', 'Snack City')
  c.count('button', 'play', 'unknown')
  c.count('constructor', 'name', 'Snack City')
  c.flush()
  c.flush()
  assert.equal(sent.length, 1)
  assert.deepEqual(JSON.parse(sent[0].body), ['web', [['gameplay', 'bite', 'Snack City', 33]]])
  assert.equal(sent[0].credentials, 'omit')
  assert.equal(sent[0].referrerPolicy, 'no-referrer')
})

test('the catalog covers static buttons, dialog actions, tiles, badges and map items', () => {
  const source = name => readFileSync(new URL('../src/' + name, import.meta.url), 'utf8')
  const markup = source('index.html') + source('choices.js') + source('game.js')
  const names = [...markup.matchAll(/<button id="(\w+)"|data-act="(\w+)"/g)].map(m => m[1] || m[2])
  for (const name of [...names, 'replay', 'next', 'startup_retry']) {
    if (name !== 'privacy_off') assert.ok(labels.button.includes(name), name)
  }
  for (const items of [maps, heroes]) {
    items.forEach(({ name }, pick) => {
      const action = buttonName({ dataset: { pick: String(pick) } }, 'preview', items)
      assert.equal(action, name)
      for (const group of ['button', 'locked', 'selected', 'unlocked'])
        assert.ok(labels[group].includes(action), action)
    })
  }
  assert.equal(buttonName({ dataset: { act: 'close' } }, 'pause'), 'resume')
  for (const dialog of ['map', 'character', 'help', 'preview', 'privacy', 'newBadges', 'achievements']) {
    const button = { dataset: { act: 'close' } }
    assert.ok(labels.button.includes(buttonName(button, dialog)))
    if (dialog !== 'privacy') {
      button.classList = new Set(['exit'])
      button.classList.contains = name => button.classList.has(name)
      assert.ok(labels.button.includes(buttonName(button, dialog)))
    }
  }
  assert.deepEqual(maps.map(m => m.name), islands)
  assert.deepEqual(badges.map(b => b.name), labels.badge)
  maps.forEach((map, i) => {
    for (const it of new Run(748, i).items) assert.ok(allowed('item', it.kind, map.name, 1), it.kind)
  })
})

test('all levels count starts once, count grabs rather than animation frames and report outcomes', () => {
  for (const [index, map] of maps.entries()) {
    const r = new Run(748, index)
    const totals = {}
    const tracker = gameActions((group, action) => {
      assert.ok(allowed(group, action, map.name, 1), group + ' ' + action)
      const key = group + '/' + action
      totals[key] = (totals[key] || 0) + 1
    })
    tracker.update(r)
    assert.deepEqual(totals, {})
    r.dash()
    for (let j = 0; j < 360; j++) {
      r.step(0.01, 0, -1)
      tracker.update(r)
      r.events.length = 0
    }
    assert.equal(totals['round/started'], 1)
    assert.equal(totals['gameplay/dash'], 1)
    assert.equal(totals['gameplay/bite'], r.count)
    assert.equal(totals['gameplay/dash_bite'] || 0, r.dashBites)
    r.events.push({ type: 'timeout' })
    tracker.update(r)
    assert.equal(totals['round/timed_out'], 1)
    tracker.reset()
    r.events = [{ type: 'island' }]
    tracker.update(r)
    assert.equal(totals['round/started'], 2)
    assert.equal(totals['round/won'], 1)
  }
})

test('network failures are isolated from gameplay', () => {
  for (const send of [() => { throw Error('offline') }, async () => { throw Error('offline') }]) {
    const c = counters('ios', send, 'https://example.test/api/counts')
    c.enable(true)
    c.count('button', 'play', 'Snack City')
    assert.doesNotThrow(c.flush)
  }
})

test('a default build has no receiver, even when an old save has sharing enabled', () => {
  let requests = 0
  const c = counters('web', async () => { requests++ })
  c.enable(restore({shareCounts: true}).shareCounts)
  c.count('button', 'play', 'Snack City')
  c.flush()
  assert.equal(requests, 0)
})
