import { V, smooth, kick, rad } from '../fx/math.mjs'
const tracks = [
  [
    [0, 0, 0, 0, 0, 0],
    [39, 0, 0.12, 0, 0.021, 0.009],
    [79, 0, 0.17, 0, 0.056, 0.015],
    [87, 0, -0.21, 0, -0.012, 0.012],
    [120, 0, -0.27, 0, 0.014, 0.006]
  ],
  [
    [0, -0.3, -0.16, 0.21, 0.02, 0],
    [23, 0.16, -0.09, 0.05, 0.025, 0.008],
    [45, -0.05, 0.13, -0.16, 0.021, 0.011],
    [65, 0.02, 0.19, -0.26, 0.028, 0.014],
    [94, 0, 0.17, -0.1, 0.013, 0.006],
    [120, -0.06, -0.03, 0, 0.013, -0.004]
  ],
  [
    [18, -0.27, -0.07, 0.11, 0.008, 0.002],
    [57, 0.08, 0.11, -0.12, 0.041, -0.01],
    [78, 0.21, 0.12, -0.13, 0.051, -0.012],
    [99, 0.05, 0.04, 0.07, 0.012, 0.005],
    [120, 0, 0.023, 0.08, 0.012, 0.007]
  ],
  [
    [0, -0.09, 0, 0, 0.018, 0],
    [25, 0.05, 0.16, 0.02, 0.018, 0.017],
    [55, 0.11, 0.19, 0, 0.009, 0.027],
    [84, 0.03, -0.081, 0.02, 0.032, 0.011],
    [120, -0.07, -0.17, 0, 0.053, -0.021]
  ],
  [
    [0, -0.06, 0.01, 0, 0.003, 0.001],
    [24, 0.01, 0.09, 0, 0.02, 0.011],
    [61, 0.12, 0.13, 0, 0.01, 0.019],
    [81, 0.18, 0.15, 0, 0.024, 0.016],
    [100, 0.13, -0.021, 0, -0.006, 0.012],
    [135, 0.02, -0.115, 0, 0.018, 0.004],
    [162, 0, -0.13, 0, 0.022, 0]
  ]
]
const jolts = [
  [
    [16, 0.018],
    [29, 0.022],
    [36, 0.03],
    [84, 0.128],
    [97, 0.025]
  ],
  [
    [22, 0.037],
    [30, 0.027],
    [41, 0.045],
    [52, 0.035],
    [59, 0.039],
    [77, 0.062],
    [86, 0.048],
    [102, 0.031],
    [112, 0.075]
  ],
  [
    [28, 0.024],
    [33, 0.044],
    [43, 0.034],
    [51, 0.022],
    [61, 0.04],
    [87, 0.045],
    [94, 0.065]
  ],
  [
    [10, 0.018],
    [24, 0.016],
    [42, 0.018],
    [68, 0.05],
    [72, 0.041],
    [76, 0.051],
    [80, 0.043],
    [85, 0.085],
    [91, 0.038],
    [103, 0.034]
  ],
  [
    [13, 0.048],
    [42, 0.051],
    [98, 0.092],
    [103, 0.066],
    [112, 0.032]
  ]
]
export function positionCamera(camera, shot, opt, aspect) {
  const { spec, view, frame: f } = shot
  const i = spec.index,
    { dist, height, angle, fov } = view
  const track = tracks[i]
  const target = V(0, height, 0)
  let scale = 0,
    pan = 0,
    shake = 0
  if (opt.motion !== false) {
    const k = track.findIndex((a) => a[0] >= f),
      b = track[k < 0 ? track.length - 1 : k],
      a = track[Math.max(0, k - 1)]
    const u = a === b ? 0 : smooth(a[0], b[0], f)
    const m = (j) => a[j] + (b[j] - a[j]) * u
    target.add(V(m(1), m(2), m(3)))
    scale = m(4)
    pan = m(5)
    for (const [at, v] of jolts[i]) shake += v * kick(f - at, 3.6) * smooth(-0.11, 0.39, f - at)
    shake *= opt.shake ?? 1
    target.x += shake * Math.sin(f * 1.61)
    target.y += shake * Math.cos(f * 1.339)
  }
  const theta = (opt.orbit ?? 0) + pan
  const el = Math.min(1.49, Math.max(0.13, angle + (opt.pitch ?? 0)))
  const r = (dist * (1 - scale)) / (opt.zoom ?? 1)
  camera.position
    .copy(target)
    .add(V(r * Math.cos(el) * Math.sin(theta), r * Math.sin(el), r * Math.cos(el) * Math.cos(theta)))
  camera.aspect = aspect
  const fit = aspect < 1.77778 ? Math.min(2.13, 1.77778 / aspect) : 1
  camera.fov = (2 * Math.atan(Math.tan(fov * rad * 0.5) * fit)) / rad
  camera.near = 0.18
  camera.far = 140
  if (opt.jitter) {
    const [x, y, w, h] = opt.jitter
    camera.setViewOffset(w, h, x, y, w, h)
  } else if (camera.view?.enabled) camera.clearViewOffset()
  camera.updateProjectionMatrix()
  camera.up.set(0, 1, 0)
  camera.lookAt(target)
  camera.updateMatrixWorld()
  return target
}
