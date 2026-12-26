import { Vector3 } from 'three'
import { afterEach, expect, it, vi } from 'vitest'
import { DRAG_UNIT, FIELD_H, FIELD_W, type SimEvent } from '../../src/contract'
import { Controls } from '../../src/input/controls'
import { Departures, measureBleed, NO_BLEED, unfold } from '../../src/render/bleed'
import { DEPTH, FieldProjection } from '../../src/render/projection'
import { createSim, decodeInputs } from '../../src/sim'
import { idleBot } from '../../tools/sim/bots'
import { runBot } from '../../tools/sim/common'

afterEach(() => {
  vi.unstubAllGlobals()
})
const tall = { left: 12, top: 140, right: 12, bottom: 206 }
const box = (left: number, top: number, width: number, height: number) => ({
  left, top, width, height, right: left + width, bottom: top + height,
})
const canvasIn = (outer: object, inner?: object) =>
  ({
    getBoundingClientRect: () => outer,
    closest: () => inner && { getBoundingClientRect: () => inner },
  }) as unknown as HTMLElement

it('measures the extra space in field units and ignores rounding', () => {
  expect(measureBleed(canvasIn(box(0, 0, 375, 817)))).toBe(NO_BLEED)
  expect(measureBleed(canvasIn(box(10, 60, 355.2, 532.6), box(10, 60, 355, 532.5)))).toBe(NO_BLEED)
  const b = measureBleed(canvasIn(box(0, 0, 375, 817), box(0, 109.5, 375, 562.5)))
  expect(b.left).toBe(0)
  expect(b.top).toBeCloseTo(140.16)
  expect(b.bottom).toBeCloseTo(185.6)
})

it('keeps the plain projection exact and every field point in place in a taller view', () => {
  const p = new FieldProjection()
  for (const layered of [true, false]) {
    p.setBleed(NO_BLEED)
    p.setView(layered, 30)
    expect(p.view.projectionMatrix.elements).toEqual(p.camera.projectionMatrix.elements)
    expect(p.view.matrixWorld.elements).toEqual(p.camera.matrixWorld.elements)
    p.setBleed(tall)
    const w = FIELD_W + tall.left + tall.right,
      h = FIELD_H + tall.top + tall.bottom
    expect(p.frame.toArray()).toEqual([-tall.left, -tall.top, w, h])
    for (const depth of [DEPTH.plane, DEPTH.below])
      for (const [x, y] of [[0, 0], [480, 720], [240, 350], [60, 900], [400, -130]]) {
        const q = p.place(new Vector3(), x, y, depth).project(p.view)
        expect(((q.x + 1) / 2) * w - tall.left).toBeCloseTo(x, 3)
        expect(((1 - q.y) / 2) * h - tall.top).toBeCloseTo(y, 3)
      }
  }
})

it('scales a drag by the field, not by the larger touch surface', () => {
  vi.stubGlobal('window', new EventTarget())
  const surface = Object.assign(new EventTarget(), {
    setPointerCapture: vi.fn(),
    getBoundingClientRect: () => box(0, 0, 402, 874),
  })
  const field = { getBoundingClientRect: () => box(21, 100, 360, 540) }
  const controls = new Controls()
  controls.bind(surface as unknown as HTMLElement, () => true, field as unknown as HTMLElement)
  const send = (name: string, clientX: number, clientY: number) =>
    surface.dispatchEvent(
      Object.assign(new Event(name), { pointerId: 1, isPrimary: true, button: 0, clientX, clientY, pointerType: 'touch' }),
    )
  send('pointerdown', 200, 800)
  send('pointermove', 236, 773)
  const input = controls.read()
  expect(input.dragDx).toBe(48 * DRAG_UNIT)
  expect(input.dragDy).toBe(-36 * DRAG_UNIT)
})

it('carries units that left the field out of sight without touching the simulation', () => {
  const { replay } = runBot(idleBot, { seed: 1, levelId: 'm1b' })
  const fly = (bleed: typeof tall) => {
    const sim = createSim(replay.init),
      departures = new Departures(),
      path = new Map<number, number[]>()
    const events: SimEvent[] = []
    for (const input of decodeInputs(replay.inputs)) {
      const before = structuredClone(sim.snapshot.entities)
      sim.step(input)
      events.length = 0
      sim.drainEvents(events)
      departures.advance(sim.snapshot, events, bleed)
      for (const e of departures.items) {
        expect(e.harmful || e.targetable).toBe(false)
        const track = path.get(e.id) ?? [before.find((o) => o.id === e.id)!.y]
        track.push(e.y)
        path.set(e.id, track)
      }
    }
    return path
  }
  expect(fly(NO_BLEED).size).toBe(0)
  const path = fly(tall)
  expect(path.size).toBeGreaterThan(3)
  for (const track of path.values()) {
    const steps = track.slice(1).map((y, i) => y - track[i])
    for (const step of steps) expect(step).toBeCloseTo(steps[0], 5)
    expect(track.at(-1)! + steps[0]).toBeGreaterThan(FIELD_H + tall.bottom)
  }
})

it('unfolds deck units between their entry point and the field', () => {
  expect(unfold(-20)).toBeLessThan(0.1)
  expect(unfold(0)).toBeGreaterThan(0.5)
  expect(unfold(12)).toBe(1)
})

it('keeps the right-hand socket until its retreating ship clears a 390 × 520 viewport', () => {
  const fieldWidth = (520 - 120) * 2 / 3
  const bleed = measureBleed(canvasIn(box(0, 0, 390, 520), box((390 - fieldWidth) / 2, 49, fieldWidth, 400)))
  const departures = new Departures()
  const sim = createSim({
    seed: 1, levelId: 'm1b', mode: { volley: 'lift', invincible: true }, tuning: { shotDamage: 0 },
  })
  const events: SimEvent[] = []
  let beyond = 0
  for (let tick = 1; tick <= 5650; tick++) {
    sim.step({ axisX: 0, axisY: 0, dragDx: 0, dragDy: 0, pointerDown: false, fire: null })
    events.length = 0
    sim.drainEvents(events)
    departures.advance(sim.snapshot, events, bleed)
    if (tick < 5500) continue
    const ship = departures.items.find((e) => e.kind === 'gunship')
    const socket = departures.items.find((e) => e.kind === 'core')
    if (!ship) {
      expect(socket).toBeUndefined()
      continue
    }
    expect(socket?.parent).toBe(ship.id)
    expect(socket!.x - ship.x).toBeCloseTo(80)
    if (socket!.x > FIELD_W + bleed.right + 90) beyond++
  }
  expect(beyond).toBeGreaterThan(0)
  expect(departures.items.some((e) => e.kind === 'gunship')).toBe(false)
})
