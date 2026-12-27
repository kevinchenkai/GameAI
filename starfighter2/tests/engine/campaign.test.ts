import { expect, test } from 'vitest'
import { beamOpacity, multiplier } from '../../src/engine/feedback'
import { verifyReplay } from '../../src/engine/session'
import { phases } from '../../src/h1/lighting'
import { sampleStage } from '../../src/h1/stage-sample'
import { LaunchTrace } from '../../src/h1/trials'
import { nextMission } from '../../src/ui/stages'
import { runReplay } from '../../src/sim'

test('campaign advances only from 01 and 02, never from practice or old variants', () => {
  expect(nextMission('m1b')).toBe('ice')
  expect(nextMission('ice')).toBe('corona')
  for (const level of ['corona','m0','m1','stub-gunship-01'] as const) expect(nextMission(level)).toBeUndefined()
})

test('only a real defeat lights the wake, including after seek and on late kills', () => {
  expect(phases(4500)).toMatchObject({middle:1,exit:0})
  expect(phases(8200)).toMatchObject({middle:1,exit:1})
  expect(phases(10350)).toMatchObject({release:0,wake:0})
  expect(phases(9824,9500)).toMatchObject({release:1,wake:0})
  expect(phases(10350,9500)).toMatchObject({release:1,wake:1})
  expect(phases(10350,10300).wake).toBe(0)
  expect(phases(10500,9500,true)).toEqual(phases(0))
})

test('the ice multiplier keeps one row throughout the last pair of locks', () => {
  const samples = new Set<number>()
  const tape = sampleStage('ice').replay
  expect(verifyReplay(tape, 'campaign').inputs).toHaveLength(10800)
  expect(() => verifyReplay({...tape, hashes:[]}, 'campaign')).toThrow()
  runReplay(tape, {onStep(sim) {
    const p = sim.snapshot.player
    if (p.lockTotal < 2) return
    const {x,y,r} = p.reticle
    const box = multiplier(x,y,r,true)
    expect(box.y - y).toBe(32)
    expect(box.x - 14).toBeGreaterThanOrEqual(0)
    expect(box.x + 14).toBeLessThanOrEqual(480)
    samples.add(p.lockTotal)
  }})
  expect([...samples].sort()).toEqual([2,3,4])
  expect(multiplier(110,140,40,false).y).toBe(140)
})

test('only live rounds lower the intensity of salvo beams', () => {
  let checked = false
  runReplay(sampleStage('corona').replay, {onStep(sim) {
    if (checked) return
    const e = sim.snapshot.entities.find(e => e.kind === 'bullet' && e.harmful)
    if (!e) return
    checked = true
    const b = {...e,px:110,py:0,x:0,y:0}
    expect(beamOpacity([b],0,0,0)).toBe(1)
    expect(beamOpacity([b],0,0,1)).toBeCloseTo(.3)
    expect(beamOpacity([b],0,0,.5)).toBeGreaterThan(.3)
    expect(beamOpacity([{...b,harmful:false}],0,0,1)).toBe(1)
  }})
  expect(checked).toBe(true)
})

test('launch trace reserves the late window without sampling the whole run', () => {
  const trace = new LaunchTrace()
  for (let i=0; i<10800; i++) trace.frame(i,1,2,3,4,i+1)
  const ticks = trace.summary({}).samples.map(x => x[0])
  expect(ticks).toHaveLength(31+17+141)
  expect(ticks.slice(-141)).toEqual(Array.from({length:141},(_,i)=>480+i))
})
