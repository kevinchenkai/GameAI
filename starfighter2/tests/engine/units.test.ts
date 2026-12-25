import { readFileSync } from 'node:fs'
import { test, expect } from 'vitest'
import { Color, Matrix4, Mesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { EntityView } from '../../src/contract'
import { CATALOG } from '../../src/sim'
import { FieldProjection, DEPTH, WIDTH, HEIGHT } from '../../src/render/projection'
import { FrameMeter } from '../../src/engine/frames'
import { turretBase } from '../../src/render/range'
import { readUnits, unitFleet, unitKinds, type UnitKind } from '../../src/render/units'

const data = readFileSync('src/assets/units-v1.glb')
const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, '')
const extra = readFileSync('src/assets/wings-v1.glb')
const wings = await new GLTFLoader().parseAsync(Uint8Array.from(extra).buffer, '')
const library = readUnits(scene, wings.scene)
const caps = { drone: 600, dart: 600, turret: 800, mine: 200, core: 400, manta: 600, pike: 600, bastion: 600 }

test('eight Blender meshes retain paint, normals, logical scale and the mobile triangle budget', () => {
  expect(data.length + extra.length).toBeLessThanOrEqual(600000)
  for (const kind of unitKinds) {
    const g = library[kind]
    const { position, normal, color } = g.attributes
    expect(color.count).toBe(position.count)
    expect(normal.count).toBe(position.count)
    expect((g.index?.count ?? position.count) / 3).toBeLessThanOrEqual(caps[kind])
    g.computeBoundingBox()
    const { x, y } = g.boundingBox!.getSize(new Vector3())
    expect(Math.abs(Math.max(x, y) - CATALOG.kinds[kind].visualSize)).toBeLessThanOrEqual(2.01)
  }
  for (const name of ['DroneJetL', 'DroneJetR', 'DartTip', 'DartJet', 'CrystalCenter'])
    expect(scene.getObjectByName(name)).toBeDefined()
})

function entity(kind: UnitKind, x: number, y: number): EntityView {
  const { band, radius, hp } = CATALOG.kinds[kind]
  return {
    kind,
    id: 1,
    x,
    y,
    px: x,
    py: y,
    band,
    radius,
    hp,
    hpMax: hp,
    hitFlash: 0,
    rot: 0,
    parent: 0,
    owner: 0,
    harmful: false,
    targetable: true,
    locks: 0,
    lockHp: hp,
    trans: 1,
    transKind: 0,
    fireIn: -1,
  }
}

test('projected origins and authored muzzle sockets line up at field edges and on both depth settings', () => {
  const fleet = unitFleet(library)
  const view = new FieldProjection()
  const m = new Matrix4()
  for (const depth of [true, false])
    for (const x of [16, WIDTH - 16])
      for (const y of [16, HEIGHT - 16]) {
        view.setView(depth, x - WIDTH / 2)
        fleet.begin()
        for (const kind of unitKinds) {
          const e = entity(kind, x, y)
          const p = view.place(new Vector3(), x, y, depth ? DEPTH[e.band] : DEPTH.plane)
          fleet.place(e, kind, p, view, 21, depth)
          fleet.batches[kind].getMatrixAt(0, m)
          function error(local: Vector3, dy: number, dx = 0) {
            const v = local.applyMatrix4(m).project(view.camera)
            return Math.hypot(((1 + v.x) * WIDTH) / 2 - x - dx, ((1 - v.y) * HEIGHT) / 2 - y - dy)
          }
          expect(error(new Vector3(), 0)).toBeLessThan(0.01)
          if (kind === 'manta' || kind === 'bastion') {
            for (const dx of kind === 'manta' ? [0] : [-14, 14]) {
              const socket = scene.getObjectByName(
                dx === 0 ? 'MantaMuzzle' : dx < 0 ? 'BastionMuzzleL' : 'BastionMuzzleR',
              )!
              expect(error(socket.getWorldPosition(new Vector3()), dx ? 16 : 12, dx)).toBeLessThanOrEqual(4)
            }
          }
          if (kind === 'drone' || kind === 'turret') {
            const socket = scene.getObjectByName(kind === 'drone' ? 'DroneMuzzle' : 'TurretMuzzle')!
            expect(
              error(socket.getWorldPosition(new Vector3()), kind === 'drone' ? 10 : 0),
            ).toBeLessThanOrEqual(4)
          }
        }
      }
})

