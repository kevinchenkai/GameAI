import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { maps } from '../src/adventure.js'
import { Run, biteDuration, levels } from '../src/island.js'
import { biteLayers, drawBuildingBite } from '../src/building-bite.js'
import { makeModels } from '../src/models.js'
import { batch } from '../src/mesh.js'

const geometry = makeModels()

test('shops and towers split at component boundaries and share all of the original geometry', () => {
  const group = new T.Group()
  for (const kind of ['burgerShop','donutShop','pizzaShop','friesShop','sodaShop','aqua','berry','sky']) {
    const standing = batch(group, geometry[kind], new T.MeshBasicMaterial(), 36)
    const layers = biteLayers(group, standing, [])
    assert.equal(layers.length, kind.endsWith('Shop') ? 2 : 5)
    let offset = 0
    for (const { geometry: part } of layers) {
      assert.equal(part.index, standing.geometry.index)
      assert.equal(part.attributes.position, standing.geometry.attributes.position)
      assert.equal(part.drawRange.start, offset)
      assert.ok(part.drawRange.count > 0 && part.drawRange.count % 3 === 0)
      offset += part.drawRange.count
    }
    assert.equal(offset, standing.geometry.index.count)
  }
})

test('pieces start in place at the visible height and end at the moving mouth without spinning', () => {
  const scene = new T.Group()
  const material = new T.MeshBasicMaterial()
  const shades = batch(scene, new T.PlaneGeometry(), material, 5)
  for (const tier of [3, 4]) {
    const run = new Run(42)
    const item = run.items.find(it => it.tier === tier)
    run.level = tier
    run.r = levels[tier].size
    run.grab(item)
    const layers = biteLayers(scene, batch(scene, geometry[item.kind], material, 36), [])
    const mouth = new T.Vector3(3, 6, -2)
    const matrix = new T.Matrix4()
    const duration = biteDuration(tier)
    for (const quiet of [true, false]) {
      for (const fraction of [0, 0.2, 0.75, 0.999, 1]) {
        item.age = fraction * duration
        mouth.x = 3 + 4 * fraction
        for (const part of layers) part.count = 0
        shades.count = 0
        drawBuildingBite(item, layers, mouth, 0.6, quiet, shades, run.r)
        if (fraction === 0.75) assert.equal(layers[0].count, 0)
        if (fraction === 1) assert.ok(layers.every(o => o.count === 0))
        for (const part of layers) {
          if (fraction === 0) assert.equal(part.count, 1)
          if (!part.count) continue
          part.getMatrixAt(0, matrix)
          const position = new T.Vector3(), scale = new T.Vector3(), rotation = new T.Quaternion()
          matrix.decompose(position, rotation, scale)
          assert.ok(rotation.angleTo(new T.Quaternion().setFromEuler(new T.Euler(0, item.angle, 0))) < 0.001)
          if (!fraction) {
            assert.ok(position.distanceTo(new T.Vector3(item.x, 0, item.z)) < 0.0001)
            assert.ok(Math.abs(scale.y - item.s * 0.6) < 0.0001)
          }
          if (fraction === 0.999) assert.ok(position.distanceTo(mouth) < 0.002)
        }
      }
    }
  }
})

test('collection stays immediate with just one chomp after the last piece, on every map', () => {
  for (const map of maps.keys()) for (const tier of [0, 3, 4]) {
    const run = new Run(14, map)
    const item = run.items.find(it => it.tier === tier)
    run.items = [item]
    run.mass = levels[tier].mass
    run.level = tier
    run.grab(item)
    const xp = run.xp
    assert.ok(xp > 0)
    run.grab(item)
    run.step(biteDuration(tier) - 0.001)
    assert.equal(item.state, 1)
    run.step(0.002)
    assert.equal(item.state, 2)
    run.step(0.2)
    assert.equal(run.events.filter(e => e.type === 'chomp').length, 1)
    assert.equal(run.count, 1)
    assert.equal(run.xp, xp)
  }
})
