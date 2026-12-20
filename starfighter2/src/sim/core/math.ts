// 确定性数学。只用 + - * / 与 floor/round/sqrt/abs（IEEE 754 精确舍入），
// 不调用 Math.sin/cos/atan2/pow/exp：这些在 V8 与 JavaScriptCore 之间不保证逐位一致。

export const PI = 3.141592653589793
export const TWO_PI = PI * 2
export const HALF_PI = PI / 2
export const DEG = PI / 180

function sinPoly(x: number) {
  const x2 = x * x
  return x * (1 - x2 / 6 * (1 - x2 / 20 * (1 - x2 / 42 * (1 - x2 / 72 * (1 - x2 / 110 * (1 - x2 / 156))))))
}

function cosPoly(x: number) {
  const x2 = x * x
  return 1 - x2 / 2 * (1 - x2 / 12 * (1 - x2 / 30 * (1 - x2 / 56 * (1 - x2 / 90 * (1 - x2 / 132 * (1 - x2 / 182))))))
}

/** 确定性 sin，误差 < 1e-15（|a| 不大时）。 */
export function dsin(a: number) {
  const q = Math.round(a / HALF_PI)
  const r = a - q * HALF_PI
  switch (((q % 4) + 4) % 4) {
    case 0: return sinPoly(r)
    case 1: return cosPoly(r)
    case 2: return -sinPoly(r)
    default: return -cosPoly(r)
  }
}

export function dcos(a: number) {
  return dsin(a + HALF_PI)
}

export function clamp(v: number, lo: number, hi: number) {
  return v < lo ? lo : v > hi ? hi : v
}

export function dist2(ax: number, ay: number, bx: number, by: number) {
  const dx = ax - bx, dy = ay - by
  return dx * dx + dy * dy
}
