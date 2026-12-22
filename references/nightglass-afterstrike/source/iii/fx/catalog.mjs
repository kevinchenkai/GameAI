const entries = [
  [
    'crownfall',
    'Crownfall',
    'Rain court',
    120,
    0,
    65,
    1.048,
    [0, 16, 36, 79, 84],
    [16, 29, 36, 39, 45, 50, 54, 79, 84, 97],
    [14.6, 36, 31, 1.09],
    [1, 0.32, 0.061]
  ],
  [
    'razor-noon',
    'Razor Noon',
    'White basin',
    120,
    0,
    109,
    0.945,
    [0, 22, 41, 59, 77],
    [10, 22, 30, 35, 41, 49, 52, 59, 77, 112],
    [15, 24, 28, 0.29],
    [0.11, 0.32, 1]
  ],
  [
    'slipstitch',
    'Slipstitch',
    'The nacre vault',
    102,
    18,
    70,
    0.965,
    [18, 32, 42, 61, 87],
    [19, 31, 33, 42, 45, 47, 49, 51, 54, 56, 58, 61, 87, 94, 97],
    [14.35, 24, 31, 0.59],
    [1, 0.035, 0.16]
  ],
  [
    'split-second',
    'Split Second',
    'The crossing',
    120,
    0,
    48,
    1.021,
    [0, 22, 48, 60, 84],
    [10, 24, 37, 42, 47, 59, 68, 72, 76, 80, 85, 91, 103],
    [14.9, 25, 32, 0.69],
    [0.68, 1, 0.232]
  ],
  [
    'afterbell',
    'Afterbell',
    'Vesper lake',
    162,
    0,
    70,
    1.012,
    [0, 13, 42, 81, 98],
    [13, 25, 42, 47, 56, 81, 98, 103, 112],
    [14.45, 23, 29, 0.83],
    [1, 0.573, 0.245]
  ]
]
export const catalog = entries.map(
  ([id, title, level, count, sourceStart, still, volume, beats, hits, view, color], index) => {
    const seconds = (frame) => (frame - sourceStart) / 24
    return {
      id,
      title,
      level,
      index,
      rate: 24,
      count,
      sourceStart,
      duration: count / 24,
      hero: seconds(still),
      volume,
      cadence: beats.map(seconds),
      accents: hits.map(seconds),
      view,
      color
    }
  }
)
export function describe(id) {
  const s = typeof id === 'number' ? catalog[id] : catalog.find((x) => x.id === id)
  if (!s) throw new RangeError('Unknown attack ' + id)
  return s
}
