import { readFileSync } from 'node:fs'
import { test, expect } from 'vitest'
import { Box3, Mesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { prepareSwift } from '../../src/render/swift'
import { FieldProjection, DEPTH, WIDTH, HEIGHT } from '../../src/render/projection'
import { canDestroy, effectDelay, effectLifetime } from '../../src/engine/feedback'
import { cueFor, renderCue } from '../../src/audio/effects'
import { createSim } from '../../src/sim'
import { IDLE_INPUT } from '../../src/contract'

async function swift() {
  const data = readFileSync('src/assets/swift-v2.glb')
  const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, '')
  return prepareSwift(gltf.scene)
}
test('Swift anchors, width, material batches and triangle budget', async () => {
  const hull = await swift()
  expect(new Box3().setFromObject(hull, true).getSize(new Vector3()).x).toBeCloseTo(68, 0)
  let triangles = 0,
    batches = 0
  hull.children[0].traverse((o) => {
    if (o instanceof Mesh) {
      triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3
      batches++
    }
  })
  expect(batches).toBeLessThanOrEqual(3)
  expect(triangles).toBeGreaterThan(8000)
  expect(triangles).toBeLessThanOrEqual(15000)
  for (const [key, x, y] of [
    ['JetL', -11, -24],
    ['JetR', 11, -24],
    ['GunL', -7, 18],
    ['GunR', 7, 18],
  ] as const) {
    const anchor = hull.getObjectByName(key)!.getWorldPosition(new Vector3())
    expect(anchor.x).toBeCloseTo(x)
    expect(anchor.y).toBeCloseTo(y)
  }
})

test('real GLB Core tracks all screen corners even under a ±1 rad bank', async () => {
  const hull = await swift()
  const view = new FieldProjection()
  for (const depth of [true, false])
    for (const pan of [-78, 78])
      for (const bank of [-1, 1]) {
        view.setView(depth, pan)
        hull.rotation.set(0.21, bank, -bank * 0.1)
        hull.scale.setScalar(view.unit)
        for (const x of [0, WIDTH])
          for (const y of [0, HEIGHT]) {
            view.place(hull.position, x, y, DEPTH.plane)
            const actual = hull.getObjectByName('Core')!.getWorldPosition(new Vector3()).project(view.camera)
            expect(
              Math.hypot(((1 + actual.x) * WIDTH) / 2 - x, ((1 - actual.y) * HEIGHT) / 2 - y),
            ).toBeLessThan(1)
          }
      }
})

test('a damaged turret needs one remaining lock, with distinct ready feedback', () => {
  const sim = createSim({ levelId: 'm0', seed: 1, tuning: { hullMax: 10 } })
  for (let i = 0; i < 1300; i++) sim.step(IDLE_INPUT)
  const turret = sim.snapshot.entities.find((e) => e.kind === 'turret')!
  expect(turret.targetable).toBe(true)
  const event = {
    t: 'lockGained',
    tick: 1300,
    x: turret.x,
    y: turret.y,
    target: turret.id,
    targetLocks: 1,
    total: 1,
  } as const
  const locked = { ...turret, locks: 1 }
  expect(canDestroy(locked)).toBe(false)
  expect(cueFor(event, [locked])).toBe('lockGained')
  expect(cueFor(event, [{ ...locked, hp: 1 }])).toBe('lockReady')
  expect(canDestroy({ ...locked, hp: 0 })).toBe(false)
  expect(renderCue('lockReady', 48000).every(Number.isFinite)).toBe(true)
})

test('only the ship destroyed by core break has an eight tick visual delay', () => {
  const ship = {
    t: 'kill',
    tick: 1,
    id: 3,
    x: 0,
    y: 0,
    score: 900,
    mult: 3,
    kind: 'gunship',
    by: 'lock',
  } as const
  expect(effectDelay(ship)).toBe(8)
  expect(effectDelay({ ...ship, by: 'shot' })).toBe(0)
  expect(effectDelay({ ...ship, kind: 'turret' })).toBe(0)
  expect(effectLifetime(ship) + effectDelay(ship)).toBeLessThanOrEqual(45)
  expect(effectLifetime({ ...ship, kind: 'turret' })).toBeLessThanOrEqual(30)
})
