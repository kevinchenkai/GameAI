import { Mesh, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { DEPTH, FieldProjection, HEIGHT, WIDTH } from '../../src/render/projection'
import { dart, drone, gunship } from '../../src/render/ships'

describe('steered camera', () => {
  it.each([true, false])('keeps targets on their simulation coordinates with depth=%s', (layered) => {
    const view = new FieldProjection()
    for (const pan of [-78, 0, 78]) {
      view.setView(layered, pan)
      for (const depth of [...Object.values(DEPTH), 1125, 1400]) {
        for (const [x, y] of [[0, 0], [70, 180], [WIDTH, 0], [0, HEIGHT], [WIDTH, HEIGHT]]) {
          const projected = view.place(new Vector3(), x, y, depth).project(view.camera)
          expect(((1 + projected.x) * WIDTH) / 2).toBeCloseTo(x, 6)
          expect(((1 - projected.y) * HEIGHT) / 2).toBeCloseTo(y, 6)
          expect(Math.abs(projected.z)).toBeLessThan(1)
        }
      }
    }
  })

  it('makes an approaching dock segment grow and move faster near the camera', () => {
    const view = new FieldProjection()
    const edge = (travel: number) =>
      view.track(new Vector3(), 270, travel, DEPTH.below).project(view.camera)
    const speed = (travel: number) => edge(travel).y - edge(travel + 10).y
    expect(edge(300).x).toBeGreaterThan(1.5 * edge(-500).x)
    expect(speed(300)).toBeGreaterThan(2 * speed(-500))
    view.setView(false, 0)
    expect(edge(300).x).toBeLessThan(1.1 * edge(-500).x)
  })
})

describe('enemy hulls', () => {
  it.each([drone, dart, gunship])('merges %s geometry into two render batches', (make) => {
    const model = make()
    expect(model.children).toHaveLength(2)
    for (const mesh of model.children) {
      expect(mesh).toBeInstanceOf(Mesh)
      const geometry = (mesh as Mesh).geometry
      for (const name of ['position', 'normal', 'color']) {
        const attribute = geometry.getAttribute(name)
        expect(attribute.count).toBeGreaterThan(0)
        expect(attribute.array.every(Number.isFinite)).toBe(true)
      }
    }
  })
})