test('six simultaneous darts have independent hit tint and recycled slots forget the previous occupant', () => {
  const fleet = unitFleet(library),
    view = new FieldProjection()
  const mesh = fleet.batches.dart
  function draw(n: number, hit: number) {
    fleet.begin()
    for (let i = 0; i < n; i++) {
      const e = entity('dart', 100 + i * 40, 400)
      e.id = i + 1
      if (i === hit) e.hitFlash = 4
      fleet.place(e, 'dart', view.place(new Vector3(), e.x, e.y, DEPTH.plane), view, 10, true)
    }
    fleet.finish()
    expect(mesh.count).toBe(n)
    expect(mesh.visible).toBe(n > 0)
    if (n) {
      expect(mesh.instanceMatrix.updateRanges).toEqual([{ start: 0, count: n * 16 }])
      expect(mesh.instanceColor!.updateRanges).toEqual([{ start: 0, count: n * 3 }])
    }
    for (let i = 0; i < n; i++) {
      const tint = new Color()
      mesh.getColorAt(i, tint)
      expect(tint.r).toBeCloseTo(i === hit ? 2.32 : 1)
    }
  }
  draw(6, 0)
  draw(6, 4)
  draw(0, -1)
  draw(1, -1)
})

test('the combat turret including the actual support fits the 800 triangle budget in one batch', () => {
  const base = turretBase().children[0] as Mesh
  const fleet = unitFleet(library, base.geometry)
  const geometry = fleet.batches.turret.geometry
  expect(fleet.supportTriangles).toBe(128)
  const merged = (geometry.index?.count ?? geometry.attributes.position.count) / 3
  expect(merged).toBeLessThanOrEqual(800)
  expect(merged).toBe(library.turret.index!.count / 3 + fleet.supportTriangles)
})

test('grows on the 17th and 33rd drone without losing poses, tints or sharing new buffers', () => {
  const fleet = unitFleet(library),
    view = new FieldProjection()
  const original = fleet.batches.drone
  const other = fleet.batches.dart
  const expected = []
  for (let i = 0; i < 33; i++) {
    const e = entity('drone', 100 + i * 5, 400)
    if (i === 15) e.hitFlash = 4
    const point = view.place(new Vector3(), e.x, e.y, DEPTH.plane)
    expected.push(point)
    fleet.place(e, 'drone', point, view, 10, true)
    expect(fleet.batches.drone.instanceMatrix.count).toBe(i < 16 ? 16 : i < 32 ? 32 : 64)
  }
  fleet.finish()
  const mesh = fleet.batches.drone
  expect(mesh.count).toBe(33)
  expect(fleet.root.children).toHaveLength(unitKinds.length)
  expect(original.parent).toBeNull()
  expect(mesh.material).toBe(original.material)
  expect(fleet.batches.dart).toBe(other)
  for (const [i, position] of expected.entries()) {
    const matrix = new Matrix4(),
      color = new Color()
    mesh.getMatrixAt(i, matrix)
    mesh.getColorAt(i, color)
    expect(new Vector3().setFromMatrixPosition(matrix).distanceTo(position)).toBeLessThan(0.001)
    expect(color.r).toBeCloseTo(i === 15 ? 2.32 : 1)
  }
  fleet.begin()
  fleet.finish()
  expect(mesh.visible).toBe(false)
})

test('checkpoint reports preserve a nearby slow frame when rendering skips a tick and exclude pauses', () => {
  const meter = new FrameMeter()
  meter.record(0, 278)
  meter.record(16, 279)
  meter.record(58, 295)
  meter.interrupt()
  meter.record(2500, 296)
  meter.record(2519, 309)
  meter.record(2560, 310)
  expect(meter.report().checkpoints).toEqual([
    expect.objectContaining({
      tick: 294,
      count: 3,
      peakTick: 295,
      maxMs: 42,
      p95Ms: 42,
      slowFrames: 1,
    }),
  ])
})
