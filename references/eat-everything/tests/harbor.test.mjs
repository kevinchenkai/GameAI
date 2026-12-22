import assert from 'node:assert/strict'
import test from 'node:test'
import { seaLane } from '../src/harbor.js'
import { populate } from '../src/island.js'
import { makeModels } from '../src/models.js'

test('all city neighborhoods have the five edible shops and their signs', () => {
  const geo = makeModels()
  const shops = ['burgerShop', 'donutShop', 'friesShop', 'pizzaShop', 'sodaShop']
  const labels = new Set()
  for (const kind of shops) {
    const g = geo[kind]
    g.computeBoundingBox()
    assert.ok(g.boundingBox.max.y > 5 && g.boundingBox.max.y < 7.2)
    const uv = g.getAttribute('uv')
    assert.equal(uv.count, g.getAttribute('position').count)
    labels.add(Math.max(...uv.array.filter((v, i) => i % 2)))
  }
  assert.equal(labels.size, shops.length)
  for (const seed of [1, 847, 54209]) {
    const city = populate(seed).filter((o) => o.tier === 3)
    assert.equal(city.length, 20)
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const block = city.filter((o) => o.x * x > 0 && o.z * z > 0)
      assert.deepEqual(block.map((o) => o.kind).sort(), shops)
    }
  }
})

test('tugs complete continuous laps offshore, including at the turn and wake wraparound', () => {
  for (const map of [0, 1, 2, 3]) {
    const { length, sample } = seaLane(map)
    const a = {}, b = {}
    for (let d = -10; d < length + 10; d += 0.1) {
      sample(d, a)
      sample(d + 0.01, b)
      const x = Math.abs(a.x), z = Math.abs(a.z)
      const gap = map === 0 ? Math.hypot(Math.max(0, x - 31), Math.max(0, z - 31)) - 4
        : map === 2 ? Math.max(x - 35, z - 35, (x + z - 55) / Math.SQRT2)
        : Math.hypot(x, z) - 34.76
      assert.ok(gap > 3.6)
      assert.ok(Math.abs((b.x - a.x) * 100 - Math.sin(a.yaw)) < 0.001)
      assert.ok(Math.abs((b.z - a.z) * 100 - Math.cos(a.yaw)) < 0.001)
    }
  }
  for (const map of [4, 5]) assert.equal(seaLane(map), null)
})
