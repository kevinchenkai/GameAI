import { FIELD_W, FIELD_H, type SimSnapshot } from '../../src/contract'
export const linear = Array.from({ length: 256 }, (_, i) =>
  i < 11 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4,
)

// Connected components, measured in simulation pixels independent of device pixel ratio.
export function inspect(
  { data, width: w, height: h }: ImageData,
  s: SimSnapshot,
  hit: boolean,
  errors: string[],
  flashes: readonly { x: number; y: number }[] = [],
) {
  const sx = w / FIELD_W,
    sy = h / FIELD_H
  const p = s.player
  const threats = s.entities.filter((e) => e.harmful || e.kind === 'flak')
  const glints = new Map<number, number>()
  const warnings = threats.filter((e) => e.kind === 'flak' && !e.harmful)
  const mask = new Uint8Array(w * h)
  for (let i = 0; i < mask.length; i++) {
    const r = data[i * 4],
      g = data[i * 4 + 1],
      b = data[i * 4 + 2]
    const max = Math.max(r, g, b),
      min = Math.min(r, g, b)
    if (max === r && r >= 141 && b <= g && b <= 0.45 * r && g - b <= 0.75 * (r - b)) {
      // Exclude only the contracting warning stroke itself, not the hollow interior.
      const x = ((i % w) + 0.5) / sx,
        y = (Math.floor(i / w) + 0.5) / sy
      if (hit && Math.min(x, FIELD_W - x, y, FIELD_H - y) < 12) continue
      if (
        !warnings.some((e) => Math.abs(Math.hypot(x - e.x, y - e.y) - (e.radius + 9 * (1 - e.trans))) <= 1.7)
      )
        mask[i] = 1
    }
    if (max >= 230 && min >= 0.8 * max) mask[i] = 2
    if (r >= 244 && g >= 225 && b >= 130 && b <= 180) mask[i] = 3
  }
  const dx = [0, 0, -1, 1],
    dy = [1, -1, 0, 0]
  for (let i = 0; i < mask.length; i++) {
    const color = mask[i]
    if (!color) continue
    let x = 0,
      y = 0
    const list = [i]
    mask[i] = 0
    for (let j = 0; j < list.length; j++) {
      const u = list[j] % w,
        v = Math.floor(list[j] / w)
      x += u + 0.5
      y += v + 0.5
      for (let d = 0; d < 4; d++) {
        const a = u + dx[d],
          b = v + dy[d],
          k = a + w * b
        if (a >= 0 && a < w && b >= 0 && b < h && mask[k] === color) {
          list.push(k)
          mask[k] = 0
        }
      }
    }
    if (color === 3) {
      for (const pixel of list) glints.set(pixel, i)
      continue
    }
    x /= list.length * sx
    y /= list.length * sy
    const size = 2 * Math.sqrt(list.length / (Math.PI * sx * sy))
    if (
      color === 1 &&
      size >= 4 &&
      !(hit && Math.min(x, FIELD_W - x, y, FIELD_H - y) < 20) &&
      !threats.some((e) => e.harmful && Math.hypot(e.x - x, e.y - y) <= e.radius + 6) &&
      !threats.some((e) => {
        // A lock gauge can divide a bullet trail into two components. Only accept pixels
        // inside the actual 3.3 px stroke swept backwards from a moving live bullet.
        if (e.kind !== 'bullet' || !e.harmful) return false
        const dx = e.px - e.x,
          dy = e.py - e.y
        const speed = Math.hypot(dx, dy)
        if (!speed) return false
        const length = Math.hypot(e.x - p.x, e.y - p.y) < 36 ? 8 : 12
        return list.every((pixel) => {
          const u = ((pixel % w) + 0.5) / sx - e.x
          const v = (Math.floor(pixel / w) + 0.5) / sy - e.y
          const along = Math.max(0, Math.min(length, (u * dx + v * dy) / speed))
          return Math.hypot(u - (along * dx) / speed, v - (along * dy) / speed) <= 1.65
        })
      })
    )
      errors.push('orange at ' + Math.round(x) + ',' + Math.round(y))
    const dist = Math.hypot(x - p.x, y - p.y)
    if (color === 2 && size >= 3 && dist > p.coreR + 1 && dist <= 48) {
      // A 1.5 px wide, 15 px radius flash arc can have the same area as a second heart.
      // Require an actual flakSolid this tick and check every pixel, including attached blobs.
      const arc = flashes.some((f) => {
        let extent = 0
        for (const pixel of list) {
          const u = ((pixel % w) + 0.5) / sx
          const v = (Math.floor(pixel / w) + 0.5) / sy
          if (Math.abs(Math.hypot(u - f.x, v - f.y) - 15) > 1) return false
          extent = Math.max(extent, Math.hypot(u - x, v - y))
        }
        return extent >= 3
      })
      if (!arc) errors.push('white at ' + Math.round(x) + ',' + Math.round(y))
    }
  }
  const closeGlints = new Set<number>()
  const near: { id: number; gap: number; ratio: number }[] = []
  const ratios: number[] = [],
    rawRatios: number[] = []
  for (const e of threats) {
    if (!e.harmful || (e.kind !== 'bullet' && e.kind !== 'flak')) continue
    const { x, y, radius: r } = e
    if (x < 1 || y < 1 || x > FIELD_W - 1 || y > FIELD_H - 1) continue
    const glint = glints.get(Math.floor(x * sx) + w * Math.floor(y * sy))
    if (glint === undefined) errors.push('missing bullet centre ' + e.id)
    let sum = 0,
      count = 0,
      outer = 0,
      ring = 0,
      all = 0,
      total = 0
    for (let v = Math.max(0, Math.floor((y - r - 8) * sy)); v < Math.min(h, (y + r + 8) * sy); v++)
      for (let u = Math.max(0, Math.floor((x - r - 8) * sx)); u < Math.min(w, (x + r + 8) * sx); u++) {
        const d = Math.hypot((u + 0.5) / sx - x, (v + 0.5) / sy - y)
        const k = (v * w + u) * 4
        const l = linear[data[k]] * 0.2126 + linear[data[k + 1]] * 0.7152 + linear[data[k + 2]] * 0.0722
        if (d <= r) {
          sum += l
          count++
        }
        if (d >= r + 2 && d <= r + 8) {
          // Other solid discs are foreground too. Retain the unmasked measurement for crowded volleys.
          all += l
          total++
          if (
            !threats.some(
              (o) =>
                o !== e &&
                o.harmful &&
                (o.kind === 'bullet' || o.kind === 'flak') &&
                Math.hypot((u + 0.5) / sx - o.x, (v + 0.5) / sy - o.y) <= o.radius + 1,
            )
          ) {
            outer += l
            ring++
          }
        }
      }
    const ratio = (0.05 + sum / count) / (0.05 + outer / ring)
    if (!(ratio >= 3)) errors.push('contrast ' + e.id + ' ' + ratio.toFixed(2))
    ratios.push(ratio)
    const raw = (0.05 + sum / count) / (0.05 + all / total)
    rawRatios.push(raw)
    const gap = Math.hypot(x - p.x, y - p.y) - p.coreR - r
    if (gap <= 48) {
      // A4c: two nearby rounds must have separate connected highlights.
      if (glint !== undefined) {
        if (closeGlints.has(glint)) errors.push('A4c merged highlights at ' + e.id)
        closeGlints.add(glint)
      }
      near.push({ id: e.id, gap, ratio: raw })
      if (!(raw >= 3)) errors.push('A4b ' + e.id + ' ' + raw.toFixed(3))
    }
  }
  return { ratios, rawRatios, near }
}
