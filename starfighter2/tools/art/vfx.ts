// These readbacks are only linked by the screenshot harness.
import { SRGBColorSpace, WebGLRenderTarget } from 'three'
import type { createRange } from '../../src/render/range'
import { FIELD_W as W, FIELD_H as H, type SimSnapshot } from '../../src/contract'

type Inspection = ReturnType<typeof createRange>['inspection']
const screen = document.createElement('canvas')
screen.width = W
screen.height = H
const ctx = screen.getContext('2d', { willReadFrequently: true })!
const target = new WebGLRenderTarget(W, H, { colorSpace: SRGBColorSpace })
const pixels = new Uint8Array(W * H * 4)
export function isolate(
  hud: HTMLCanvasElement,
  { fx, renderer, camera }: Inspection,
  s: SimSnapshot,
  errors: string[],
) {
  if (!fx) return
  // Read the transient passes without HUD, hazard indicators or live meshes.
  const world = fx.root.children.some((child) => child.visible)
  if (world) {
    const prev = renderer.getRenderTarget()
    try {
      renderer.setRenderTarget(target)
      renderer.render(fx.root, camera)
      renderer.readRenderTargetPixels(target, 0, 0, W, H, pixels)
    } finally {
      renderer.setRenderTarget(prev)
    }
  }
  ctx.clearRect(0, 0, W, H)
  ctx.drawImage(hud, 0, 0, W, H)
  const { data } = ctx.getImageData(0, 0, W, H)
  let peak = 0,
    warm = 0,
    white = 0
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4,
        k = ((H - y - 1) * W + x) * 4
      const a = data[i + 3] / 255,
        b = world ? pixels[k + 3] / 255 : 0
      if (!a && !b) continue
      if ((x + 0.5 - s.player.x) ** 2 + (y + 0.5 - s.player.y) ** 2 <= 576)
        peak = Math.max(peak, a + b * (1 - a))
      // Check each pass separately to catch false signals even when covered.
      for (let pass = 0; pass < 2; pass++) {
        const alpha = pass ? b : a
        if (alpha < 0.08) continue
        const buf = pass ? pixels : data,
          j = pass ? k : i
        const r = buf[j],
          g = buf[j + 1],
          blue = buf[j + 2]
        if (r > 153 && g <= r && g > blue && r - blue > 0.35 * r && g - blue >= 0.25 * (r - blue)) warm++
        if (Math.min(r, g, blue) > 230) white++
      }
    }
  if (warm) errors.push('V7 warm ' + warm)
  if (white) errors.push('V6 white ' + white)
  if (peak > 0.35) errors.push('V9 alpha ' + peak.toFixed(2))
  return { peak, warm, white }
}

export function markerSamples(hud: HTMLCanvasElement, s: SimSnapshot) {
  const ctx = hud.getContext('2d')!
  const sx = hud.width / W,
    sy = hud.height / H
  return s.entities
    .filter((e) => e.targetable && (e.kind === 'core' || e.locks >= e.hp))
    .map((e) => {
      const x = Math.floor((e.x - 36) * sx),
        y = Math.floor((e.y - 36) * sy)
      const before = ctx.getImageData(x, y, Math.ceil(72 * sx), Math.ceil(72 * sy))
      return () => {
        const final = ctx.getImageData(x, y, before.width, before.height)
        let seen = 0,
          total = 0,
          covered = false
        for (let j = 0; j < before.width * before.height; j++) {
          const i = j * 4
          const dx = (x + (j % before.width) + 0.5) / sx - e.x,
            dy = (y + Math.floor(j / before.width) + 0.5) / sy - e.y
          const dist = Math.hypot(dx, dy),
            r = e.kind === 'mine' ? 15 : e.kind === 'core' ? 24 : 21
          const unchanged =
            Math.abs(before.data[i] - final.data[i]) +
              Math.abs(before.data[i + 1] - final.data[i + 1]) +
              Math.abs(before.data[i + 2] - final.data[i + 2]) <
            48
          if (e.kind === 'core' && Math.abs(dx) < 0.7 && Math.abs(dy) < 0.7 && !unchanged) covered = true
          if (before.data[i + 3] < 180) continue
          const core = e.kind === 'core'
          const step = core ? 18 : e.kind === 'turret' ? 19 : 11
          const turret = e.kind === 'turret'
          const bracket =
            turret &&
            ((Math.abs(dy + 19) < 1.7 && Math.abs(dx) >= 13 && Math.abs(dx) <= 21) ||
              (Math.abs(Math.abs(dx) - 21) < 1.7 && dy >= -19 && dy <= -12))
          const tick =
            !turret &&
            e.locks >= e.hp &&
            Math.abs(dy) < (core ? 2 : 1.5) &&
            Math.abs(dx) >= r - 4 &&
            Math.abs(dx) <= r + (core ? 8 : 4)
          if (
            tick ||
            bracket ||
            (Math.abs(dist - r) < 1.25 && (!turret || dy <= -10)) ||
            (Math.abs(dy + (core || turret ? 1 : -1) * (r + 7)) < (step > 11 ? 2.5 : 1.5) &&
              Math.abs(dx) < (e.hp * step) / 2)
          ) {
            total++
            if (unchanged) seen++
          }
        }
        return {
          id: e.id,
          core: e.kind === 'core',
          lethal: e.locks >= e.hp,
          visible: total ? seen / total : 1,
          covered,
        }
      }
    })
}

