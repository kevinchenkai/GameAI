import { describe, expect, it, vi } from 'vitest'
import { Vector3 } from 'three'
import { StepClock } from '../../src/engine/clock'
import { FieldProjection, DEPTH } from '../../src/render/projection'
import { Controls } from '../../src/input/controls'

describe('screen-space targeting', () => {
  const projection = new FieldProjection()
  it.each([...Object.values(DEPTH), 1125, 1300])('preserves the reticle at depth %d', (depth) => {
    for (const x of [0, 70, 240, 480])
      for (const y of [0, 360, 720]) {
        const point = projection.place(new Vector3(), x, y, depth).project(projection.camera)
        expect((point.x + 1) * 240).toBeCloseTo(x, 6)
        expect((1 - point.y) * 360).toBeCloseTo(y, 6)
        expect(Math.abs(point.z)).toBeLessThan(1)
      }
  })
})

describe('step clock', () => {
  it.each([30, 60, 120])('advances 60 ticks per second at %d Hz', (hz) => {
    const clock = new StepClock()
    const step = vi.fn()
    for (let i = 0; i <= hz; i++) {
      clock.advance((1000 * i) / hz, step)
      expect(step).toHaveBeenCalledTimes(Math.floor((60 * i) / hz))
    }
  })
  it('caps catchup and discards background time', () => {
    const clock = new StepClock()
    const step = vi.fn()
    clock.advance(0, step)
    clock.advance(900, step)
    clock.reset()
    clock.advance(20000, step)
    expect(step).toHaveBeenCalledTimes(6)
  })
})

it('consumes drags once and separates lift, system cancellation and lost capture', () => {
  vi.stubGlobal('window', new EventTarget())
  const field = Object.assign(new EventTarget(), {
    setPointerCapture: vi.fn(),
    getBoundingClientRect: () => ({ width: 240, height: 360 }),
  })
  const controls = new Controls()
  const unbind = controls.bind(field as unknown as HTMLElement, () => true)
  const send = (name: string, x: number) =>
    field.dispatchEvent(
      Object.assign(new Event(name), {
        pointerId: 1,
        isPrimary: true,
        button: 0,
        clientX: x,
        clientY: 10,
        pointerType: 'touch',
      }),
    )
  try {
    send('pointerdown', 100)
    expect(controls.read()).toMatchObject({ dragDx: 0, pointerDown: true })
    send('pointermove', 110)
    send('pointerup', 120)
    send('lostpointercapture', 120)
    expect(controls.read()).toMatchObject({ dragDx: 640, fire: 'lift', pointerDown: false })
    expect(controls.read()).toMatchObject({ dragDx: 0, fire: null })
    for (const cancel of ['pointercancel', 'lostpointercapture']) {
      send('pointerdown', 30)
      send(cancel, 30)
      send('pointerup', 30)
      expect(controls.read()).toMatchObject({ pointerDown: false, fire: null })
    }
  } finally {
    unbind()
    vi.unstubAllGlobals()
  }
})
