import type { H1Id, H1Role, StageId } from '../../contract'

export interface Entry {
  at: number
  role: Exclude<H1Role, 'socket'>
  x: number
  group?: number
}
export interface Encounter {
  id: H1Id | StageId
  legacy?: boolean
  revised?: boolean
  staggered?: boolean
  offset: number
  end: number
  rank: 1 | 2 | 4
  scene: 'ice' | 'corona'
  entries: readonly Entry[]
}

const row = (at: number, xs: number[], group = 0): Entry[] =>
  xs.map((x) => ({ at, x, role: 'shutter', group }))
const flock = (at: number, x: number): Entry[] => [0, 24, 48].map((dt) => ({ at: at + dt, x, role: 'skim' }))
const three = [72, 240, 408],
  two = [156, 324]
export const gatePositions = (round: number): readonly number[] => (round % 2 === 0 ? three : two)
const gates: Entry[] = [...row(1080, three), ...row(1176, two), ...flock(1560, 420), ...flock(1860, 60)]
const anchors: Entry[] = [
  { at: 2160, role: 'crook', x: 36 },
  { at: 2280, role: 'crook', x: 444 },
  { at: 2600, role: 'mooring', x: 240, group: 1 },
  { at: 2616, role: 'mooring', x: 156, group: 2 },
  ...row(2640, three, 1),
  ...row(2736, two, 2),
  ...flock(3180, 60),
]
const breaker: Entry[] = [
  ...flock(9000, 60),
  ...row(9024, two),
  { at: 9240, role: 'breaker', x: 240 },
  ...flock(10320, 420),
]
const mirrors = (times: number[]): Entry[] =>
  times.map((at, i) => ({ at, role: 'glider', x: i % 2 ? 432 : 48 }))
const needles = (times: number[]): Entry[] =>
  times.map((at, i) => ({ at, role: 'scribe', x: [160, 320, 320, 160][i % 4] }))
const echo: Entry[] = [
  ...mirrors([90, 138, 186]),
  ...needles([330, 750]),
  ...mirrors([440, 630, 860]),
  { at: 582, role: 'relay', x: 240 },
  ...needles([1080, 1152, 1620, 1692]),
  ...mirrors([1190, 1262, 1440, 1730, 1802, 1980]),
]
const eclipse: Entry[] = [
  ...needles([9000, 9072]),
  { at: 9180, role: 'eclipse', x: 240 },
  ...mirrors([9600, 9696, 10080, 10176, 10320, 10380]),
]
function clip(
  id: H1Id,
  offset: number,
  end: number,
  rank: Encounter['rank'],
  scene: Encounter['scene'],
  entries: Entry[],
): Encounter {
  return { id, offset, end, rank, scene, entries: entries.slice().sort((a, b) => a.at - b.at) }
}
export const H1 = {
  'h1-gates': clip('h1-gates', 1079, 2160, 1, 'ice', gates),
  'h1-anchors': clip('h1-anchors', 2159, 3600, 2, 'ice', anchors),
  'h1-score': clip('h1-score', 2159, 3600, 2, 'ice', anchors),
  'h1-breaker': clip('h1-breaker', 8999, 10800, 4, 'ice', breaker),
  'h1-echo': clip('h1-echo', 0, 2160, 1, 'corona', echo),
  'h1-eclipse': clip('h1-eclipse', 8999, 10800, 4, 'corona', eclipse),
  'h1-sealed': clip('h1-sealed', 8999, 10800, 4, 'corona', eclipse),
} satisfies Record<H1Id, Encounter>
export function isH1(id: unknown): id is H1Id {
  return typeof id === 'string' && Object.hasOwn(H1, id)
}
export const H1_LEVELS = Object.fromEntries(
  Object.values(H1).map((h1) => [h1.id, { id: h1.id, length: h1.end - h1.offset, spawns: [], h1 }]),
)
