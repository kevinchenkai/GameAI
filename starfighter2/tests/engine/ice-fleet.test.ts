import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { Color, InstancedMesh, Matrix4, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { iceFleet } from '../../src/h1/ice-fleet'
import { createSim } from '../../src/sim'
import { IDLE_INPUT } from '../../src/contract'

const file = readFileSync('src/assets/ice-v1.glb')
const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(file).buffer, '')

test('Icefall source mounts and mobile budgets include both armour plates', () => {
  const fleet = iceFleet(scene)
  expect(file.length).toBeLessThan(750 * 1024)
  for (const [part, x, y] of [
    ['MuzzleL', -24, 16], ['MuzzleC', 0, 16], ['MuzzleR', 24, 16],
    ['Crest', 0, -24], ['Socket', 0, 0], ['ConduitTop', 0, -21], ['Nose', 0, 18],
    ['CrookOrigin', 0, 0], ['ShutterOrigin', 0, 0], ['SkimOrigin', 0, 0], ['MooringOrigin', 0, 0],
  ] as const) {
    const v = scene.getObjectByName(part)!.getWorldPosition(new Vector3())
    expect(v.distanceTo(new Vector3(x, -y, 0))).toBeLessThan(.01)
  }
  function triangles(part: string) {
    const g = (fleet.root.getObjectByName(part) as InstancedMesh).geometry
    expect(g.attributes.color.count).toBe(g.attributes.position.count)
    return (g.index?.count ?? g.attributes.position.count) / 3
  }
  expect(triangles('Shutter') + 2 * triangles('Guard')).toBeLessThanOrEqual(600)
  expect(triangles('Skim')).toBeLessThanOrEqual(600)
  expect(triangles('Crook')).toBeLessThanOrEqual(600)
  expect(triangles('Mooring')).toBeLessThanOrEqual(800)
  fleet.dispose()
})

test('same-tick armour release, independent hit tint and no dropped instances', () => {
  const fleet = iceFleet(scene)
  const sim = createSim({ levelId: 'ice', seed: 1 })
  while (sim.snapshot.tick < 1199) sim.step(IDLE_INPUT)
  const gate = sim.snapshot.entities.find(e => e.h1?.role === 'shutter')!
  const door = () => fleet.root.getObjectByName('Guard') as InstancedMesh
  const position = new Matrix4()
  for (const tick of [1199, 1200]) {
    fleet.begin()
    for (let i = 0; i < 14; i++) fleet.place({ ...gate, hitFlash: i ? 0 : 2 }, tick, 1)
    fleet.finish()
    const mesh = door()
    expect(mesh.count).toBe(28)
    mesh.getMatrixAt(0, position)
    expect(position.elements[12] - gate.x).toBe(tick === 1199 ? 0 : 6)
    const a = new Color(), b = new Color()
    mesh.getColorAt(0, a)
    mesh.getColorAt(2, b)
    expect(a.r).toBeGreaterThan(b.r)
  }
  fleet.begin()
  expect(door().count).toBe(0)
  fleet.dispose()
})
