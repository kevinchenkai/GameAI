import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { Color, InstancedMesh, Matrix4, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { stageFleet } from '../../src/h1/ice-fleet'
import { createSim } from '../../src/sim'
import { IDLE_INPUT, type StageId } from '../../src/contract'

async function library(stage: StageId) {
  const file = readFileSync('src/assets/' + (stage === 'ice' ? 'ice-v3' : 'corona-v2') + '.glb')
  expect(file.length).toBeLessThanOrEqual(750 * 1024)
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(file).buffer, '')
  const fleet = stageFleet(scene, stage)
  const mesh = (name: string) => fleet.root.getObjectByName(name) as InstancedMesh
  function mount(part: string, x: number, y: number) {
    const point = scene.getObjectByName(part)!.getWorldPosition(new Vector3())
    expect(point.distanceTo(new Vector3(x, -y, 0)), part).toBeLessThan(.01)
  }
  function triangles(name: string) {
    const g = mesh(name).geometry
    expect(g.attributes.color.count).toBe(g.attributes.position.count)
    return (g.index?.count ?? g.attributes.position.count) / 3
  }
  return { fleet, mesh, mount, triangles }
}

test('both gate rows have physical ports and the lower crystal has its own socket', async () => {
  const { fleet, mount, triangles } = await library('ice')
  mount('BreakerAxis',0,0)
  mount('CoreAxis',0,0)
  mount('KeelSocket',0,52)
  for (const [i, x] of [-168,-84,0,84,168].entries())
    for (const [j, dx] of [-24,0,24].entries()) mount('Bore' + i + j, x + dx, 30)
  expect(triangles('Breaker') + triangles('SocketBody')).toBeLessThanOrEqual(6000)
  fleet.dispose()
})

test('corona mount offsets, mobile budgets and independently powered wings', async () => {
  const { fleet, mesh, mount, triangles } = await library('corona')
  mount('ScribeBore',0,16)
  mount('FlakVent',0,0)
  for (const side of ['L','R']) {
    const d = side === 'L' ? -1 : 1
    mount('ChordBore'+side, d*36,16)
    mount('EclipseBore'+side, d*92,30)
    mount('Conduit'+side, d*92,42)
  }
  for (const name of ['Scribe','Chord']) expect(triangles(name)+2*triangles('Seal')).toBeLessThanOrEqual(600)
  expect(triangles('Glider')).toBeLessThanOrEqual(600)
  expect(triangles('Relay')+3*triangles('Petal')).toBeLessThanOrEqual(800)
  expect(['WingL','WingR','PowerL','PowerR','Eclipse','SocketBody','SocketBody']
    .reduce((n,k)=>n+triangles(k),0)).toBeLessThanOrEqual(6000)
  const sim = createSim({ levelId:'corona', seed:1, mode: { invincible:true, volley:'lift' }, tuning: { shotDamage:0, lockTicks:99999 } })
  for (const tick of [443,444,2279,2280,9360]) {
    while (sim.snapshot.tick < tick) sim.step(IDLE_INPUT)
    const units = sim.snapshot.entities.filter(e => e.h1)
    for (const side of [-1,1]) {
      const remaining = units.filter(e => e.h1?.side !== side)
      fleet.begin()
      for (const e of remaining) expect(fleet.place(e, tick, 1, remaining)).toBe(true)
      fleet.finish()
      if (tick < 9360) {
        expect(mesh('Seal').count).toBe(2)
        const mat = new Matrix4()
        mesh('Seal').getMatrixAt(0,mat)
        const host = units.find(e=>e.h1?.sealedUntil === (tick < 1000 ? 444 : 2280))!
        expect(mat.elements[12] === host.x).toBe(tick < host.h1!.sealedUntil)
      } else {
        const off = side < 0 ? 'L':'R', live = side < 0 ? 'R':'L'
        expect(mesh('Power'+off).count).toBe(0)
        expect(mesh('Power'+live).count).toBe(1)
        const a = new Color(), b = new Color()
        mesh('Wing'+off).getColorAt(0,a)
        mesh('Wing'+live).getColorAt(0,b)
        expect(a.r).toBeLessThan(b.r)
      }
    }
  }
  fleet.dispose()
})
