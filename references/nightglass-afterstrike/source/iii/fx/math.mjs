import * as T from 'three'
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export const up = V(0, 1, 0),
  right = V(1),
  front = V(0, 0, 1),
  tau = Math.PI * 2,
  rad = Math.PI / 180
export const sat = (x) => Math.min(1, Math.max(0, x)),
  lerp = (a, b, t) => a + (b - a) * t
export const ramp = (a, b, x) => sat((x - a) / (b - a))
export function smooth(a, b, x) {
  const t = ramp(a, b, x)
  return t * t * (3 - 2 * t)
}
export const windowed = (a, b, c, d, x) => smooth(a, b, x) * smooth(d, c, x)
export const bell = (t, w = 1) => Math.exp((-t * t) / (w * w))
export const kick = (x, d = 4) => (x < 0 ? 0 : Math.exp(-x / d))
export const polar = (r, a, y = 0) => V(r * Math.sin(a), y, r * Math.cos(a))
export const mix = (a, b, t) => a.clone().lerp(b, t)
export function seed(n = 1117) {
  let s = n >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}
export function keys(f, points, soft = 1) {
  for (let i = 1; i < points.length; i++) {
    if (f <= points[i][0]) {
      const [s, a] = points[i - 1],
        [e, b] = points[i],
        t = ramp(s, e, f)
      return lerp(a, b, lerp(t, t * t * (3 - 2 * t), soft))
    }
  }
  return points[points.length - 1][1]
}
export function cat(a, b, c, d, t) {
  const t2 = t * t,
    t3 = t2 * t
  return (
    b + (c - a) * t * 0.5 + (a - 2.5 * b + 2 * c - 0.5 * d) * t2 + (0.5 * (d - a) + 1.5 * (b - c)) * t3
  )
}
export function spline(points, x, out = V()) {
  const k = sat(x) * (points.length - 1),
    i = Math.min(points.length - 2, Math.floor(k)),
    t = k - i
  const a = points[i - 1] || points[i],
    b = points[i],
    c = points[i + 1],
    d = points[i + 2] || c
  return out.set(cat(a.x, b.x, c.x, d.x, t), cat(a.y, b.y, c.y, d.y, t), cat(a.z, b.z, c.z, d.z, t))
}
export function calibrate({ view: [width, angle, fov, height] }) {
  const a = angle * rad,
    si = Math.sin(a),
    co = Math.cos(a),
    dist = (width * 9) / 32 / Math.tan(fov * rad * 0.5)
  function at(u, v, y = 0) {
    const k = ((v - 0.5) * width * 9) / 16 / dist
    const z = (k * (dist - (y - height) * si) + (y - height) * co) / (si + k * co)
    return V((u - 0.5) * width * (1 - ((y - height) * si + z * co) / dist), y, z)
  }
  return { width, angle: a, dist, fov, height, at }
}
