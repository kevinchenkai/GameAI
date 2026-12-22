import { bake, ball, batch, box, group, hoop, instance, tube } from './mesh.js'
import { crushLevel } from './hazards.js'

const red = 0xff2843, gold = 0xffcf24, white = 0xfff8db, ink = 0x281846
const tau = Math.PI * 2

function around(p, n, draw) {
  for (let i = 0; i < n; i++) {
    const arm = group(p)
    arm.rotation.y = i * tau / n
    draw(arm, i)
  }
}

function log(p) {
  tube(p, 0x99431a, 0, 0, 0, 0.68, 3, 0.68, 12).rotation.z = Math.PI / 2
  // Bark grooves and little branch stubs roll around the long axis.
  for (let i = 0; i < 8; i++) {
    const arm = group(p)
    arm.rotation.x = i * tau / 8
    box(arm, 0x672725, 0, 0.64, 0, 2.92, 0.065, 0.08)
    if (i % 2 === 0) tube(arm, 0xffd581, i % 4 ? 0.32 : -0.32, 0.76, 0, 0.2, 0.33, 0.09, 7)
  }
  for (const s of [-1, 1]) {
    for (const [x, radius, width, color] of [[1.05,0.71,0.34,red],[1.14,0.72,0.1,gold],
      [1.51,0.55,0.05,0xffb853],[1.54,0.34,0.04,0xc96722],[1.57,0.2,0.02,0xffcb63]])
      tube(p, color, s * x, 0, 0, radius, width).rotation.z = Math.PI / 2
  }
}

function tumbleweed(p) {
  ball(p, 0x8c3812, 0, 0, 0, 0.73, 0.73, 0.73, 9)
  for (let i = 0; i < 9; i++) {
    const twig = group(p)
    twig.rotation.set(i * 1.37, i * 0.78, i * 0.57)
    hoop(twig, i % 2 ? 0xffb22f : 0xb55716, 0, 0, 0, 0.88, 0.08, 9)
    box(twig, 0xe57821, 0, 0.74, 0, 1.38, 0.1, 0.1).rotation.z = 0.3
  }
}

function ice(p) {
  box(p, 0x1384dc, 0, 0.83, 0, 1.93, 1.54, 1.99, 0.34)
  box(p, 0x49e3ff, 0, 1.08, 0, 1.99, 1.35, 2.04, 0.28)
  box(p, white, 0, 1.67, 0, 1.98, 0.35, 2.01, 0.16)
  for (const s of [-1, 1]) {
    box(p, 0x1778cf, s * 0.32, 1.85, 0, 0.86, 0.06, 0.26, 0.028).rotation.y = s * 0.59
    box(p, white, s * 0.62, 1.38, 1, 0.22, 0.48, 0.12, 0.06)
  }
  box(p, 0xbeffff, 0, 0.2, 0, 2.07, 0.26, 2.12, 0.12)
}

function gum(p) {
  ball(p, 0x8521cf, 0, 0.11, 0, 1.36, 0.18, 1.37, 20)
  around(p, 7, (arm, i) => {
    ball(arm, 0x9820d6, 0, 0.12, 1.08, 0.49, 0.16, i % 2 ? 0.32 : 0.52, 10)
    if (i % 2) {
      ball(arm, 0xd24afa, 0, 0.24, 0.88, 0.26)
      ball(arm, 0xffc0ff, 0, 0.45, 0.99, 0.09)
    }
  })
  ball(p, 0xbd33ff, 0, 0.21, 0, 0.84, 0.53, 0.8)
  ball(p, 0xffacff, -0.34, 0.68, 0.14, 0.23, 0.065, 0.13)
}

function vent(p) {
  tube(p, 0x4b1930, 0, 0.19, 0, 1.36, 0.36, 1.13)
  tube(p, 0x321122, 0, 0.38, 0, 0.91, 0.08)
  around(p, 10, (arm, i) => {
    box(arm, i % 2 ? 0x682539 : 0x36132a, 0, 0.33, 1.12, 0.65, 0.56, 0.55, 0.13)
    box(arm, 0xff9c09, 0, 0.62, 1.11, 0.32, 0.06, 0.39)
  })
}
function jet(p) {
  tube(p, 0xff3813, 0, 0.82, 0, 0.99, 1.58, 0.7, 9)
  ball(p, gold, 0, 1.43, 0, 0.74, 0.68, 0.74)
  tube(p, 0xfff794, 0, 2.05, 0, 0.49, 1.39, 0, 9)
  around(p, 5, (arm, i) => {
    ball(arm, 0xff8b09, 0, 1.39, 0.72, 0.37, 0.75, 0.35, 8).rotation.x = 0.34
    ball(arm, gold, 0, 2.55 + i * 0.21, 1.03, 0.14, 0.28, 0.14, 6)
  })
}

