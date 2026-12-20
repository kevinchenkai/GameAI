const f64 = new Float64Array(1)
const u32 = new Uint32Array(f64.buffer)

/** 32 位 FNV-1a（按 32 位字混合）。浮点按位参与，确保任何差异都能暴露。 */
export class Hasher {
  h = 0x811c9dc5

  int(n: number) {
    this.h = Math.imul(this.h ^ (n | 0), 0x01000193)
    return this
  }

  num(x: number) {
    f64[0] = x
    this.int(u32[0])
    this.int(u32[1])
    return this
  }

  bool(b: boolean) {
    return this.int(b ? 1 : 0)
  }

  str(s: string) {
    for (let i = 0; i < s.length; i++) this.int(s.charCodeAt(i))
    return this
  }

  value() {
    return this.h >>> 0
  }
}
