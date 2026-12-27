import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { InstancedMesh } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { dockPhase, dockVictory, prepareDock } from '../../src/render/dock'
import { stageFleet } from '../../src/h1/ice-fleet'
import { signals } from '../../src/h1/signals'
import { layerSound } from '../../src/audio/layers'
import { burstDelay, type Kill } from '../../src/engine/vfx'

const kill: Kill = { t:'kill', kind:'gunship', tick:9845, id:2, by:'lock', x:240, y:150, score:1000, mult:4 }
async function source(name: string) {
  const bytes = readFileSync('src/assets/'+name+'.glb')
  return (await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')).scene
}

test('dock progression and exit require the actual late kill, including after a seek', () => {
  expect(dockVictory('m1b', [{ ...kill, tick: 710 }, { ...kill, kind:'drone' }])).toBeUndefined()
  expect(dockVictory('m1b', [{...kill, t:'despawn', reason:'offscreen'}])).toBeUndefined()
  const at = dockVictory('m1b', [{...kill, tick:710},kill])
  expect(at).toBe(9845)
  expect(dockPhase('m1b',5400)).toMatchObject({ breach:1, dawn:0, release:0 })
  expect(dockPhase('m1b',10350)).toMatchObject({ dawn:1, release:0 })
  expect(dockPhase('m1b',10350,at).release).toBe(1)
  expect(dockPhase('m1b',10350,at,true).spread).toBe(0)
  expect(dockPhase('m0',3600).spread).toBe(0)
})

test('the dock workshop contains three vertex painted single draws', async () => {
  const {root,crown} = prepareDock(await source('dock-v1'))
  expect(root.children.map(p=>p.name)).toEqual(['Cradle','Derelict'])
  let triangles = 0
  for (const part of [root.children[0],root.children[1],crown]) {
    const g = (part as typeof crown).geometry
    expect(g.attributes.color.count).toBe(g.attributes.position.count)
    triangles += g.index!.count/3
  }
  expect(triangles).toBeLessThanOrEqual(2000)
})

test.each(['ice','corona'] as const)('%s retains an unpowered hull until impact and clears every piece', async stage => {
  const fleet = stageFleet(await source(stage==='ice'?'ice-v3':'corona-v2'),stage)
  const count = (name: string) => (fleet.root.getObjectByName(name) as InstancedMesh).count
  const render = (age: number, low=false) => {
    fleet.begin()
    fleet.shatter(kill,kill.tick+age,low)
    fleet.finish()
    return count('Shards')
  }
  fleet.begin()
  expect(fleet.exhibit(stage==='ice'?'breaker':'eclipse', .72, 18, .9, -.4)).toBe(true)
  expect(count('SocketBody')).toBe(stage==='ice'?1:2)
  fleet.begin()
  expect(fleet.root.position.length()).toBe(0)
  expect(fleet.root.scale.toArray()).toEqual([1,1,1])
  expect(fleet.root.quaternion.w).toBe(1)
  expect(render(burstDelay(kill)-1)).toBe(0)
  expect(count(stage==='ice'?'Breaker':'Eclipse')).toBe(1)
  expect(count('SocketBody')).toBe(0)
  if (stage==='corona') expect(count('PowerL')+count('PowerR')).toBe(0)
  expect(render(20)).toBe(18)
  expect(render(20,true)).toBe(6)
  expect(render(100)).toBe(0)
  expect(render(20)).toBe(18)
  fleet.dispose()
  const cues=signals()
  cues.advance([kill])
  expect(cues.defeated).toBe(kill)
  cues.clear()
  expect(cues.defeated).toBeUndefined()
})

test.each(['dockAir','riftAir','mirrorAir'])('%s is bounded, continuous and quiet', cue => {
  const samples=layerSound(cue,16000)
  expect(samples.length).toBeGreaterThanOrEqual(64000)
  expect(Math.abs(samples[0]-samples[samples.length-1])).toBeLessThan(.015)
  const rms = Math.sqrt(samples.reduce((a,b)=>a+b*b,0)/samples.length)
  expect(rms).toBeGreaterThan(.005)
  expect(rms).toBeLessThan(.014)
  expect(samples.reduce((a,b)=>Math.max(a,Math.abs(b)),0)).toBeLessThan(.08)
})
