import { IDLE_INPUT, type H1Id, type SimEvent } from '../contract'
import { H1, createSim, createRecorder } from '../sim'

// Fixed keyboard inputs, with the real weapon, no invulnerability and no teleports.
// Each tuple is [original tick, target x, target y, fire]. Both variants share every input.
type Route = [number, number, number?, number?][]
const routes: Partial<Record<H1Id, Route>> = {
  'h1-gates': [
    [1224, 155],
    [1366, 240],
  ],
  'h1-anchors': [
    [2770, 240, 435],
    [2840, 155, 515],
    [2920, 115, 600],
    [3015, 240, 600],
  ],
  'h1-breaker': [
    [9350, 155, 320],
    [9390, 240, 320],
    [9456, 240, 320, 1],
    [9480, 240, 320, 1],
    [9481, 240, 600],
  ],
  'h1-echo': [
    [414, 320],
    [835, 160],
    [1164, 305],
    [1240, 200],
    [1704, 310],
    [1776, 160],
  ],
  'h1-eclipse': [
    [9280, 150, 310],
    [9352, 180, 310],
    [9396, 180, 310, 1],
    [9397, 335, 310],
    [9475, 335, 310, 1],
    [9476, 145, 510],
    [9559, 335, 310],
    [9642, 335, 310, 1],
    [9643, 240, 600],
  ],
}
routes['h1-score'] = routes['h1-anchors']
routes['h1-sealed'] = routes['h1-eclipse']
export function sampleH1(levelId: H1Id) {
  const init = { levelId, seed: 1 }
  const sim = createSim(init)
  const recorder = createRecorder(init, { pilot: 'H1 keyboard sample' })
  const events: SimEvent[] = []
  const ordered = routes[levelId]!.slice().reverse()
  const axis = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0)
  while (sim.snapshot.status === 'playing') {
    const t = sim.snapshot.tick + H1[levelId].offset + 1
    const [at, x, y = 600, fire] = ordered.find((m) => m[0] <= t) ?? [0, 240]
    const p = sim.snapshot.player
    recorder.step(sim, {
      ...IDLE_INPUT,
      axisX: axis(x - p.x),
      axisY: axis(y - p.y),
      fire: fire && t === at ? 'key' : null,
    })
    sim.drainEvents(events)
  }
  return { events, replay: recorder.finish(sim) }
}
