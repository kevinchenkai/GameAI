// Filtered air, metal and impact noise. Baked once per context, including both secondary blasts.
export type Wind = 'dockAir' | 'riftAir' | 'mirrorAir'
export type ExtraCue = Wind | 'shipBurst' | 'charge' | 'extend' | 'engine'
const lengths = {
  shipBurst: 1.15,
  charge: 0.5,
  extend: 0.13,
  engine: 2,
  dockAir: 4,
  riftAir: 5,
  mirrorAir: 6,
  cancel: 0.54,
  kill: 0.33,
  flakSolid: 0.081,
}
const levels: Record<string, number> = {
  cannon: 0.38,
  impact: 0.58,
  volley: 0.76,
  coreBreak: 0.44,
  cancel: 0.35,
  kill: 0.75,
  flakSolid: 0.98,
  lockGained: 0.9,
}
export function layerSound(name: string, sr: number, base?: Float32Array) {
  const seconds = lengths[name as keyof typeof lengths] ?? 0
  const out = new Float32Array(Math.max(base?.length ?? 0, Math.ceil(seconds * sr)))
  if (base) for (let i = 0; i < base.length; i++) out[i] = base[i] * (levels[name] ?? 1)
  let seed = 142135
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  function noise(
    start: number,
    d: number,
    lo: number,
    hi: number,
    volume: number,
    attack = 0.002,
    decay = 4,
    sweep = 0,
  ) {
    let a = 0,
      b = 0
    const offset = Math.round(start * sr)
    for (let i = 0; i < d * sr; i++) {
      const t = i / sr,
        p = t / d,
        k = (Math.exp(sweep * p) * Math.PI * 2) / sr
      const sample = random() * 2 - 1
      a += (sample - a) * (1 - Math.exp(-k * hi))
      b += (sample - b) * (1 - Math.exp(-k * lo))
      const tail = name === 'charge' ? 0.005 : Math.min(0.1 * d, 0.04)
      const env = Math.min(1, t / attack, (d - t) / tail) * Math.exp(-decay * p)
      // Wrap the tail back onto the attack for a continuous low-level loop.
      out[(offset + i) % out.length] += (a - b) * volume * env
    }
  }
  // Single, seamless noise loop per scene. Integer motor rotations and the
  // narrow resonator both meet the same quiet boundary. No extra audio nodes.
  function resonance(hz: number, volume: number, cycles: number) {
    const f = 2*Math.sin(Math.PI*hz/sr)
    let low = 0, band = 0
    for (let i=0; i<out.length; i++) {
      low += f*band
      const high = random()*2-1-low-.052*band
      band += f*high
      const envelope = Math.sin(Math.PI*i/out.length)**2
      out[i] += band*volume*envelope*(.58+.42*Math.cos(2*Math.PI*cycles*i/out.length))
    }
  }
  switch (name) {
    case 'dockAir':
      noise(0,4.04,48,185,.145,.04,0)
      noise(0,4.04,158,530,.034,.04,0)
      resonance(124,.023,7)
      for (const t of [.8,.94,2.9]) noise(t,.27,96,420,.076,.014,4,-.6)
      break
    case 'riftAir':
      noise(0,5.04,66,235,.086,.04,0)
      noise(0,5.04,320,880,.037,.04,0)
      resonance(486,.008,2)
      for (const delay of [0,.13,.34]) {
        noise(1.36+delay,.13,500,2600,.062*Math.exp(-6*delay),.007,5,-1.7)
        noise(1.41+delay,.7,115,710,.05*Math.exp(-6*delay),.04,4,-1)
      }
      break
    case 'mirrorAir':
      noise(0,6.04,48,182,.125,.04,0)
      resonance(167,.023,4)
      resonance(623,.0048,3)
      noise(.22,5.5,195,625,.032,1.3,.4,.52)
      break
    case 'engine':
      noise(0, 2.04, 56, 224, 0.16, 0.04, 0)
      noise(0, 2.04, 210, 790, 0.035, 0.04, 0)
      break
    case 'charge':
      noise(0, 0.5, 95, 420, 0.45, 0.42, 0.26, 1.25)
      noise(0, 0.5, 800, 1400, 0.13, 0.48, 0.3, 1.2)
      break
    case 'extend':
      noise(0, 0.12, 610, 2280, 0.54, 0.003, 2.1, 1.15)
      noise(0.022, 0.09, 1500, 4300, 0.34, 0.003, 2, 0.61)
      break
    case 'shipBurst':
      noise(0, 1.15, 35, 320, 1.5, 0.004, 4.3, -1.1)
      noise(0, 0.52, 135, 1300, 0.86, 0.003, 5.7, -1.6)
      noise(0, 0.13, 1100, 7500, 0.25, 0.002, 5, -1)
      for (const delay of [6 / 60, 14 / 60]) {
        noise(delay, 0.5, 55, 580, 0.87, 0.004, 4, -1.1)
        noise(delay, 0.23, 440, 3210, 0.29, 0.003, 5, -1.7)
      }
      for (let k = 0; k < 18; k++) {
        const dt = 0.09 + random() * 0.74
        noise(dt, 0.045 + random() * 0.13, 900, 2400 + random() * 5400, (1 - dt) * 0.22, 0.0007, 5, -1.3)
      }
      break
    case 'cannon':
      noise(0, 0.078, 190, 1620, 0.3, 0.0008, 4.5, -1.6)
      noise(0.009, 0.048, 1220, 6300, 0.082, 0.001, 5, -1)
      break
    case 'impact':
      noise(0, 0.048, 1600, 5800, 0.14)
      break
    case 'coreBreak':
      noise(0, 0.12, 640, 5600, 0.46, 0.0007, 5, -1.9)
      for (let i = 0; i < 7; i++) noise(random() * 0.083, 0.066, 2100, 9200, 0.13, 0.0005, 5)
      break
    case 'cancel':
      noise(0.13, 0.4, 280, 1700, 0.35, 0.27, 0.48, 1)
      break
    case 'volley':
      noise(0, 0.18, 410, 4670, 0.26, 0.003, 4, -2)
      break
    case 'flakSolid':
      noise(0.016, 0.064, 1400, 7200, 0.24, 0.0006, 5, -1.1)
      break
    case 'kill':
      noise(0, 0.33, 120, 1380, 0.65, 0.003, 4, -1.5)
      break
  }
  for (let i = 0; i < out.length; i++)
    if (Math.abs(out[i]) > 0.85)
      out[i] = Math.sign(out[i]) * (0.85 + 0.15 * Math.tanh((Math.abs(out[i]) - 0.85) / 0.15))
  return out
}
