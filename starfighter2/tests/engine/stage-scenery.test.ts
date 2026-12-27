import { readFileSync } from 'node:fs'
import { Matrix4, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { expect, test } from 'vitest'
import { environment, mirrorCount } from '../../src/h1/scenery'
import { enteringRight, missingLock } from '../../src/h1/feedback'
import { sampleStage } from '../../src/h1/stage-sample'
import { runReplay } from '../../src/sim'
import { LaunchTrace } from '../../src/h1/trials'

async function load(stage: 'ice' | 'corona', quality: string | null = null) {
  const file = readFileSync('src/assets/' + (stage === 'ice' ? 'rift' : 'heliostat') + '-v1.glb')
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(file).buffer, '')
  const model = environment(scene, new Texture(), stage, mirrorCount(quality))
  expect(model.root.children.length).toBe(2)
  const geometry = model.field.geometry
  const triangles = geometry.index!.count/3
  expect(triangles*model.field.count + 2).toBeLessThanOrEqual(4500)
  return { model, geometry, triangles }
}

test('ice repeat fits three strata and no face spans two scrolling speeds', async () => {
  const { model, geometry } = await load('ice')
  expect(model.field.count).toBe(3)
  const p = geometry.attributes.position
  const layers = new Set<number>()
  const parts = new Set<number>()
  for (let i = 0; i < geometry.index!.count; i += 3) {
    const layer = [0,1,2].map(j => {
      const index = geometry.index!.getX(i+j), z = p.getZ(index)
      const speed = z < -60 ? 1 : z >= 60 ? 3 : 2
      return Math.sign(p.getX(index)) * speed
    })
    layers.add(layer[0])
    parts.add(new Set(layer).size)
  }
  expect([...parts]).toEqual([1])
  expect(layers.size).toBe(6)
  model.dispose()
})

test.each([['low',14],['medium',28],['high',48]] as const)(
  'mirrors retain their own angular sectors at %s, including during shutdown', async (quality, count) => {
    const { model, geometry, triangles } = await load('corona', quality)
    expect(triangles).toBeLessThanOrEqual(24)
    expect(model.field.count).toBe(count)
    const matrix = new Matrix4(), point = new Vector3()
    let maxAngle = 0
    for (const tick of [0,3600,7200,9412,9500,9650,9900]) {
      model.update(tick,9475)
      const { drift, release } = model.field.material.uniforms
      expect(release.value > 0).toBe(tick > 9475)
      const cx = drift.value.x + 240, cy = 44 - drift.value.y
      for (let i = 0; i < count; i++) {
        model.field.getMatrixAt(i,matrix)
        const angle = Math.atan2(matrix.elements[13]-cy,matrix.elements[12]-cx)
        for (let j = 0; j < geometry.attributes.position.count; j++) {
          point.fromBufferAttribute(geometry.attributes.position,j).applyMatrix4(matrix)
          const delta = Math.atan2(point.y-cy, point.x-cx) - angle
          maxAngle = Math.max(maxAngle, Math.acos(Math.cos(delta)))
        }
      }
    }
    expect(maxAngle).toBeLessThan(Math.PI / count)
    model.update(9412)
    expect(model.field.material.uniforms.release.value).toBe(0)
    model.dispose()
  })

test('sample ice tape warns at age 16 and hands off at 60, only marks a missing fourth lock', () => {
  const early: number[] = [], gaps: number[] = []
  const check = runReplay(sampleStage('ice').replay, { onStep(sim) {
    const s = sim.snapshot
    for (const e of s.entities) if (e.h1 && enteringRight(e.h1,s.tick)) {
      early.push(s.tick)
      expect(enteringRight({ ...e.h1, origin: 420 },s.tick)).toBe(false)
    }
    const gap = missingLock(s)
    if (gap) {
      expect(gap.hp - gap.locks).toBe(1)
      gaps.push(s.tick)
    }
  } })
  expect(check.ok).toBe(true)
  expect(early).toEqual([3826,8746].flatMap(start => Array.from({length:44},(_,i) => start+i)))
  expect(gaps[0]).toBe(2901)
  expect(gaps).not.toContain(2920)
})

test('high refresh rate at launch never crowds out the first encounter samples', () => {
  const trace = new LaunchTrace()
  for (let i = 0; i < 150; i++) trace.frame(0,0,0,0,0,0)
  trace.frame(118,1,2,3,0,121)
  const { samples, columns } = trace.summary({})
  expect(samples.length).toBe(97)
  expect(samples.at(-1)![columns.indexOf('renderedTick')]).toBe(121)
})

test('an ice anchor beyond the sweep or too late for a fresh dwell cannot request another lock', () => {
  let checked = false
  runReplay(sampleStage('ice').replay, { onStep(sim) {
    if (checked) return
    const s = sim.snapshot, gap = missingLock(s)
    if (!gap) return
    checked = true
    const at = (y: number, x: number, time = 30) => missingLock({
      ...s, entities: [{...gap, x:240, y, py:y-1.5}],
      player:{...s.player,autoFireIn:time,reticle:{x,y:560,r:40}},
    }, sim.tuning)
    expect(at(588,320,9)).toBeDefined()
    expect(at(589.5,320)).toBeUndefined()
    expect(at(580,320,8)).toBeUndefined()
    expect(at(600,240,1)).toBeDefined()
    expect(at(601.5,240)).toBeUndefined()
  }})
  expect(checked).toBe(true)
})
