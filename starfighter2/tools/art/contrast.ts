// B0 measures the composited image the player sees, including occlusion by the HUD.
import { FIELD_H, FIELD_W, type SimSnapshot } from '../../src/contract'
import { CATALOG } from '../../src/sim'
import { linear } from './pixels'

export const wingKinds = ['manta', 'pike', 'bastion'] as const
const original = ['drone', 'dart', 'turret', 'mine', 'core'] as const
export const kinds = [...original, ...wingKinds] as const
type Kind = (typeof kinds)[number]
export type Sample = { kind: Kind; id: number; ratio: number; hit: number }

export function quantile(values: number[], p: number) {
  if (!values.length) throw Error('No contrast samples')
  values.sort((a, b) => a - b)
  const k = p * (values.length - 1),
    i = Math.floor(k)
  return values[i] + (k - i) * (values[Math.ceil(k)] - values[i])
}

export function sampleUnits({ data, width, height }: ImageData, s: SimSnapshot) {
  const sx = width / FIELD_W,
    sy = height / FIELD_H
  const result: Sample[] = []
  const reticle = s.player.reticle
  for (const e of s.entities) {
    const kind = kinds.find((k) => k === e.kind)
    if (!kind) continue
    const d = CATALOG.kinds[kind].visualSize
    // No incomplete background rings. Unarmed cores are deliberately dim and hidden by the ship.
    if (Math.min(e.x, e.y, FIELD_W - e.x, FIELD_H - e.y) < d || (kind === 'core' && !e.targetable)) continue
    const masks = s.entities
      .filter((o) => o !== e)
      .map((o) => ({
        x: o.x,
        y: o.y,
        r: CATALOG.kinds[o.kind].visualSize / 2 + 2,
      }))
      .filter((o) => Math.abs(o.x - e.x) < d + o.r && Math.abs(o.y - e.y) < d + o.r)
    const inner: number[] = [],
      ring: number[] = []
    for (let py = Math.floor((e.y - d) * sy); py < Math.ceil((e.y + d) * sy); py++) {
      const y = (py + 0.5) / sy
      for (let px = Math.floor((e.x - d) * sx); px < Math.ceil((e.x + d) * sx); px++) {
        const x = (px + 0.5) / sx
        const r2 = ((x - e.x) ** 2 + (y - e.y) ** 2) / (d * d)
        if (r2 > 1 || (r2 > 0.42 ** 2 && r2 < 0.75 ** 2)) continue
        if (
          r2 >= 0.75 ** 2 &&
          (Math.abs(Math.hypot(x - reticle.x, y - reticle.y) - reticle.r) <= 3 ||
            masks.some((o) => (x - o.x) ** 2 + (y - o.y) ** 2 <= o.r ** 2))
        )
          continue
        const p = 4 * (py * width + px)
        const l = 0.2126 * linear[data[p]] + 0.7152 * linear[data[p + 1]] + 0.0722 * linear[data[p + 2]]
        ;(r2 < 0.75 ** 2 ? inner : ring).push(l)
      }
    }
    if (!ring.length) continue
    const a = quantile(inner, 0.9),
      b = quantile(ring, 0.5)
    result.push({ kind, id: e.id, hit: e.hitFlash, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) })
  }
  return result
}

export function summarize(rows: { id: string; samples: Sample[] }[], models: readonly Kind[] = original) {
  return [true, false].flatMap((depth) =>
    models.map((kind) => {
      const samples = rows
        .filter((row) => row.id.endsWith('-d' + Number(depth)))
        .flatMap((row) => row.samples.filter((s) => s.kind === kind).map((s) => ({ frame: row.id, ...s })))
      const ratios = samples.map((s) => s.ratio)
      const worst = samples.reduce((a, b) => (a.ratio < b.ratio ? a : b))
      return {
        depth,
        kind,
        n: ratios.length,
        p10: quantile(ratios, 0.1),
        median: quantile(ratios, 0.5),
        below3: ratios.filter((n) => n < 3).length,
        worst,
      }
    }),
  )
}

// Include ships and reflected light in the lane so the median represents actual
// play. Sample the 3D canvas before the HUD is composited, at 4 logical px.
export function laneMedian({ data, width, height }: ImageData) {
  const values: number[] = []
  for (let y = 82; y < 560; y += 4) {
    const row = Math.floor((y * height) / FIELD_H) * width
    for (let x = 62; x < 420; x += 4) {
      const i = 4 * (row + Math.floor((x * width) / FIELD_W))
      values.push(linear[data[i]] * 0.2126 + linear[data[i + 1]] * 0.7152 + linear[data[i + 2]] * 0.0722)
    }
  }
  return quantile(values, 0.5)
}
