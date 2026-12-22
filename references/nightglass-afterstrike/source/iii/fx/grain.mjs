import * as T from 'three'
import { seed, lerp } from './math.mjs'
export function makeGrain(size = 512) {
  const r = seed(611),
    raw = new Uint8Array(size * size * 4),
    field = new Float32Array(size * size * 3)
  for (let i = 0; i < raw.length; i++) raw[i] = r() * 256
  for (let octave = 0; octave < 7; octave++) {
    const step = 1 << (6 - octave),
      n = size / step
    for (let y = 0; y < size; y++) {
      const j = (y / step) | 0,
        fy = y / step - j,
        b = fy * fy * (3 - 2 * fy),
        p = j * n,
        q = ((j + 1) % n) * n
      for (let x = 0; x < size; x++) {
        const i = (x / step) | 0,
          fx = x / step - i,
          a = fx * fx * (3 - 2 * fx),
          k = (i + 1) % n
        const idx = (x + y * size) * 3
        for (let c = 0; c < 3; c++) {
          const v =
            lerp(
              lerp(raw[(p + i) * 4 + c], raw[(p + k) * 4 + c], a),
              lerp(raw[(q + i) * 4 + c], raw[(q + k) * 4 + c], a),
              b
            ) - 127.5
          field[idx + c] += (c === 1 ? Math.abs(v) - 46 : v) * (0.49 - 0.036 * octave)
        }
      }
    }
  }
  for (let i = 0; i < size * size; i++)
    for (let j = 0; j < 3; j++)
      raw[4 * i + j] = Math.max(0, Math.min(255, 127.5 + field[i * 3 + j] * (j === 1 ? 1.7 : 1)))
  const tex = new T.DataTexture(raw, size, size)
  tex.generateMipmaps = true
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}
