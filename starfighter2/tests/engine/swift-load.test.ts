import { it, expect } from 'vitest'
import { createSim } from '../../src/sim'
import { Entity } from '../../src/sim/world'
import { canMountSwift } from '../../src/render/range'

it('delays the late Swift swap during a lock, near contacts or rising flak; keeps the final frame stable', () => {
  const s = createSim({ levelId: 'm1b', seed: 1 }).snapshot
  const p = { ...s.player }
  const e = new Entity(1, 'flak', 'plane', p.x, p.y - 140)
  const frame = { ...s, tick: 151, player: p, entities: [e] }
  expect(canMountSwift(frame)).toBe(false)
  e.y -= 100
  expect(canMountSwift(frame)).toBe(true)
  p.lockTotal = 1
  expect(canMountSwift(frame)).toBe(false)
  p.lockTotal = 0
  const dart = new Entity(2, 'dart', 'plane', p.x + 60, p.y)
  dart.harmful = true
  frame.entities.push(dart)
  expect(canMountSwift(frame)).toBe(false)
  p.invuln = 8
  expect(canMountSwift(frame)).toBe(true)
  expect(canMountSwift({ ...frame, status: 'lost' })).toBe(false)
})
