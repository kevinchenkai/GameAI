import { V, spline, smooth, kick, bell, ramp, windowed, lerp } from './math.mjs'
import { ribbon } from './geometry.mjs'
import { flare } from './particles.mjs'
const paths = [
  [
    [
      0,
      [
        [0.154, 0.797, 0.181],
        [0.287, 0.771, 0.327],
        [0.431, 0.673, 0.582],
        [0.526, 0.542, 0.763],
        [0.558, 0.443, 0.964]
      ]
    ],
    [
      13,
      [
        [0.146, 0.816, 0.116],
        [0.298, 0.788, 0.341],
        [0.43, 0.659, 0.463],
        [0.54, 0.473, 0.837],
        [0.582, 0.357, 1.13]
      ]
    ],
    [
      25,
      [
        [0.24, 0.738, 0.354],
        [0.34, 0.678, 0.439],
        [0.471, 0.562, 0.593],
        [0.533, 0.469, 0.927],
        [0.591, 0.393, 1.464]
      ]
    ],
    [
      36,
      [
        [0.294, 0.611, 0.418],
        [0.447, 0.512, 0.749],
        [0.559, 0.401, 1.254],
        [0.581, 0.339, 1.664],
        [0.617, 0.313, 1.832]
      ]
    ]
  ],
  [
    [
      16,
      [
        [0.65, 0.417, 0.61],
        [0.718, 0.352, 1.17],
        [0.774, 0.272, 1.77],
        [0.786, 0.205, 2.274],
        [0.77, 0.181, 2.421]
      ]
    ],
    [
      23,
      [
        [0.648, 0.418, 0.964],
        [0.764, 0.283, 1.677],
        [0.776, 0.189, 2.14],
        [0.713, 0.164, 2.583],
        [0.58, 0.257, 2.532]
      ]
    ],
    [
      29,
      [
        [0.781, 0.244, 1.85],
        [0.713, 0.177, 2.331],
        [0.526, 0.286, 2.252],
        [0.369, 0.454, 1.65],
        [0.285, 0.618, 1.148]
      ]
    ],
    [
      36,
      [
        [0.656, 0.231, 2.132],
        [0.43, 0.332, 1.96],
        [0.289, 0.586, 1.345],
        [0.391, 0.616, 1.183],
        [0.615, 0.401, 1.717]
      ]
    ],
    [
      43,
      [
        [0.241, 0.527, 1.758],
        [0.355, 0.356, 2.107],
        [0.504, 0.267, 2.17],
        [0.65, 0.245, 2.442],
        [0.667, 0.329, 2.425]
      ]
    ],
    [
      49,
      [
        [0.216, 0.617, 1.441],
        [0.373, 0.589, 1.973],
        [0.562, 0.442, 2.464],
        [0.678, 0.238, 2.871],
        [0.461, 0.272, 2.65]
      ]
    ],
    [
      57,
      [
        [0.158, 0.591, 1.484],
        [0.277, 0.626, 1.596],
        [0.496, 0.473, 2.188],
        [0.663, 0.285, 2.494],
        [0.567, 0.169, 2.638]
      ]
    ]
  ],
  [
    [
      33,
      [
        [0.58, 0.252, 2.634],
        [0.632, 0.273, 2.431],
        [0.699, 0.371, 2.18],
        [0.724, 0.466, 1.873],
        [0.718, 0.49, 1.661]
      ]
    ],
    [
      39,
      [
        [0.716, 0.521, 1.163],
        [0.647, 0.388, 1.594],
        [0.494, 0.276, 2.04],
        [0.352, 0.239, 2.46],
        [0.286, 0.273, 2.611]
      ]
    ],
    [
      46,
      [
        [0.663, 0.598, 1.228],
        [0.536, 0.522, 1.549],
        [0.364, 0.403, 1.89],
        [0.28, 0.236, 2.31],
        [0.429, 0.22, 2.281]
      ]
    ],
    [
      53,
      [
        [0.704, 0.618, 0.974],
        [0.527, 0.535, 1.215],
        [0.376, 0.403, 1.66],
        [0.285, 0.258, 2.11],
        [0.331, 0.199, 2.383]
      ]
    ],
    [
      58,
      [
        [0.764, 0.553, 1.043],
        [0.537, 0.534, 1.26],
        [0.367, 0.422, 1.719],
        [0.29, 0.32, 2.132],
        [0.263, 0.236, 2.6]
      ]
    ]
  ],
  [
    [
      35,
      [
        [0.791, 1.21, 0.819],
        [0.774, 1.09, 1.023],
        [0.771, 1.02, 1.242],
        [0.77, 0.985, 1.462],
        [0.761, 0.914, 1.671]
      ]
    ],
    [
      39,
      [
        [0.804, 1.15, 0.987],
        [0.783, 0.944, 1.198],
        [0.727, 0.677, 1.766],
        [0.654, 0.511, 2.203],
        [0.575, 0.398, 2.753]
      ]
    ],
    [
      43,
      [
        [0.529, 0.697, 1.132],
        [0.672, 0.568, 1.478],
        [0.767, 0.431, 1.861],
        [0.813, 0.327, 2.221],
        [0.839, 0.218, 2.53]
      ]
    ],
    [
      49,
      [
        [0.293, 0.725, 1.392],
        [0.416, 0.725, 1.45],
        [0.633, 0.547, 1.884],
        [0.759, 0.319, 2.793],
        [0.751, 0.196, 3.017]
      ]
    ],
    [
      57,
      [
        [0.276, 0.669, 1.597],
        [0.388, 0.694, 1.81],
        [0.562, 0.537, 2.138],
        [0.746, 0.311, 2.706],
        [0.72, 0.144, 3.111]
      ]
    ]
  ]
]
export const impactFrames = [68, 72, 76, 80]
export const green = [0.669, 1, 0.228],
  lilac = [0.611, 0.289, 1]
