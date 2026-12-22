export function synth(spec, sampleRate = 48000, seed = 2620921) {
  const rate = sampleRate,
    N = 5 * rate,
    L = new Float32Array(N),
    R = new Float32Array(N)
  const TAU = Math.PI * 2,
    { exp, sin, cos, sqrt, log, max, min, tanh } = Math
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const bipolar = () => 2 * rnd() - 1,
    sat = (x) => min(1, max(0, x)),
    rndpan = () => bipolar() * 0.91
  const g = (t, d, a, k) => sat(t / a) * exp((-k * t) / d) * sat((d - t) / min(0.039, d * 0.24))
  const h = spec.hit
  function voice(at, d, pan, vol, gen) {
    const first = Math.round(at * rate),
      last = min(Math.round(d * rate), N - first)
    const l = vol * sqrt((1 - pan) * 0.5),
      r = vol * sqrt((1 + pan) * 0.5)
    for (let j = max(-first, 0); j < last; j++) {
      const t = j / rate,
        s = gen(t, t / d)
      L[first + j] += s * l
      R[first + j] += s * r
    }
  }
  function air(at, d, f0, f1, amp, pan = 0, q = 1.1, attack = 0.012, k = 3, shape = 1) {
    let low = 0,
      band = 0,
      repeat = 0,
      f,
      div,
      gain
    const r = 1 / q,
      ratio = log(f1 / f0)
    voice(at, d, pan, amp, (t, x) => {
      if (--repeat <= 0) {
        repeat = 32
        f = Math.tan((Math.PI * min(0.4 * rate, f0 * exp(ratio * Math.pow(x, shape)))) / rate)
        div = 1 / (1 + f * (f + r))
        gain = sqrt(r / (f + 0.001))
      }
      const a = (band + f * (bipolar() - low)) * div
      const v = low + a * f
      low = v + f * a
      band = 2 * a - band
      return a * gain * g(t, d, attack, k)
    })
  }
  function tone(at, d, from, to, amp, pan = 0, attack = 0.006, decay = 3, drop = 0, bend = 0) {
    let phase = 0
    voice(at, d, pan, amp, (t, x) => {
      const freq = drop ? to + (from - to) * exp(-drop * t) : from * Math.pow(to / from, x)
      phase += (TAU * freq) / rate
      return sin(phase + bend * sin(phase * 1.501) * exp(-7 * t)) * g(t, d, attack, decay)
    })
  }
  const kick = (at, s = 0.8, pitch = 1) => {
    tone(at, 1.68, 164 * pitch, 38 * pitch, s, 0, 0.004, 4.6, 20, 1.43)
    tone(at + 0.012, 1.29, 107 * pitch, 73 * pitch, s * 0.33, -0.035, 0.013, 3.7, 7, 0.83)
    air(at, 0.61, 961, 72, s * 0.64, 0.04, 0.91, 0.002, 4, 0.4)
    air(at, 1.58, 152, 31, s * 0.7, 0, 0.77, 0.017, 3.6)
    air(at, 0.14, 3241, 456, s * 0.32, 0.14, 0.87, 0.002, 6)
  }
  const chime = (at, f, d, amp, pan) => {
    for (const [m, k] of [
      [1, 1],
      [2.713, 0.31],
      [4.14, 0.115],
      [5.43, 0.061]
    ]) {
      if (m * f < 13600)
        tone(at, d / Math.pow(m, 0.57), f * m * 1.005, f * m, amp * k, pan, 0.0017, 4.1, 75, 0.064)
    }
  }
  const rubble = (at, count, depth = 1) => {
    for (let i = 0; i < count; i++) {
      const n = rnd(),
        t = at + 1.31 * n,
        r = 0.38 + 0.62 * rnd(),
        pan = rndpan()
      const f = (144 + 620 * rnd()) * depth
      air(t, 0.1 + 0.16 * rnd(), f * 1.41, f * 0.43, 0.22 * r * (1 - 0.68 * n), pan, 1.45, 0.0011, 6)
      tone(t, 0.111, f, f * 0.53, 0.153 * r * (1 - 0.51 * n), pan, 0.001, 5.2, 29, 0.84)
      air(t + 0.003, 0.046, 3124 * r, 1900 * r, 0.072 * r, pan, 1, 0.0009, 6)
    }
  }

  function pass(at, span, amp, pitch, pan, dir) {
    const d = span * 0.56
    for (let i = 0; i < 7; i++) {
      const x = i / 6
      const s = sin(x * 3.141593)
      const p = max(-0.96, min(0.96, pan + dir * (x - 0.5)))
      air(
        at + span * (x - 0.58),
        d,
        (640 + 1560 * s) * pitch,
        (121 + 277 * x) * pitch,
        amp * (0.12 + 0.43 * s),
        p,
        0.89,
        0.23 * d,
        3.7,
        0.54
      )
      air(
        at + span * (x - 0.55),
        d * 0.47,
        (145 + 241 * s) * pitch,
        90 * pitch,
        amp * (0.14 + 0.45 * s),
        p,
        1,
        0.09 * d,
        3.1
      )
    }
    tone(at - span * 0.43, span * 0.8, 556 * pitch, 97 * pitch, amp * 0.3, pan, 0.34 * span, 1.9, 0, 1.96)
  }
  function ring(at, f, amp, pan, hold = 1.4, ratios = [1, 1.477, 2.76, 4.14, 5.21, 6.88]) {
    for (let i = 0; i < ratios.length; i++) {
      const scale = ratios[i],
        fq = f * scale
      if (fq > 14000) continue
      tone(
        at + rnd() * 0.0016,
        hold / (0.86 + scale * 0.19),
        fq * (1.014 + 0.013 * rnd()),
        fq,
        amp / (1 + i * 0.94),
        pan,
        0.0015,
        3.9,
        95,
        0.2
      )
    }
  }
  function flurry(at, count, d, amp, base, kind) {
    for (let i = 0; i < count; i++) {
      const k = rnd(),
        t = at + d * k ** 1.4,
        f = base * (0.53 + 1.7 * rnd()),
        a = amp * (1 - 0.7 * k) * (0.23 + 0.76 * rnd()),
        p = rndpan()
      if (kind === 0) {
        air(t, 0.047, 1.48 * f, 0.8 * f, a, p, 1.52, 0.0003, 5)
        if (i % 3 === 1) tone(t, 0.18, 1.33 * f, 0.63 * f, 0.48 * a, p, 0.0008, 7, 63, 0.3)
      } else if (kind === 1) {
        const n = 2 + Math.floor(5 * rnd()),
          spacing = 0.002 + rnd() * 0.01
        for (let j = 0; j < n; j++)
          air(
            t + j * spacing,
            (0.02 * j) / n + 0.013,
            (0.4 + 1.1 * rnd()) * f,
            0.54 * f,
            0.61 * a,
            p,
            1.54,
            0.0005,
            2.9
          )
        air(t + 0.005, 0.055, f * 0.42, f * 0.141, 0.55 * a, p, 1.45, 0.006, 3.1)
      } else {
        tone(t, 0.095, f * 0.86, f * 1.72, 0.53 * a, p, 0.001, 5, 28, 0.13)
        air(t, 0.063, 1.55 * f, f * 0.63, a, p, 0.92, 0.001, 4)
      }
    }
  }
  const knocks = spec.hits.map((x) => x.at)
  if (spec.id === 'silk-reaver') {
    for (const [i, at] of knocks.entries()) {
      const direction = [-1, 1, -1][i],
        pow = [0.71, 0.84, 1.21][i],
        pace = [1.1, 0.89, 0.68][i]
      pass(at - 0.021, i === 2 ? 0.22 : 0.47, pow * 0.52, pace, 0, direction * -1.32)
      tone(at - 0.105, 0.199, 1351 * pace, 278 * pace, 0.18 * pow, 0.26 * direction, 0.075, 0.83, 0, 0.15)
      kick(at, pow * (i === 2 ? 0.94 : 0.47), i === 0 ? 1.97 : i === 1 ? 1.56 : 0.91)
      tone(at, 0.141, 1302 * pace, 103 * pace, 0.29 * pow, 0.28 * direction, 0.00077, 4.16, 59, 2.91)
      ring(at + 0.012, 1131 * pace, 0.245 * pow, 0.52 * direction, 1.03, [1, 1.87, 3.17, 3.88, 6.7])
      air(at, 0.156, 8516, 640, 0.5 * pow, 0.1 * direction, 0.87, 0.0008, 5)
      ring(at + 0.001, 758 * pace, 0.259 * pow, 0.16 * direction, i === 2 ? 1.7 : 0.83)
      ring(at + 0.036, 574 * pace, 0.131 * pow, -0.4 * direction, 0.49)
      pass(at + 0.139, 0.32, 0.205 * pow, 0.44, 0.11 * direction, direction)
      flurry(at + 0.019, 34, 0.58, 0.132 * pow, 3123, 0)
    }
    air(2.18, 0.48, 131, 3144, 0.147, 0, 1.6, 0.425, 0.19)
    tone(2.28, 0.42, 76, 141, 0.13, 0, 0.32, 0.3)
    tone(h + 0.02, 1.21, 98, 47, 0.35, 0, 0.016, 3, 6, 0.52)
    for (const s of [-1, 1]) air(h + 0.08, 1.32, 981, 153, 0.31, 0.67 * s, 1.31, 0.135, 3.9)
    rubble(h + 0.16, 31, 1.54)
  } else if (spec.id === 'choir-rail') {
    for (let i = 0; i < 3; i++) {
      const at = knocks[i],
        p = (i - 1) * 0.62,
        f = [123.47, 184.998, 246.94][i]
      ring(0.022 + 0.135 * i, f * 1.5, 0.126, p, 1.22)
      air(0.01 + i * 0.086, at - 0.11, 142, 3304, 0.18, p, 2.6, 0.81, 0.27, 2)
      tone(0.12, at - 0.14, f * 0.53, f * 2, 0.115, p, 0.9, 0.42, 0, 1.14)
      tone(0.24, at - 0.235, f * 4.03, f * 8, 0.041, p, 1, 0.41)
      for (let j = 0; j < 14; j++) {
        const t = at * (1 - (1 - j / 14) ** 1.8)
        air(t + 0.013, 0.049, 1872, 731, 0.068 + j * 0.003, p, 1, 0.002, 4.2)
        tone(t, 0.049, f * 2.41, f + 0.2, 0.08, p, 0.001, 4, 38, 2.3)
      }
      kick(at, 0.46, 1.65 - i * 0.19)
      ring(at + 0.003, f * 2, 0.29, p, 1.38, [1, 2.04, 4.3, 6.3, 11.21])
      air(at, 0.22, 7102, 107, 0.42, p, 0.73, 0.0008, 4.1, 0.37)
      tone(at, 0.51, 3270, f * 0.96, 0.43, p, 0.0021, 4, 22, 2.5)
      flurry(at + 0.017, 32, 0.26, 0.111, 3779, 0)
    }
    for (let i = 0; i < 44; i++) {
      const t = 1.465 + i * 0.025,
        p = -0.7 + i * 0.031
      air(t, 0.072, 1047 + 308 * rnd(), 286, 0.16, p, 0.77, 0.003, 2.6)
      tone(t, 0.081, 446 + 866 * rnd(), 44, 0.094, p, 0.002, 3.2, 26, 3.2)
    }
    pass(h - 0.147, 0.39, 0.361, 0.62, 0.29, 0.8)
    kick(h, 1.24, 0.98)
    air(h, 0.78, 4730, 174, 0.41, 0.44, 0.75, 0.003, 3.4, 0.39)
    for (let i = 0; i < 28; i++) {
      const x = rnd(),
        p = rndpan(),
        f = 623 + 3222 * rnd()
      tone(
        h + 0.13 + 0.75 * x,
        0.02 + 0.09 * rnd(),
        f * 1.1,
        f * 0.055,
        0.15 * (1 - x * 0.65),
        p,
        0.002,
        5,
        46,
        4
      )
      air(h + 0.15 + 0.77 * x, 0.031, 4570, 741, 0.12, p, 0.77, 0.001, 3)
    }
    rubble(h + 0.23, 23, 1.79)
    ;[415, 622, 930].forEach((f, i) => ring(h + 0.25 + i * 0.13, f, 0.059, 0.44 - i * 0.18, 1.63))
  } else if (spec.id === 'paper-tempest') {
    flurry(0.01, 21, 0.61, 0.102, 3534, 1)
    for (let j = 0; j < 9; j++) {
      const at = 0.026 + j * 0.259,
        p = Math.sin(j * 2.1) * 0.63
      flurry(at, 8, 0.194, 0.118, 3433, 1)
      pass(at + 0.121, 0.235, 0.155, 0.83, p, p * -0.94)
      air(at, 0.19, 1750, 253, 0.185, p, 2, 0.012, 4.01)
      if (j % 2 === 0) ring(at, [554, 659, 830, 987, 1108][j / 2], 0.055, p, 1.3)
    }
    for (const s of [-1, 1]) {
      air(0.08, 2.93, 360, 2260, 0.162, s * 0.63, 2.9, 1.09, 0.97, 1.44)
      tone(0.12, 2.8, 72.7 + s * 1.8, 221 + s * 2, 0.105, s * 0.33, 1.66, 0.48, 0, 0.91)
    }
    for (let i = 0; i < 7; i++) {
      const at = knocks[i],
        p = 0.54 * cos(i * 2.3),
        f = [880, 783.99, 659.26, 554.36, 493.88, 440, 329.63][i]
      air(at - 0.17, 0.209, 932, 6591, 0.18, p, 2.7, 0.139, 0.54)
      tone(at - 0.102, 0.156, f * 2.17, f * 0.62, 0.097, p, 0.049, 1.53)
      air(at, 0.16, 4463, 272, 0.31, p, 1.8, 0.0007, 4.3)
      tone(at, 0.26, 313, 61, 0.35, p, 0.001, 5, 48, 1.7)
      chime(at + 0.006, f, 0.91, 0.145, p)
    }
    kick(h, 0.97, 1.31)
    air(h + 0.009, 1.4, 4850, 241, 0.49, 0, 0.85, 0.004, 4.4, 0.56)
    flurry(h + 0.02, 170, 1.74, 0.115, 3146, 1)
    for (let i = 0; i < 12; i++)
      chime(
        h + 0.046 + i * 0.091,
        [554, 830, 1108, 1318, 1661, 2217][i % 6] * (i >= 6 ? 0.75 : 1),
        0.96,
        0.074 * (1 - i * 0.048),
        rndpan()
      )
  } else if (spec.id === 'fault-engine') {
    kick(0.019, 0.49, 0.98)
    for (const s of [-1, 1]) {
      air(0.007, 1.72, 67, 431, 0.25, s * 0.63, 1.21, 0.81, 0.25)
      tone(0.03, 1.681, 44 + s, 81 + s * 0.5, 0.225, s * 0.3, 1.06, 0.18, 0, 1.18)
      air(0.11, 1.58, 560, 2900, 0.113, s * 0.73, 0.82, 1.26, 0.34)
    }
    for (let i = 0; i < 27; i++) {
      const t = 0.14 + 1.43 * rnd(),
        f = 147 + 133 * rnd(),
        p = rndpan()
      air(t, 0.133, 479, 112, 0.18, p, 0.8, 0.0019, 4.6)
      tone(t, 0.14, f, f * 0.37, 0.133, p, 0.0016, 4.1, 31, 2.4)
      flurry(t, 3, 0.074, 0.084, 1451, 1)
    }
    pass(1.572, 0.34, 0.249, 0.57, 0, -1.21)
    kick(1.646, 0.99, 0.84)
    for (const t of [1.626, 1.654, 1.677]) air(t, 0.33, 1861, 144, 0.35, rndpan() * 0.44, 0.73, 0.001, 4.6)
    ring(1.672, 99, 0.16, 0.04, 1.14, [1, 2.22, 2.42, 4.01, 6.13])
    tone(2.076, 0.411, 158, 43, 0.261, 0, 0.21, 0.42, 0, 1.7)
    air(2.08, 0.366, 2102, 126, 0.41, 0.06, 0.79, 0.27, 0.14)
    kick(h, 1.21, 0.84)
    air(h, 0.86, 3710, 70, 0.46, 0, 0.71, 0.001, 4.6, 0.43)
    tone(h + 0.03, 2.2, 93, 30, 0.47, 0.03, 0.015, 3.8, 6, 0.37)
    for (const s of [-1, 1]) {
      air(h + 0.037, 2.3, 179, 40, 0.61, 0.43 * s, 0.77, 0.064, 3.95)
      air(h + 0.127, 1.93, 750, 129, 0.42, 0.73 * s, 0.81, 0.069, 3.22)
    }
    rubble(h + 0.067, 122, 0.71)
    rubble(h + 0.79, 52, 1.34)
    for (let j = 0; j < 10; j++) {
      const x = j / 10,
        p = rndpan() * 0.72
      air(h + 0.102 + x ** 1.52, 0.39, 322, 61, 0.42 - 0.31 * x, p, 0.66, 0.004, 5.22)
      tone(h + 0.162 + x ** 1.52, 0.54, 127 + 71 * rnd(), 45, 0.28 - 0.19 * x, p, 0.005, 4.2, 20, 2)
    }
    flurry(h + 0.17, 154, 2.14, 0.09, 2678, 0)
  } else if (spec.id === 'thorn-rush') {
    for (let i = 0; i < 3; i++) {
      const at = knocks[i],
        p = 0.57 - 0.17 * i
      pass(at - 0.14, 0.433, 0.317, 1.23 + i * 0.14, 0, 1.37)
      air(at - 0.103, 0.121, 875, 6956, 0.37, p * 0.86, 1.89, 0.103, 0.11)
      tone(at - 0.111, 0.131, 433, 1788, 0.125, p, 0.072, 1.44)
      kick(at, 0.43, 1.57 - i * 0.15)
      ring(at + 0.005, [319, 433, 357][i], 0.26, p, 0.26, [1, 1.577, 1.928, 3.91])
      air(at, 0.27, 631, 174, 0.33, p, 3.41, 0.003, 5)
      tone(at + 0.011, 0.36, 196, 103, 0.37, -0.12, 0.009, 4, 27, 0.21)
      air(at, 0.18, 8810, 723, 0.48, p, 1.01, 0.0004, 6)
      for (let j = 0; j < 8; j++) {
        const t = at + 0.012 + 0.18 * rnd() ** 2,
          f = 336 + 421 * rnd()
        air(t, 0.079, 1.9 * f, f * 0.61, 0.25, p, 1.8, 0.001, 5.8)
        tone(t, 0.103, f, f * 0.54, 0.13, p, 0.001, 6.9, 47, 0.65)
      }
      flurry(at + 0.061, 24, 0.592, 0.12, 3176, 1)
    }
    for (let i = 0; i < 14; i++) {
      const t = 1.84 + i * 0.086,
        f = [392, 493.88, 587.33, 739.99, 880, 987.77, 1174.66][i % 7]
      const p = rndpan() * 0.54 + 0.24
      air(t, 0.244, 633, 195, 0.22, p, 2.86, 0.005, 4.68)
      tone(t, 0.102, 169, 412, 0.164, p, 0.003, 3.14, 42, 1.01)
      chime(t + 0.052, f * (i > 6 ? 1.5 : 1), 0.98, 0.115, p)
    }
    air(2.017, 1.29, 190, 2710, 0.179, 0.19, 1.52, 0.98, 0.41)
    tone(2.31, 0.96, 96, 192, 0.142, 0.06, 0.633, 0.31, 0, 1.41)
    kick(h, 0.59, 1.64)
    air(h, 0.86, 3667, 640, 0.438, 0.28, 0.93, 0.002, 3.1)
    pass(h + 0.272, 0.71, 0.243, 1.62, 0.046, -1.21)
    flurry(h + 0.005, 177, 1.54, 0.122, 2813, 1)
    for (let j = 0; j < 18; j++)
      chime(h + 0.11 + rnd() ** 2 * 1.2, [988, 1174, 1479, 1760, 2349][j % 5], 0.88, 0.049, rndpan())
  } else if (spec.id === 'star-manta') {
    for (let i = 1; i <= 6; i++) {
      let phase = 0
      voice(0, 2.39, i % 2 ? 0.37 : -0.37, 0.145 / i, (t, x) => {
        const hz =
          77.78 *
          (1 + 0.652 * sin(x * 3.81 - 0.13) + 0.019 * sin(t * 15.7 + i * 0.34)) *
          (i + 0.014 * (i % 2))
        phase += (hz * TAU) / rate
        return sin(phase + 0.58 * sin(phase * 2.001)) * sin(Math.PI * x) ** 0.83
      })
    }
    for (const s of [-1, 1]) {
      air(0.01, 1.73, 1654, 206, 0.19, s * 0.76, 0.63, 0.04, 3)
      air(0.005, 2.21, 259, 941, 0.144, s * 0.47, 0.66, 0.42, 1.36)
      tone(0.25, 1.78, 257 + s * 1.9, 513 + s * 2.01, 0.069, s * 0.67, 0.74, 0.77)
    }
    flurry(0.03, 97, 1.34, 0.079, 1562, 2)
    for (let i = 0; i < 3; i++) {
      const t = [0.27, 0.863, 1.539][i]
      pass(t, 0.63, 0.261, 0.521, (i - 1) * -0.37, i === 1 ? -1 : 1)
      air(t, 0.53, 152, 63, 0.34, 0.17, 0.97, 0.048, 3.21)
      chime(t + 0.14, [622, 932, 1244][i], 1.38, 0.077, i === 0 ? 0.62 : -0.62)
    }
    pass(2.19, 0.44, 0.396, 0.66, 0, 1.29)
    const dive = knocks[0]
    tone(dive, 0.56, 101, 43, 0.6, 0, 0.031, 3.9, 12, 0.58)
    air(dive, 1.39, 266, 986, 0.41, 0.12, 0.68, 0.03, 2.17)
    for (const s of [-1, 1]) {
      air(dive + 0.06, 1.46, 3023, 1020, 0.24, 0.62 * s, 0.86, 0.182, 2.56)
      air(h + 0.02, 1.86, 386, 68, 0.54, 0.52 * s, 0.73, 0.041, 3.27)
      air(h + 0.051, 2.09, 2316, 491, 0.29, 0.78 * s, 0.81, 0.117, 2.53)
      air(h + 0.64, 1.24, 2147, 614, 0.18, 0.78 * s, 0.83, 0.389, 2.1)
    }
    tone(h + 0.022, 1.75, 123, 31, 0.55, 0, 0.011, 3.6, 9, 0.55)
    air(h, 0.676, 141, 73, 0.635, 0, 0.77, 0.062, 3.3)
    flurry(dive, 377, 2.456, 0.119, 1464, 2)
    flurry(h + 0.396, 116, 1.494, 0.126, 521, 2)
    for (let i = 0; i < 36; i++) {
      const x = rnd()
      air(
        h + x ** 1.24 * 1.22,
        0.12 + 0.28 * rnd(),
        855,
        146,
        0.172 * (1 - 0.5 * x),
        rndpan(),
        0.72,
        0.019,
        3.1
      )
    }
    for (let j = 0; j < 10; j++)
      chime(h + 0.074 + 0.121 * j, [622, 932, 1396, 1864, 2489][j % 5], 1.22, 0.054 - j * 0.003, rndpan())
  } else throw new RangeError('Unknown attack ' + spec.id)
  const delay = [0.0373, 0.04253, 0.04991, 0.05771, 0.0664, 0.0723, 0.0862, 0.0915].map(
    (d) => new Float32Array(Math.round(d * rate))
  )
  const stage = new Float64Array(delay.length)
  let leftDC = 0,
    rightDC = 0,
    energy = 0
  for (let i = 0; i < N; i++) {
    let sum = 0,
      a = 0,
      b = 0
    for (let j = 0; j < 8; j++) {
      const line = delay[j]
      stage[j] += 0.54 * (line[i % line.length] - stage[j])
      sum += stage[j]
      a += (j & 1 ? 1 : -1) * stage[j]
      b += (j & 2 ? 1 : -1) * stage[j]
    }
    for (let j = 0; j < 8; j++) {
      const line = delay[j]
      line[i % line.length] =
        (j & 1 ? L[i] : R[i]) * (j & 4 ? 0.276 : -0.276) + 0.73 * (stage[j] - sum * 0.25)
    }
    leftDC += 0.0029 * (L[i] - leftDC)
    rightDC += 0.0029 * (R[i] - rightDC)
    const taper = sat((N - i - 1) / (0.13 * rate))
    L[i] = tanh((L[i] - leftDC + a * 0.29) * 0.94) * taper
    R[i] = tanh((R[i] - rightDC + b * 0.29) * 0.94) * taper
    energy += L[i] * L[i] + R[i] * R[i]
  }
  const level = min(1.81, 0.144 / sqrt(energy / (N * 2)))
  for (const ch of [L, R]) for (let i = 0; i < N; i++) ch[i] = 0.86 * tanh(ch[i] * level * 1.21)
  return [L, R]
}
