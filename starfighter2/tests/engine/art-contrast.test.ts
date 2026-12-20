import { test, expect } from 'vitest'
import { inspect } from '../../tools/art/pixels'
import { createSim } from '../../src/sim'
import { FIELD_W, FIELD_H, IDLE_INPUT } from '../../src/contract'

function sample(gap: number, separation: number, merged = false) {
  const sim = createSim({ levelId: 'm0', seed: 1, tuning: { hullMax: 10 } })
  for (let i = 0; i < 1300; i++) sim.step(IDLE_INPUT)
  const s = sim.snapshot
  const flak = s.entities.find((e) => e.kind === 'flak' && e.harmful)!
  const x = 100.5,
    y = 100.5,
    radius = 6
  const entities = [x, x + separation].map((cx, id) => ({ ...flak, id, x: cx, y, radius }))
  const player = { ...s.player, x: x - gap - radius - s.player.coreR, y }
  const data = new Uint8ClampedArray(FIELD_W * FIELD_H * 4)
  for (let v = 80; v < 120; v++)
    for (let u = 80; u < 140; u++) {
      const centre = entities.some((e) => u + 0.5 === e.x && v + 0.5 === y)
      const bridge = merged && v + 0.5 === y && u + 0.5 > x && u + 0.5 < x + separation
      const disc = entities.some((e) => Math.hypot(u + 0.5 - e.x, v + 0.5 - y) <= radius)
      data.set(
        centre || bridge ? [255, 250, 166, 255] : disc ? [255, 207, 106, 255] : [100, 100, 120, 255],
        (v * FIELD_W + u) * 4,
      )
    }
  const errors: string[] = []
  const result = inspect(
    { width: FIELD_W, height: FIELD_H, data, colorSpace: 'srgb' } as ImageData,
    { ...s, entities, player },
    false,
    errors,
  )
  return { ...result, errors }
}
test('strict contrast includes neighbours at exactly 48 px of edge clearance', () => {
  const near = sample(48, 10)
  expect(near.ratios[0]).toBeGreaterThan(3)
  expect(near.rawRatios[0]).toBeLessThan(3)
  expect(near.errors).toEqual([expect.stringContaining('A4b')])
  expect(sample(48.01, 10).errors).toEqual([])
})
test('two overlapping close rounds must each retain a separate highlight', () => {
  expect(sample(10, 3).errors).toEqual([])
  expect(sample(10, 3, true).errors).toEqual([expect.stringContaining('A4c')])
})

test('only a thin arc at the exact flak transition is exempt from the second-heart warning', () => {
  const snapshot = createSim({ levelId: 'm0', seed: 1 }).snapshot
  const data = new Uint8ClampedArray(FIELD_W * FIELD_H * 4)
  const image = { width: FIELD_W, height: FIELD_H, data, colorSpace: 'srgb' } as ImageData
  const flash = { x: 140.5, y: 100.5 }
  const player = { ...snapshot.player, x: 100.5, y: 100.5 }
  function warnings(fresh: boolean) {
    const errors: string[] = []
    inspect(image, { ...snapshot, player, entities: [] }, false, errors, fresh ? [flash] : [])
    return errors
  }
  const white = (x: number, y: number) => data.fill(255, (y * FIELD_W + x) * 4, (y * FIELD_W + x + 1) * 4)
  for (let y = 96; y <= 104; y++) white(125, y)
  expect(warnings(false)).toEqual([expect.stringContaining('white at')])
  expect(warnings(true)).toEqual([])
  for (let y = 98; y <= 102; y++) {
    for (let x = 123; x <= 127; x++) white(x, y)
  }
  expect(warnings(true)).toEqual([expect.stringContaining('white at')])
})

test('a separate patch of orange must follow the live bullet trail, not just be nearby', () => {
  const sim = createSim({ levelId: 'm0', seed: 1 })
  for (let i = 0; i < 764; i++) sim.step(IDLE_INPUT)
  const s = sim.snapshot
  const bullet = s.entities.find((e) => e.kind === 'bullet')!
  const width = FIELD_W * 2,
    height = FIELD_H * 2
  const data = new Uint8ClampedArray(width * height * 4)
  for (let dx = 19; dx <= 26; dx++) {
    for (let dy = -3; dy <= 3; dy++) {
      if (dx === 26 && Math.abs(dy) === 3) continue
      data.set([238, 73, 22, 255], ((200 + dy) * width + 200 + dx) * 4)
    }
  }
  function warnings(direction: number) {
    const e = { ...bullet, x: 100.25, y: 100.25, px: 100.25 + direction, py: 100.25, radius: 5 }
    const errors: string[] = []
    inspect({ width, height, data } as ImageData, { ...s, entities: [e] }, false, errors)
    return errors.filter((v) => v.startsWith('orange at'))
  }
  expect(warnings(1)).toHaveLength(0)
  expect(warnings(-1)).toHaveLength(1)
  expect(warnings(0)).toHaveLength(1)
})
