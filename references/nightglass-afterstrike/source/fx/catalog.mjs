const attack = (id, title, type, color, peak, events, surface = 0) => {
  const hits = events.map(([f, x, z, radius, kind]) => ({ at: f / 24, x, z, radius, kind }))
  return { id, title, type, color, peak, hit: hits.at(-1).at, hits, surface }
}
export const catalog = [
  attack('silk-reaver', 'Silk Reaver', 'Blade', [1, 0.062, 0.026], 0.285, [
    [7, 0, 0, 4.35, 'sweep'],
    [38, 0, 0, 3.65, 'return'],
    [68, 0, 0, 4.8, 'cleave']
  ]),
  attack(
    'choir-rail',
    'Choir Rail',
    'Arc cannon',
    [0.13, 0.54, 1.25],
    1.72,
    [
      [36, -3.38, 2.32, 1.78, 'ignite'],
      [44, 0, 0, 1.78, 'link'],
      [52, 3.38, -2.32, 1.78, 'exit'],
      [61, 3.38, -2.32, 2.9, 'detonate']
    ],
    1
  ),
  attack(
    'paper-tempest',
    'Paper Tempest',
    'Volley',
    [0.65, 0.15, 1.22],
    0.68,
    [
      [38, 0, 0, 1, 'pierce'],
      [45, 0, 0, 1, 'pierce'],
      [52, 0, 0, 1, 'pierce'],
      [59, 0, 0, 1, 'pierce'],
      [65, 0, 0, 1, 'pierce'],
      [71, 0, 0, 1, 'pierce'],
      [76, 0, 0, 4.1, 'burst']
    ],
    2
  ),
  attack('fault-engine', 'Fault Engine', 'Gravity', [1, 0.197, 0.012], 1.09, [[60, 0, 0, 3.8, 'slam']], 3),
  attack(
    'thorn-rush',
    'Thorn Rush',
    'Snare',
    [0.46, 0.91, 0.055],
    2.92,
    [
      [18, 3.95, -0.9, 1.27, 'stab'],
      [30, 2.07, 1.16, 1.36, 'stab'],
      [40, 2.66, -0.39, 1.45, 'stab'],
      [80, 2.66, -0.39, 3.2, 'scatter']
    ],
    4
  ),
  attack(
    'star-manta',
    'Star Manta',
    'Tidal surge',
    [0.036, 0.46, 1.07],
    0.25,
    [
      [55, 0, 0, 2.2, 'dive'],
      [66, 0, 0, 5.4, 'breaker']
    ],
    5
  )
]
export const seconds = 5
