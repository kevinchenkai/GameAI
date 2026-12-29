import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { arsenal, layerRate, mixLayer } from '../../src/audio/arsenal'
import { synthesize } from '../../src/audio/effects'

it.each([
  ['cannon', 'pulse', 0.14],
  ['launch', 'boost', 0.89],
  ['volley', 'salvo', 0.51],
  ['shipBurst', 'breach', 1.15],
] as const)('mixes %s into one bounded mono voice with an immediate attack', (cue, file, duration) => {
  const base = synthesize(cue, layerRate)
  const { attack, body } = arsenal[cue]
  const bytes = readFileSync('src/audio/' + file + '.wav')
  const out = mixLayer(base, bytes, attack, body)
  expect(out).not.toBe(base)
  expect(out.length / layerRate).toBeCloseTo(duration, 3)
  expect(out.every(x => Math.abs(x) <= 0.95)).toBe(true)
  expect(out.slice(0, layerRate * 0.01).some(x => Math.abs(x) > 0.01)).toBe(true)
  expect(out.some((x, i) => Math.abs(x - (base[i] ?? 0) * attack) > body * 0.8)).toBe(true)
  expect(mixLayer(base, bytes.subarray(0, -2), attack, body)).toBe(base)
})
