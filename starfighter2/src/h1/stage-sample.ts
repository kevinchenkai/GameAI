import { IDLE_INPUT, type StageId, type SimEvent } from '../contract'
import { createSim, createRecorder } from '../sim'

// Recorded as ordinary directional keys. Nothing in the level reads the sample.
type Waypoint = [tick: number, x: number, y?: number, release?: boolean]
const ice: Waypoint[] = [
  [930, 240, 600, true],
  [1224, 155],
  [1366, 240],
  [2770, 240, 435],
  [2840, 155, 515],
  [2920, 115, 600],
  [3015, 240],
  [4140, 240, 435],
  [4210, 325, 515],
  [4290, 365],
  [4400, 240],
  [4930, 240, 435],
  [5000, 155, 515],
  [5080, 115],
  [5240, 240],
  [5910, 155, 435],
  [5980, 240, 515],
  [6060, 285],
  [6210, 240],
  [6770, 325, 435],
  [6840, 240, 515],
  [6920, 285],
  [7080, 240],
  [7670, 240, 435],
  [7740, 155, 515],
  [7820, 115],
  [7990, 240],
  [8470, 240, 435],
  [8540, 240, 435, true],
  [8541, 240],
  [9350, 155, 320],
  [9390, 240, 320],
  [9456, 240, 320, true],
  [9480, 240, 320, true],
  [9481, 240],
]
const corona: Waypoint[] = [
  [1, 115],
  [551, 365],
  [881, 240],
  [1101, 320],
  [1321, 165],
  [1761, 240],
  [2330, 320],
  [2641, 165],
  [2861, 115],
  [3081, 365],
  [3521, 115],
  [3631, 365],
  [3971, 170, 300],
  [4101, 250, 305],
  [4161, 320],
  [4271, 165],
  [4651, 310, 300],
  [4781, 230, 305],
  [4841, 320],
  [5061, 240],
  [5391, 165],
  [5611, 365],
  [5701, 290, 300],
  [5831, 205, 305],
  [5891, 320],
  [6331, 240],
  [6571, 170, 300],
  [6701, 250, 305],
  [6761, 165],
  [6871, 320],
  [7311, 115],
  [7471, 180, 300],
  [7601, 265, 305],
  [7661, 115],
  [7991, 165],
  [8191, 305, 300],
  [8321, 220, 305],
  [8381, 115],
  [8491, 320],
  [8821, 165],
  [9280, 150, 310],
  [9352, 180, 310],
  [9396, 180, 310, true],
  [9397, 335, 310],
  [9475, 335, 310, true],
  [9476, 145, 510],
  [9600, 240],
]
const sweep: Waypoint[] = [
  [1, 135],
  [470, 185],
  [640, 135],
  [841, 425],
  [1201, 50],
  [1801, 225],
  [2320, 330],
  [2641, 425],
  [3001, 330],
  [3481, 135],
  [3710, 195],
  [3841, 50],
  [4081, 425],
  [4276, 115],
  [4681, 50],
  [4921, 135],
  [5161, 225],
  [5641, 50],
  [5881, 330],
  [6361, 225],
  [6841, 50],
  [7081, 330],
  [7441, 50],
  [7681, 330],
  [8041, 135],
  [8401, 425],
  [8761, 50],
  [9001, 225],
  [9241, 330],
  [9481, 50],
  [9721, 135],
  [9961, 330],
  [10201, 50],
  [10441, 135],
]
export function sampleStage(levelId: StageId, cannon = false) {
  const init = { levelId, seed: 1 }
  const sim = createSim(init)
  const recorder = createRecorder(init, { pilot: 'H2 keyboard sample' })
  const events: SimEvent[] = []
  const route: Waypoint[] = cannon
    ? levelId === 'ice'
      ? [
          [1, 110],
          [4140, 95],
          [4550, 110],
          [5700, 70],
          [7160, 110],
        ]
      : sweep
    : levelId === 'ice'
      ? ice
      : corona
  let index = -1
  const axis = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0)
  while (sim.snapshot.status === 'playing') {
    const t = sim.snapshot.tick + 1
    if (route[index + 1]?.[0] === t) index++
    const [at, x, y = 600, release] = route[index] ?? [0, 240]
    const p = sim.snapshot.player
    recorder.step(sim, {
      ...IDLE_INPUT,
      axisX: axis(x - p.x),
      axisY: axis(y - p.y),
      fire: release && t === at ? 'key' : null,
    })
    sim.drainEvents(events)
  }
  return { events, replay: recorder.finish(sim) }
}
