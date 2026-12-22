// Short mono samples, made locally once and reused. Times are in milliseconds.
export const sampleRate = 24000
const tau = Math.PI * 2
const samples = (ms) => Math.round(ms * sampleRate / 1000)

function clip(length, seed = 37) {
  const data = new Float32Array(samples(length))
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }

  // Damped resonance. The initial pitch settles quickly, leaving a rounded tail.
  function tone(start, hz, volume, decay, bend = 0, settle = 10, attack = 1.4) {
    let phase = 0
    const offset = samples(start)
    const end = Math.min(data.length, offset + samples(decay * 7))
    const rise = samples(attack)
    const fade = Math.exp(-1000 / (sampleRate * decay))
    const glide = Math.exp(-1000 / (sampleRate * settle))
    for (let i = offset; i < end; i++) {
      phase += tau * (hz + bend) / sampleRate
      data[i] += volume * Math.sin(phase) * Math.min(1, (i - offset) / rise)
      volume *= fade
      bend *= glide
    }
  }

  // Band-limited noise for the initial contact, crumbs and swishes.
  function noise(start, hz, width, volume, decay, attack = 0.4) {
    const r = Math.exp(-Math.PI * width / sampleRate)
    const a = 2 * r * Math.cos(tau * hz / sampleRate)
    const offset = samples(start)
    const end = Math.min(data.length, offset + samples(attack + decay * 7))
    const rise = samples(attack)
    const fade = Math.exp(-1000 / (sampleRate * decay))
    volume *= Math.sqrt(1 - r)
    let prev = 0, prev2 = 0, prevInput = 0
    for (let i = offset; i < end; i++) {
      const input = random() - 0.5
      const y = input - prevInput + a * prev - r * r * prev2
      prevInput = input
      prev2 = prev
      prev = y
      data[i] += y * volume * Math.min(1, (i - offset) / rise)
      if (i - offset >= rise) volume *= fade
    }
  }

  function finish(peak) {
    let high = 0.001
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.tanh(data[i] * 1.45) * Math.min(1, (data.length - i - 1) / samples(8))
      high = Math.max(high, Math.abs(data[i]))
    }
    for (let i = 0; i < data.length; i++) data[i] *= peak / high
    return data
  }
  return { tone, noise, finish, random }
}

function button(hz, confirm = false) {
  const { tone, noise, finish } = clip(confirm ? 315 : 155)
  noise(0, 2800, 1600, 0.66, 2.3)
  tone(0, 1340, 0.31, 4, 320, 2, 0.35)
  tone(1, 290, 0.45, 13, 200, 4)
  tone(5, hz, 0.42, 25, 90, 3)
  tone(5, hz * 2.7, 0.12, 11)
  if (confirm) {
    tone(60, hz * 1.5, 0.32, 51, -60, 5, 3)
    tone(60, hz * 3, 0.075, 32)
    tone(66, hz * 1.504, 0.075, 66)
  }
  return finish(confirm ? 0.66 : 0.53)
}

// Stagger small groups of cracks, with softer, lower sounds as the bite closes.
function bite(big, take) {
  const length = (big ? 255 : 184) * [1, 1.13, 0.95][take]
  const { noise, tone, finish, random } = clip(length, (big ? 361 : 853) + take * 43)
  const scale = big ? 0.88 : 1.07
  const split = length * (0.1 + random() * 0.13)
  noise(0, 905 * scale, 580, 0.28, length * 0.2, split)
  noise(split, 475 * scale, 240, 0.45, length * 0.25, 12)
  noise(split + 4, 1960, 1500, 0.12, length * 0.19, 8)
  for (let i = 0; i < 14; i++) {
    const start = split * (0.3 + random() * 1.2)
    noise(start, 2200 + random() * 4000, 860, random() * 0.54, random() * 2 + 1)
  }
  const clusters = big ? 10 : 7
  for (let i = 0; i < clusters; i++) {
    const x = i / clusters
    const start = split + (x + random() * 0.08) * (length * 0.72)
    const hz = (730 + random() * 840) * scale
    const strength = (0.45 + random() * 0.45) * (1 - x * 0.55)
    noise(start, hz, 430, strength * 0.74, 4 + random() * 8, 1.8)
    tone(start, hz * 0.57, strength * 0.26, 6 + random() * 5, -hz * 0.23, 5, 1.8)
    for (let j = 0; j < 8; j++) {
      const time = start + random() * 17
      noise(time, 1650 + random() * 3750, 1600, strength * 0.8, 0.85 + random() * 2.1)
    }
  }
  return finish(big ? 0.43 : 0.32)
}

function chime(notes, step, decay, peak) {
  const { tone, noise, finish } = clip((notes.length - 1) * step + decay * 6)
  notes.forEach((hz, i) => {
    const start = i * step
    noise(start, 2200, 1400, 0.17, 3)
    tone(start, hz * 0.5, 0.23, decay * 0.72)
    tone(start, hz, 0.48, decay, 18, 4, 3)
    tone(start, hz * 2.01, 0.12, decay * 0.6)
    tone(start, hz * 3.96, 0.055, 15)
    tone(start + 39, hz * 1.004, 0.075, decay, 0, 10, 8)
  })
  return finish(peak)
}

function motion(jump) {
  const { noise, tone, finish } = clip(345)
  noise(0, 515, 540, 0.9, 62, 58)
  noise(18, 1480, 1050, 0.32, 42, 55)
  if (jump) {
    tone(0, 885, 0.48, 75, -745, 96, 10)
    tone(0, 1770, 0.13, 51, -1490, 96, 10)
  } else {
    tone(0, 105, 0.48, 62, 161, 38, 4)
    tone(21, 495, 0.19, 60, -360, 80, 22)
  }
  return finish(0.54)
}

function bump() {
  const { tone, noise, finish } = clip(215)
  noise(0, 890, 560, 0.25, 9)
  tone(0, 138, 0.72, 40, 290, 16)
  tone(10, 425, 0.36, 42, -230, 30)
  return finish(0.49)
}

function gulp() {
  const { noise, tone, finish } = clip(780)
  noise(0, 490, 450, 0.58, 100, 94)
  tone(0, 310, 0.36, 106, -230, 76, 16)
  tone(126, 76, 0.79, 122, 258, 46, 6)
  tone(127, 153, 0.36, 102, 491, 46, 6)
  tone(323, 335, 0.34, 39, -216, 19, 3)
  return finish(0.85)
}

export const effects = {
  tap: () => button(740),
  back: () => button(494),
  play: () => button(659, true),
  snack: (variant = 0) => bite(false, variant),
  meal: (variant = 0) => bite(true, variant),
  up: () => chime([523, 659, 784, 1047], 65, 67, 0.42),
  win: () => chime([392, 523, 659, 784, 1047, 1318, 1568], 85, 124, 0.52),
  badge: () => chime([784, 988, 1319], 77, 92, 0.38),
  bell: () => chime([988, 1319, 1568], 78, 116, 0.38),
  tick: () => button(880),
  timeUp: () => chime([587, 440, 330], 136, 98, 0.46),
  jump: () => motion(true),
  dash: () => motion(false),
  bump,
  gulp,
}