export function sickle(fx, i, target, p) {
  const keys = paths[i].map(([f, list]) => [f, list.map((q) => fx.view.at(...q))])
  const { g, set } = ribbon(fx, 136, 16)
  const blade = fx.draw(
    g,
    'mesh.vert',
    'blade.frag',
    { phase: i * 0.991, ignite: 0, alpha: 1 },
    'solid'
  )
  const core = flare(fx, green, 0.777, 0.693, false),
    shine = flare(fx, i % 2 === 0 ? lilac : green, 0.281, -0.431, false)
  const birth = keys[0][0],
    drop = impactFrames[i],
    sign = i < 2 ? -1 : 1
  const tangent = V(),
    normal = V(),
    binormal = V(),
    a = V(),
    b = V(),
    eye = V(0.014, 0.382, 0.925).normalize()
  function arc(f) {
    let first = keys[0],
      next = first
    for (const entry of keys) {
      next = entry
      if (entry[0] >= f) break
      first = entry
    }
    const t = first === next ? 0 : smooth(first[0], next[0], f)
    return first[1].map((p, j) => p.clone().lerp(next[1][j], t))
  }
  for (let j = 0; j < 121; j++) {
    const r = fx.rng
    const f = lerp(birth, i === 0 ? 32 : 56, r())
    const q = spline(arc(f), r())
    p.burst(q, f, 1, {
      spread: 0.19,
      delay: 0,
      power: 1.613,
      size: 0.018,
      life: 0.541,
      rise: 0.713,
      speed: 1.163,
      g: 3.66,
      tint: j % 3 ? green : lilac,
      stretch: 0.011
    })
    if (j % 4 === 0)
      p.chips(q, f, 1, { size: 0.097, speed: 1.613, rise: 1.603, life: 1.059, gravity: 5.241 })
  }
  fx.on((f) => {
    const open = i === 0 ? smooth(38, 27, f) : smooth(birth, birth + 3.3, f) * smooth(61, 57, f)
    const descend = windowed(58.5, 62.6, drop + 2, drop + 8, f)
    const alpha = Math.max(open, descend)
    blade.visible = alpha > 0.016
    if (!blade.visible) {
      core(target, 0, 0)
      shine(target, 0, 0)
      return
    }
    const points = arc(f)
    const k = ramp(60, drop, f)
    const contact = kick(f - drop, 4.66)
    const up = 2.974 * (1 - k * k)
    const out = ramp(drop, drop + 7.3, f)
    const rise = smooth(57, 61, f)
    const bend = sign * (i > 1 ? 1.47 : 0.514)
    const cut = [
      V(0, -0.17, 0),
      V(bend * 0.334, 0.89, 0.048),
      V(bend * 0.67, 1.9, -0.214),
      V(bend, 2.874, -0.33),
      V(bend * 1.14, 3.222, -0.232)
    ]
    for (let j = 0; j < 5; j++) {
      const end = cut[j]
      end.multiplyScalar(0.307 + 0.693 * k)
      end.x += sign * 0.755 * (1 - k)
      end.y += up * (0.864 + 0.062 * i) - out * out * 3.8
      end.z -= 1.73 * (1 - k)
      end.add(target)
      points[j].lerp(end, rise)
    }
    const bright = [10, 24, 37, 42][i]
    const width = [0.275, 0.379, 0.282, 0.401][i] * (1 + 0.262 * smooth(58, 63, f))
    const head = bell(f - bright, 5.53) + bell(f - 47, 3.211) * 0.26
    const twist = lerp(0.349, 0.761, bell(f - 40, 5.47))
    blade.u.ignite.value = 0.426 * head + 0.861 * contact
    set((t, u, q, j, l) => {
      if (!l) {
        const z = spline(points, t - 0.001, a)
        const y = spline(points, t + 0.001, b)
        tangent.subVectors(y, z).normalize()
        normal.crossVectors(tangent, eye).normalize()
        normal.applyAxisAngle(tangent, 0.168 + 0.433 * Math.sin(i + 4.627 * t + f * 0.101) * twist)
        binormal.crossVectors(tangent, normal).normalize()
        spline(points, t, a)
      }
      const w =
        width *
        alpha *
        Math.pow(Math.max(0.000001, Math.sin(Math.PI * t)), 0.693) *
        (0.93 + 0.13 * Math.sin(t * 7.991 + i))
      const thickness =
        (0.071 * Math.sin(u * Math.PI) + 0.046 * Math.sin(u * 2.27 * Math.PI)) *
        (0.5 + 0.5 * Math.cos(0.35 + 3 * t))
      return q
        .copy(a)
        .addScaledVector(normal, w * (u - 0.5))
        .addScaledVector(binormal, thickness * w)
    })
    g.computeVertexNormals()
    core(points[4], (head * 2.46 + 0.511 * open) * smooth(51, 46, f), 0.987)
    shine(points[0], descend * 0.526 + head * 0.276, 1.061)
  })
}
