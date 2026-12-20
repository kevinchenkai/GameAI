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
