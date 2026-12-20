/** sfc32：带种子的确定性随机数。模拟中唯一允许的随机来源。 */
export class Rng {
  private a: number
  private b: number
  private c: number
  private d: number

  constructor(seed: number) {
    this.a = 0x9e3779b9
    this.b = 0x243f6a88
    this.c = 0xb7e15162
    this.d = seed >>> 0
    for (let i = 0; i < 15; i++) this.u32()
  }

  u32() {
    const t0 = (this.a + this.b) | 0
    this.a = this.b ^ (this.b >>> 9)
    this.b = (this.c + (this.c << 3)) | 0
    this.c = (this.c << 21) | (this.c >>> 11)
    this.d = (this.d + 1) | 0
    const t = (t0 + this.d) | 0
    this.c = (this.c + t) | 0
    return t >>> 0
  }

  /** [0, 1) */
  next() {
    return this.u32() / 4294967296
  }

  range(lo: number, hi: number) {
    return lo + (hi - lo) * this.next()
  }

  int(lo: number, hiInclusive: number) {
    return lo + Math.floor(this.next() * (hiInclusive - lo + 1))
  }

  clone() {
    const r = Object.create(Rng.prototype) as Rng
    r.a = this.a
    r.b = this.b
    r.c = this.c
    r.d = this.d
    return r
  }

  state(): [number, number, number, number] {
    return [this.a >>> 0, this.b >>> 0, this.c >>> 0, this.d >>> 0]
  }
}