function well(p) {
  ball(p, 0x100625, 0, 0.48, 0, 1.01, 0.72, 1.01, 20)
  hoop(p, 0xf252ff, 0, 0.59, 0, 1.06, 0.11).rotation.x = Math.PI / 2
  around(p, 3, (arm) => {
    for (let i = 0; i < 10; i++) {
      const turn = group(arm)
      turn.rotation.y = -i * 0.174
      const d = 1.29 + i * 0.19
      box(turn, i < 4 ? 0xc871ff : 0x55ffff, 0, 0.54 - i * 0.047, d,
        0.28 + i * 0.018, 0.08, 0.25 - i * 0.017).rotation.y = 0.44
    }
  })
}

function train(p, engine) {
  box(p, 0x12614d, 0, 0.47, 0, 1.38, 0.47, 2, 0.14)
  for (const s of [-1, 1]) {
    for (const end of [-1, 1]) {
      tube(p, ink, s * 0.67, 0.35, end * 0.56, 0.34, 0.23).rotation.z = Math.PI / 2
      tube(p, gold, s * 0.79, 0.35, end * 0.56, 0.19, 0.04).rotation.z = Math.PI / 2
    }
  }
  if (engine) {
    box(p, red, 0, 1.24, -0.56, 1.35, 1.28, 0.95, 0.1)
    box(p, 0x30245b, 0, 1.49, -0.57, 1.39, 0.48, 0.77, 0.06)
    box(p, 0x14ba76, 0, 1.91, -0.56, 1.61, 0.27, 1.15, 0.08)
    tube(p, 0xd81631, 0, 1, 0.4, 0.54, 1.12).rotation.x = Math.PI / 2
    tube(p, gold, 0, 1.63, 0.58, 0.2, 0.52, 0.32)
    tube(p, ink, 0, 1.91, 0.58, 0.34, 0.12)
    ball(p, white, 0, 1.03, 1, 0.27, 0.27, 0.13)
  } else {
    box(p, 0xe42b3d, 0, 0.96, 0, 1.31, 0.89, 1.62, 0.12)
    box(p, gold, 0, 0.98, 0, 0.29, 0.94, 1.65)
    box(p, gold, 0, 0.99, 0, 1.34, 0.95, 0.25)
    for (const s of [-1, 1])
      hoop(p, gold, s * 0.21, 1.56, 0, 0.19, 0.08, 10).rotation.y = s * 0.4
  }
}
function warning(p) {
  hoop(p, 0xf81b37, 0, 0, 0, 1, 0.091).rotation.x = Math.PI / 2
  around(p, 8, arm => box(arm, white, 0, 0.071, 1, 0.32, 0.05, 0.14))
}

// Lazily bake only the active island's models, then reuse their instanced meshes.
export function hazardRenderer(parent, material) {
  const shapes = {
    log, ice, gum, vent, jet, well, warning, tumbleweed,
    engine: p => train(p, true),
    wagon: p => train(p, false),
    steam: p => ball(p, white, 0, 0, 0, 1, 1, 1, 8),
  }
  const batches = new Map()
  function draw(kind, ...args) {
    if (!batches.has(kind)) batches.set(kind, batch(parent, bake(shapes[kind]), material, 32, kind !== 'warning'))
    instance(batches.get(kind), ...args)
  }
  return (run, shades, quiet, home) => {
    for (const b of batches.values()) b.count = 0
    if (home > 0.01 || run.finish) return
    const t = quiet ? 0 : run.hazardTime
    const danger = run.level < crushLevel
    for (const h of run.hazards) {
      if (h.broken) continue
      const { kind, x, z, angle } = h
      const rolling = kind === 'log'
      const swell = kind === 'gum' ? 1 + 0.065 * Math.sin(t * 4 + x) : 1
      if (kind === 'tumbleweed')
        draw(kind, x, 1 + 0.26 * Math.abs(Math.sin(t * 8)), z, 1, 0, 0, quiet ? 0 : angle)
      else draw(kind, x, rolling ? 0.76 : 0, z, swell, rolling ? t * h.speed / 0.68 : 0,
        kind === 'well' ? 2.5 * t : angle)
      instance(shades, x, 0.019, z, 3.4, -Math.PI / 2, angle)
      if (kind === 'engine' && !quiet) {
        for (let i = 0; i < 3; i++) {
          const age = (t * 1.8 + i / 3) % 1
          const offset = 0.58 - age * 1.55
          draw('steam', x + offset * Math.sin(angle), 2.14 + age * 1.28,
            z + offset * Math.cos(angle), 0.24 * (1 - age))
        }
      }
      if (kind === 'vent' && (h.hot || h.warning))
        draw('jet', x, 0.39, z, 1, 0, t * 2, 0, h.hot ? 0.24 + 0.76 * h.jet : 0.04 + h.warning * 0.13)
      if (danger && (kind !== 'vent' || h.hot || h.warning)) {
        const r = rolling ? 1.82 : kind === 'gum' ? 1.67 : kind === 'well' ? 1.47 : h.radius + 0.24
        draw('warning', x, 0.14, z, r * (1 + (h.warning || 0) * 0.24))
      }
    }
    for (const b of batches.values()) if (b.count) b.instanceMatrix.needsUpdate = true
  }
}
