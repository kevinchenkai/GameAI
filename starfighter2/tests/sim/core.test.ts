import { describe, expect, it } from 'vitest'
import { IDLE_INPUT, type InputIntent } from '../../src/contract'
import { dcos, dsin } from '../../src/sim/core/math'
import { Rng } from '../../src/sim/core/rng'
import { decodeInputs, encodeInputs, normalizeInput } from '../../src/sim'

describe('deterministic math', () => {
  it('dsin/dcos match Math.sin/cos to 1e-13 over several turns', () => {
    for (let a = -20; a <= 20; a += 0.0137) {
      expect(Math.abs(dsin(a) - Math.sin(a))).toBeLessThan(1e-13)
      expect(Math.abs(dcos(a) - Math.cos(a))).toBeLessThan(1e-13)
    }
  })
})

describe('rng', () => {
  it('same seed → same sequence; values in [0,1)', () => {
    const a = new Rng(42), b = new Rng(42), c = new Rng(43)
    const sa = Array.from({ length: 100 }, () => a.next())
    const sb = Array.from({ length: 100 }, () => b.next())
    const sc = Array.from({ length: 100 }, () => c.next())
    expect(sa).toEqual(sb)
    expect(sa).not.toEqual(sc)
    expect(sa.every(v => v >= 0 && v < 1)).toBe(true)
  })
})

describe('input normalization & codec', () => {
  it('rounds, clamps and filters illegal values', () => {
    const n = normalizeInput({ dragDx: 3.6, dragDy: -0.4, axisX: 5 as never, axisY: -2 as never, pointerDown: 1 as never, fire: 'tap' as never })
    expect(n).toEqual({ dragDx: 4, dragDy: 0, axisX: 1, axisY: -1, pointerDown: false, fire: null })
    expect(Object.is(n.dragDy, -0)).toBe(false)
  })

  it('round-trips every flag combination and run lengths', () => {
    const inputs: InputIntent[] = []
    const fires = [null, 'lift', 'mouse', 'key'] as const
    for (const fire of fires) for (const ax of [-1, 0, 1] as const) for (const pd of [false, true]) {
      inputs.push({ dragDx: -1234, dragDy: 77, axisX: ax, axisY: (-ax) as -1 | 0 | 1, pointerDown: pd, fire })
    }
    for (let i = 0; i < 50; i++) inputs.push(IDLE_INPUT)
    inputs.push({ ...IDLE_INPUT, dragDx: 1 << 20 })
    const text = encodeInputs(inputs)
    expect(text.startsWith('v1:')).toBe(true)
    expect(decodeInputs(text)).toEqual(inputs.map(normalizeInput))
    expect(decodeInputs('v1:')).toEqual([])
    expect(() => decodeInputs('v2:1.0.0.0')).toThrow()
  })
})