// Compare adjacent captured ticks only. A skipped interval cannot establish a flash.
export function flashMeter() {
  let previous: Uint8Array | undefined,
    last = 0
  const hits: number[] = []
  return ({ data, width, height }: ImageData, tick: number) => {
    const length = Math.ceil(width / 3) * Math.ceil(height / 3)
    const frame = previous ?? new Uint8Array(length)
    let n = 0,
      changes = 0
    for (let y = 0; y < height; y += 3)
      for (let x = 0; x < width; x += 3) {
        const i = (y * width + x) * 4
        const luma = (54 * data[i] + 183 * data[i + 1] + 19 * data[i + 2]) >> 8
        if (Math.abs(frame[n] - luma) >= 64) changes++
        frame[n++] = luma
      }
    const share = previous && last + 1 === tick ? changes / n : 0
    last = tick
    previous = frame
    if (share > 0.1) hits.push(tick)
    while (hits.length && hits[0] <= tick - 60) hits.shift()
    return { share, count: hits.length }
  }
}

// Evaluate the live disk and its solid border on the final composite during a turret crossing.
// Leave a subpixel margin at anti-aliased boundaries. The trail may cross the rim.
export function crossingVisibility(frame: ImageData, s: SimSnapshot) {
  const sx = frame.width / W,
    sy = frame.height / H
  const ratios: number[] = []
  for (const e of s.entities) {
    if (
      e.kind !== 'flak' ||
      !e.harmful ||
      !s.entities.some(
        (t) =>
          t.kind === 'turret' && t.targetable && t.locks >= t.hp && Math.hypot(t.x - e.x, t.y - e.y) < 45,
      )
    )
      continue
    let total = 0,
      seen = 0
    const r = e.radius
    for (
      let y = Math.max(0, Math.floor((e.y - r - 2) * sy));
      y < Math.min(frame.height, (e.y + r + 2) * sy);
      y++
    )
      for (
        let x = Math.max(0, Math.floor((e.x - r - 2) * sx));
        x < Math.min(frame.width, (e.x + r + 2) * sx);
        x++
      ) {
        const d = Math.hypot((x + 0.5) / sx - e.x, (y + 0.5) / sy - e.y) - r
        if (d > 1.65 || (d > -0.35 && d < 1.05)) continue
        const i = (y * frame.width + x) * 4,
          R = frame.data[i],
          G = frame.data[i + 1],
          B = frame.data[i + 2]
        total++
        if (
          d < 0
            ? R > 165 && R > B + 35 && G > 40
            : (R < 90 && G < 90 && B < 110) || (R > G * 1.5 && R > B * 1.6)
        )
          seen++
      }
    if (total) ratios.push(seen / total)
  }
  return ratios
}
