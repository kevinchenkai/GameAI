import type { InputIntent, ManualFire } from '../contract'

const LIMIT = 1 << 20

function toInt(v: number) {
  if (!Number.isFinite(v)) return 0
  const r = Math.round(v)
  return (r > LIMIT ? LIMIT : r < -LIMIT ? -LIMIT : r) || 0
}

function toAxis(v: number): -1 | 0 | 1 {
  return v > 0 ? 1 : v < 0 ? -1 : 0
}

function toFire(v: unknown): ManualFire | null {
  return v === 'lift' || v === 'mouse' || v === 'key' ? v : null
}

/** 模拟端与回放编码共用的规范化：保证录制值与实际生效值逐位一致。 */
export function normalizeInput(i: InputIntent): InputIntent {
  return {
    dragDx: toInt(i.dragDx),
    dragDy: toInt(i.dragDy),
    axisX: toAxis(i.axisX),
    axisY: toAxis(i.axisY),
    pointerDown: i.pointerDown === true,
    fire: toFire(i.fire),
  }
}
