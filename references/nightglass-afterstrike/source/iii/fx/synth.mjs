export function synth(spec, sampleRate = 48000, seed = 2620921) {
  const rate = sampleRate,
    N = Math.round(rate * (spec.count / spec.rate + 0.44)),
    L = new Float32Array(N),
    R = new Float32Array(N)
  const TAU = Math.PI * 2,
    { exp, sin, cos, sqrt, log, max, min, tanh } = Math
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const bipolar = () => 2 * rnd() - 1,
    sat = (x) => min(1, max(0, x)),
    rndpan = () => bipolar() * 0.91
  const g = (t, d, a, k) => sat(t / a) * exp((-k * t) / d) * sat((d - t) / min(0.039, d * 0.24))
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
    tone(
      at - span * 0.43,
      span * 0.8,
      556 * pitch,
      97 * pitch,
      amp * 0.3,
      pan,
      0.34 * span,
      1.9,
      0,
      1.96
    )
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
  const [start, a, b, c, finish] = spec.cadence
  const hits = spec.accents
  const control = (x, lo = 0, hi = 1) => min(hi, max(lo, x))
  function string(t, f, amp, p, decay = 0.979, hold = 0.62) {
    const size = Math.round(rate / f)
    const line = Float64Array.from({ length: size }, bipolar)
    let j = 0,
      prev = 0
    voice(t, hold, p, amp, (s) => {
      const y = line[j]
      line[j] = (prev * 0.36 + y * 0.64) * decay
      j = (j + 1) % size
      prev = y
      return g(s, hold, 0.0015, 1.17) * y
    })
  }
  function scrape(at, d, f, power, p) {
    air(at, d, f * 2, 0.63 * f, power, p, 1.21, 0.008, 2.4)
    air(at + 0.005, d * 0.8, 430, 130, power * 0.65, p, 0.9, 0.012, 2)
    for (let i = 0; i < 30; i++) {
      const u = rnd()
      const pitch = f * (0.73 + rnd() * 0.72)
      air(
        at + u * d,
        0.015 + 0.036 * rnd(),
        pitch * 2,
        0.6 * pitch,
        power * 0.6 * (1 - u),
        control(p + 0.43 * bipolar(), -0.9, 0.9),
        2.84,
        0.001,
        4
      )
    }
  }
  function crush(at, amp, pitch = 1, pan = 0) {
    tone(at, 0.24, 350 * pitch, 63 * pitch, amp * 0.6, pan, 0.0018, 4.3, 51, 3.2)
    air(at, 0.069, 4300 * pitch, 309 * pitch, 0.71 * amp, pan, 1.23, 0.0008, 5)
    air(at + 0.004, 0.29, 320 * pitch, 74 * pitch, 0.56 * amp, pan, 0.85, 0.007, 3.7)
    tone(at + 0.004, 0.43, 105 * pitch, 39 * pitch, 0.42 * amp, pan, 0.008, 3.8, 17, 0.92)
  }

  function rush(t, span, pitch, level, dir, rt = 0.39, ring = 0.1) {
    const dots = 22
    for (let i = 0; i < dots; i++) {
      const u = i / (dots - 1),
        v = sin(Math.PI * u) ** 2.9,
        pt = t + span * (u - 0.58)
      const pan = dir * (u - 0.5) * 1.71
      const a = (level * (0.02 + 0.98 * v)) / sqrt(dots)
      air(
        pt,
        0.48 * span,
        pitch * (2.01 - u * 1.33),
        pitch * (1.06 - u * 0.62),
        a,
        pan,
        1.72,
        0.06 * span,
        4.1
      )
      air(
        pt,
        0.7 * span,
        1.4 * pitch * (0.35 + rt * v),
        0.15 * pitch,
        a * 0.61,
        pan,
        0.72,
        0.13 * span,
        2.83
      )
      air(pt, 0.39 * span, 89 + pitch * 0.18, 65, a * 0.94, 0.55 * pan, 1.4, 0.045 * span, 2.9)
    }
    let ph = 0
    voice(t - span * 0.57, span * 1.15, 0, level * ring, (t, x) => {
      const f = pitch * 0.3 * (1.02 - 0.38 * tanh(7 * (x - 0.47)))
      ph += (f * TAU) / rate
      return cos(ph + sin(ph * 1.773) * 0.6) * sin(Math.PI * x) ** 3
    })
  }
  if (spec.id === 'razor-noon') {
    rush(hits[0], 0.37, 1670, 0.64, 1, 0.5, 0.15)
    rush(hits[2], 0.512, 970, 0.68, -1, 0.85, 0.22)
    rush(b - 0.083, 0.57, 552, 1, 1, 0.8, 0.25)
    rush(c - 0.065, 0.756, 2350, 0.77, -1)
    air(0.045, 2.57, 4425, 1227, 0.105, -0.17, 0.71, 0.32, 0.66)
    const skips = hits.slice(0, 8)
    const notes = [244, 818, 623, 950, 361, 749, 628, 453]
    for (let i = 0; i < skips.length; i++) {
      const t = skips[i],
        f = notes[i],
        p = [-0.32, 0.5, -0.41, 0.68, -0.18, 0.35, -0.32, 0.1][i],
        hit = i === 4
      const u = hit ? 1.24 : i === 0 ? 0.56 : 0.76
      pass(
        t - 0.032,
        hit ? 0.49 : 0.235,
        u * 0.39,
        hit ? 0.48 : 0.8 + 0.56 * rnd(),
        p * 0.45,
        p < 0 ? -1.44 : 1.44
      )
      tone(t - 0.047, 0.18, f * 2.1, f * 0.57, 0.08 * u, p, 0.035, 1.8, 0, 2.3)
      ring(t, f, 0.125 * u, p, 0.76, [1, 2.32, 3.84, 4.62, 7.13])
      scrape(t, 0.175, f * 2, 0.225 * u, p)
      crush(t, (hit ? 0.54 : 0.17) * u, hit ? 0.88 : 1.52, p)
      flurry(t, 31, 0.26, 0.077, 2647, 2)
    }
    rush(hits[5], 0.279, 1251, 0.734, 1, 0.6, 0.115)
    kick(c, 0.448, 1.18)
    flurry(c, 97, 0.311, 0.15, 941, 2)
    air(c + 0.16, finish - c - 0.143, 92, 2310, 0.21, 0.1, 1.31, finish - c - 0.19, 0.22)
    const span = hits[9] - hits[8]
    for (let i = 0; i < 14; i++) {
      const x = i / 13,
        p = -0.64 * cos(3.14159 * (x ** 1.67 * 3.73 + 0.03)),
        t = finish + span * x ** 1.06
      crush(t, 0.09 + 0.165 * rnd(), 1.74 - 0.92 * x, p)
      ring(t, 635 - 319 * x, 0.145, p, 0.8)
      flurry(t, 14, 0.28, 0.09, 3876 - 1410 * x, 0)
    }
    kick(finish, 0.72, 0.95)
    rush(finish + 0.21, 0.73, 1370, 0.65, 1)
    rush(finish + span * 0.66, 0.64, 968, 0.56, -1)
    kick(finish + span, 0.56, 1.09)
    rubble(finish + span * 0.5, 59, 1.34)
    air(finish, 1.45, 1822, 538, 0.26, -0.36, 0.74, 0.09, 2.65)
  } else if (spec.id === 'slipstitch') {
    rush(0.116, 0.29, 875, 0.36, 1, 0.8, 0.09)
    rush(a, 0.366, 2200, 0.65, -1)
    rush(b - 0.083, 0.56, 1147, 0.76, 1, 0.76, 0.17)
    air(b, 0.83, 3531, 822, 0.145, -0.41, 1.3, 0.095, 0.67)
    for (let i = 0; i < 46; i++) {
      const x = i / 45
      air(b + 0.45 * x, 0.034, 3571 + 1859 * rnd(), 1705, 0.092, 1.2 * x - 0.6, 0.82, 0.002, 3)
    }
    rush(c - 0.226, 0.754, 1825, 0.645, -1, 0.62, 0.086)
    const last = finish + 0.067
    for (const [i, t] of hits.slice(0, 5).entries()) {
      const p = [-0.55, 0.54, -0.62, 0.41, 0.03][i],
        f = [274, 526, 420, 748, 339][i]
      pass(t, 0.235, 0.37, 1.32, p * 0.45, -p * 2.1)
      string(t, f, 0.39, p, 0.991, 0.7)
      chime(t + 0.008, f * 3, 0.55, 0.084, p)
      crush(t, 0.22, i === 4 ? 1.05 : 1.61, p)
    }
    rush(hits[4], 0.44, 792, 0.93, 1, 0.82, 0.19)
    air(b, 0.49, 4211, 863, 0.28, -0.07, 1.12, 0.013, 1.97)
    for (let i = 0; i < 7; i++) {
      const t = hits[5 + i],
        p = -0.32 + i * 0.125 + (i % 2 ? 0.072 : -0.08)
      const f = [277, 415, 311, 467, 553, 622, 831][i]
      string(t, f, 0.37, p, 0.994, 0.53)
      ring(t, 0.74 * f, 0.083, p, 0.36, [1, 3.12, 4.3])
      air(t - 0.064, 0.17, 4844, 900, 0.19, p, 0.94, 0.053, 2.07)
      crush(t, 0.12, 1.9 - (0.8 * i) / 6, p)
      flurry(t, 12, 0.087, 0.086, 3800, 1)
    }
    tone(c - 0.05, finish - c + 0.07, 103, 222, 0.095, 0.05, 0.128, 0.77, 0, 1.69)
    air(c + 0.01, finish - c - 0.036, 216, 3870, 0.16, -0.03, 1.81, finish - c - 0.106, 0.035)
    pass(finish - 0.026, 0.23, 0.72, 1.16, -0.09, 1.78)
    kick(finish, 0.74, 1.04)
    rush(last + 0.18, 0.698, 2344, 0.62, -1, 0.85, 0.07)
    for (let i = 0; i < 12; i++) {
      const z = i / 11,
        t = last + 0.294 * z ** 1.16,
        p = 0.78 - 1.56 * z
      crush(t, 0.112, 1.11 + 1.55 * z, p)
      string(t, 781 - 538 * z, 0.238, p, 0.971)
      chime(t, 1479 + 640 * rnd(), 0.72, 0.076, p)
    }
    flurry(last, 236, 1.03, 0.147, 2836, 1)
    rubble(last, 42, 1.06)
    pass(last + 0.3, 0.48, 0.26, 0.69, 0.15, -1.24)
  } else if (spec.id === 'afterbell') {
    function bronze(at, f, power, p) {
      const ratios = [
        0.499, 1, 1.184, 1.486, 2.01, 2.614, 2.965, 3.69, 4.13, 4.61, 5.37, 6.09, 6.83, 8.41, 11.3,
        14.83
      ]
      const strengths = [
        0.44, 0.68, 0.34, 0.44, 0.4, 0.34, 0.14, 0.12, 0.088, 0.095, 0.088, 0.065, 0.048, 0.043, 0.029,
        0.016
      ]
      for (let i = 0; i < ratios.length; i++) {
        const freq = f * ratios[i],
          hold = 6.15 / (1 + 0.42 * ratios[i]),
          v = strengths[i] * power
        for (const side of [-1, 1]) {
          const hz = freq + side * (0.27 + freq * 0.00172)
          tone(
            at + 0.0013 * rnd(),
            hold,
            hz * 1.003,
            hz,
            v * 0.454,
            p + 0.27 * side,
            0.0023,
            4.21,
            81,
            0.037
          )
        }
      }
      crush(at, 0.54 * power, 0.88, p)
      for (const [harm, strength] of [
        [3.025, 0.196],
        [4.054, 0.19],
        [5.34, 0.175],
        [6.71, 0.148],
        [9.14, 0.087],
        [11.833, 0.061],
        [17.76, 0.044]
      ]) {
        const fr = f * harm
        tone(at, 4.53 / (1 + 0.05 * harm), fr * 1.0016, fr, strength * power, p, 0.0019, 4.7, 38, 0.016)
        tone(
          at + 0.002,
          3.13 / (1 + 0.06 * harm),
          fr * 0.996,
          fr * 0.996,
          strength * 0.63 * power,
          -p,
          0.0031,
          4.1
        )
      }
      ring(at, 1002, 0.115 * power, p, 0.32, [1, 1.123, 1.863, 4.11])
    }
    for (const side of [-1, 1]) {
      air(start, 4.8, 347, 179, 0.116, side * 0.72, 0.73, 0.31, 1.1)
      tone(0.013, a - 0.01, 50 + side * 1.3, 122, 0.24, side * 0.21, 0.52, 0.44, 0, 0.22)
    }
    flurry(0.02, 37, 0.5, 0.091, 1178, 2)
    pass(a - 0.132, 0.72, 0.45, 0.34, -0.17, 1.15)
    bronze(a, 171, 0.95, -0.21)
    kick(a, 0.52, 0.85)
    air(a, 0.94, 277, 1614, 0.39, 0.32, 0.81, 0.043, 2.01)
    flurry(a + 0.1, 162, 0.79, 0.12, 1571, 2)
    rush(hits[1], 0.43, 1250, 0.47, 1, 0.51, 0.11)
    ring(hits[1], 738, 0.18, 0.42, 0.87)
    bronze(b, 153, 0.79, 0.29)
    for (let i = 0; i < 10; i++) {
      const u = i / 9,
        p = 0.76 - u * 1.5,
        t = b + u * (hits[4] - b)
      tone(t, 0.39, 76 + 38 * rnd(), 200 + 150 * rnd(), 0.047, p, 0.012, 2.8, 11, 0.91)
      air(t, 0.43, 460, 2400, 0.164, p, 0.78, 0.047, 2.29)
      chime(t + 0.07, 526 * [1, 1.2, 1.5, 1.8, 2][i % 5], 0.64, 0.074, p)
    }
    for (let i = 0; i < 80; i++) {
      const f = 687 + 2210 * rnd()
      tone(c + rnd() * 0.587, 0.12, f * 0.64, f, 0.043, rndpan(), 0.014, 2.81, 13, 0.035)
    }
    air(finish - 0.176, 0.18, 1069, 105, 0.37, 0.1, 0.74, 0.117, 0.45)
    for (let i = 0; i < 59; i++) {
      const g = rnd(),
        t = c + 0.074 + g * 0.77,
        p = rndpan() * 0.46
      air(t, 0.41, 1121 + 501 * rnd(), 233, 0.101, p, 0.75, 0.045, 2.7)
      tone(t, 0.14, 471 + 210 * rnd(), 1408 + 1201 * rnd(), 0.039, p, 0.0021, 5.27)
    }
    bronze(finish, 88, 1.05, 0.036)
    crush(hits[7], 0.726, 0.91, -0.08)
    rush(hits[7], 0.512, 822, 0.66, 1, 0.77, 0.11)
    kick(finish + 0.02, 0.85, 0.88)
    rush(finish + 0.169, 0.94, 640, 0.68, 1)
    for (const s of [-1, 1]) {
      air(finish + 0.067, 1.86, 1637, 276, 0.41, s * 0.7, 0.77, 0.119, 1.96)
      air(finish + 0.09, 1.6, 211, 67, 0.46, s * 0.39, 0.66, 0.024, 2.6)
    }
    flurry(finish + 0.036, 298, 1.48, 0.142, 1149, 2)
    for (let i = 0; i < 31; i++)
      air(finish + rnd() * 0.83, 0.34, 730 * rnd() + 69, 65, 0.166, rndpan(), 1.08, 0.022, 3.4)
  } else if (spec.id === 'crownfall') {
    function link(t, f, p, power, length = 0.27) {
      const ratio = [1, 1.393, 2.21, 2.912, 4.75, 6.08, 8.171]
      ring(t, f, power * 0.46, p, length, ratio)
      ring(t + 0.004, 1.189 * f, power * 0.345, p, length * 0.66, [1, 1.321, 1.84, 2.37, 3.19, 4.79])
      air(t, 0.045, 6533, 1105, 0.44 * power, p, 1.55, 0.0007, 5.8)
      air(t + 0.002, 0.13, 1833, 490, 0.53 * power, p, 2.08, 0.0014, 5.37)
      tone(t, 0.14, 452, 158, power * 0.24, p, 0.0024, 4.23, 78, 1.26)
    }
    const positions = [-0.68, 0.66, 0.74, -0.72]
    air(0.003, 1.71, 176, 380, 0.28, 0.22, 0.78, 0.32, 0.85)
    air(0.002, 1.83, 541, 124, 0.32, -0.19, 0.62, 0.23, 0.87)
    for (let h = 0; h < 4; h++) {
      const p = positions[h],
        offset = h * 0.055 + 0.02,
        length = [0.72, 0.64, 1.07, 1.22][h]
      for (let i = 0; i < 18; i++) {
        const x = (i + rnd() * 0.43) / 18
        const t = offset + length * (1 - (1 - x) ** 1.34)
        link(t, (605 + 373 * rnd()) * (1 - 0.41 * x), p * (1 - 0.68 * x), 0.069 + 0.092 * x, 0.195)
      }
      scrape(offset + 0.04, 0.36, 602, 0.102, p)
      air(offset, 0.67, 5302, 1020, 0.074, p, 0.86, 0.1, 0.66)
    }
    for (let i = 0; i < 3; i++) {
      const t = hits[i],
        p = [0.26, -0.24, 0][i]
      pass(t - 0.068, 0.38, 0.47, 0.79, p, -p * 3.13)
      link(t, 232 + 61 * i, p, 0.59, 0.75)
      crush(t, 0.64, 0.87 + 0.068 * i, p)
      kick(t, 0.38 + 0.107 * i, 1.28 - 0.146 * i)
      ring(t, 149 + 23 * i, 0.226, p, 1.13, [1, 1.47, 2.131, 2.346, 3.78, 4.194, 5.7, 8.07])
      flurry(t, 52, 0.33, 0.105, 3480, 0)
    }
    const copper = [212, 318, 425, 636]
    for (let h = 0; h < 4; h++) {
      const t = hits[3 + h],
        span = [15, 15, 22, 22][h] / 24,
        p = positions[h]
      link(t, 876 + 121 * h, p, 0.164, 0.48)
      for (let j = 0; j < 36; j++) {
        const u = j / 35,
          loc = p * (1 - 0.67 * u),
          w = sin(3.14159 * u)
        const at = t + span * u
        air(at, 0.125, 1281 + 3022 * u, 924 + 792 * u, 0.013 + 0.051 * w, loc, 1.22, 0.014, 2.46)
        if (j % 2 === 0)
          link(at, (581 + 421 * u + 130 * rnd()) * (1 + 0.09 * h), loc, 0.04 + 0.058 * w, 0.096)
        if (j % 5 === 0)
          tone(
            at,
            0.205,
            copper[h] * (0.9 + u),
            copper[h] * (1 + u),
            0.022 + 0.024 * w,
            loc,
            0.016,
            3.88,
            0,
            0.4
          )
      }
      tone(t, span, copper[h] * 0.47, copper[h], 0.091, p * 0.29, span * 0.83, 0.19, 0, 0.56)
      ring(t + span, copper[h], 0.166, p * 0.38, 0.83, [1, 2.01, 2.987, 4.06, 5.117])
      flurry(t + span - 0.025, 20, 0.29, 0.079, 3395, 0)
    }
    const p0 = hits[3]
    tone(p0, c - p0, 39, 75, 0.219, 0, c - p0 - 0.25, 0.2, 0, 0.81)
    air(p0, c - p0, 129, 491, 0.35, 0.02, 0.82, c - p0 - 0.17, 0.28)
    for (let j = 0; j < 6; j++) {
      const at = (52 + 4.6 * j) / 24
      chime(at, 624 * [1, 1.5, 1.2, 2, 1.5, 2.4][j], 0.65, 0.048, (j - 2.5) * 0.18)
      flurry(at, 26, 0.38, 0.066, 2792, 0)
    }
    air(c - 0.198, 0.254, 3067, 177, 0.41, -0.046, 0.81, 0.115, 1.55)
    link(c, 453, 0.05, 0.39, 0.18)
    pass(finish - 0.018, 0.26, 0.62, 0.36, 0.09, 0.64)
    kick(finish, 1.42, 0.818)
    crush(finish + 0.008, 1.27, 0.786)
    ring(finish + 0.013, 124, 0.334, 0, 1.32, [1, 1.115, 1.876, 2.63, 3.55, 4.19, 6.8])
    tone(finish + 0.02, 1.6, 96, 33, 0.47, 0.012, 0.031, 3.4, 9, 0.56)
    for (let i = 0; i < 4; i++) {
      const at = finish + 0.03 + i * 0.039,
        p = positions[i]
      scrape(at, 0.36, 451, 0.38, p)
      crush(at, 0.32, 1.12 + 0.132 * i, p)
      air(at, 0.69, 1209, 106, 0.19, p, 0.89, 0.015, 2.408)
      for (let j = 0; j < 13; j++) {
        const k = rnd()
        link(
          at + 0.11 + 0.88 * k ** 1.57,
          295 + 718 * rnd(),
          p * (0.28 + 0.74 * k),
          (0.184 - 0.135 * k) * (0.4 + 0.49 * rnd()),
          0.41
        )
      }
    }
    air(finish + 0.036, 1.14, 345, 61, 0.734, 0, 0.84, 0.09, 3.07)
    flurry(finish + 0.035, 274, 1.23, 0.164, 2221, 0)
    rubble(finish + 0.11, 135, 1.13)
    rush(finish + 0.235, 0.678, 721, 0.641, 1, 0.37, 0.14)
    crush(hits[9], 0.53, 0.72, -0.22)
    kick(hits[9], 0.346, 1.12)
    rubble(hits[9], 36, 0.73)
  } else if (spec.id === 'split-second') {
    air(0, 0.956, 276, 2320, 0.15, 0.09, 0.75, 0.683, 0.59)
    tone(0, 0.923, 212, 419, 0.101, -0.07, 0.715, 0.36, 0, 0.31)
    for (let i = 0; i < 5; i++) {
      const t = hits[i],
        pan = [-0.19, 0.31, -0.42, 0.45, -0.03][i],
        vol = [0.43, 0.52, 0.87, 0.79, 0.54][i]
      const f = [639, 521, 687, 422, 611][i]
      pass(t, 0.48, vol, 0.836 + 0.34 * rnd(), pan * 0.24, -pan * 3.53)
      rush(t, 0.586, 1152 + 510 * rnd(), vol, pan < 0 ? 1 : -1, 0.73, 0.157)
      tone(t - 0.128, 0.363, f * 3.3, f * 0.55, 0.144 * vol, pan, 0.105, 2.222, 0, 1.4)
      tone(t - 0.025, 0.221, f * 0.9, f * 0.13, 0.39 * vol, pan, 0.012, 3.8, 15, 2.3)
      air(t, 0.22, 6624, 934, 0.19, pan, 0.97, 0.0037, 3.21)
      ring(t + 0.011, f, 0.132 * vol, pan, 0.8, [1, 1.457, 2.81, 3.61, 4.82])
      flurry(t, 37, 0.435, 0.083, 3320, 0)
    }
    for (const p of [-0.56, 0.56]) {
      tone(b - 0.14, 0.663, 552 + p, 554 + p, 0.051, p, 0.32, 0.35)
      tone(b - 0.14, 0.663, 738 + p, 739 + p, 0.049, -p, 0.35, 0.42)
    }
    const shift = hits[5]
    rush(shift, 0.308, 2779, 0.612, -1, 0.44, 0.16)
    tone(shift, 0.21, 621, 133, 0.158, -0.13, 0.006, 4.9, 24, 1.41)
    for (let i = 0; i < 4; i++) {
      const t = hits[i + 6],
        p = [-0.33, 0.13, 0.31, -0.04][i],
        f = [212, 319, 422, 161][i]
      air(t - 0.114, 0.144, 340, 4216, 0.451, p, 0.91, 0.093, 0.27)
      pass(t - 0.028, 0.204, 0.613, 0.53 + 0.083 * i, p * 0.7, -1.5 * p)
      crush(t, 0.741, 0.92 + 0.131 * i, p)
      ring(t, f, 0.206, p, 1.1, [1, 1.763, 2.18, 3.08, 4.19, 7.51])
      air(t, 0.44, 2330, 173, 0.39, p, 0.86, 0.0011, 3.23)
      flurry(t, 58, 0.43, 0.127, 3192, 0)
      kick(t, i === 0 ? 0.78 : 0.47, 1.12 - 0.067 * i)
    }
    kick(finish, 0.894, 0.816)
    scrape(finish, 0.754, 381, 0.28, -0.12)
    rubble(finish + 0.004, 148, 0.965)
    air(finish + 0.014, 1.67, 371, 68, 0.531, -0.061, 0.88, 0.052, 2.88)
    tone(finish, 0.98, 103, 37, 0.275, 0, 0.043, 3.71, 8, 0.35)
    for (let i = 0; i < 3; i++) {
      const t = hits[10 + i],
        p = [-0.39, 0.18, 0.36][i]
      crush(t, 0.52 - 0.064 * i, 0.79 + 0.03 * i, p)
      air(t, 0.88, 278, 78, 0.27, p, 0.81, 0.01, 3.34)
      ring(t, 495 + 147 * i, 0.124 - 0.022 * i, p, 1.28, [1, 2.713, 4.14])
      rubble(t, 32, 1.32)
    }
  } else throw Error('Unknown attack ' + spec.id)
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
  const level = min(1.81, 0.137 / sqrt(energy / (N * 2)))
  for (const ch of [L, R]) for (let i = 0; i < N; i++) ch[i] = 0.86 * tanh(ch[i] * level * 1.21)
  return [L, R]
}
