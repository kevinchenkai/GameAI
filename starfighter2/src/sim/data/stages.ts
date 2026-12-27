import type { StageId } from '../../contract'
import { H1, type Entry, type Encounter, gatePositions } from './h1'

// All timestamps are absolute ticks. Only the opening lessons and capital sorties
// are shared with the frozen short trials. Neither kills nor frame rate shift a wave.
const one = (role: Entry['role'], at: number, x: number, group = 0): Entry => ({ role, at, x, group })
const flock = (at: number, x: number, count = 3) =>
  Array.from({ length: count }, (_, i) => one('skim', at + i * 24, x))
const blades = (...times: number[]) => times.map((t, i) => one('crook', t, i % 2 ? 444 : 36))

// Each gate gets its own permanent group ID. The two anchors can be swept
// together, but only the earlier one can intercept the first row before its repeat.
function passage(at: number, group: number, x: number, secondX: number, narrow = false) {
  // Midpoint gates sit in the previously quiet lanes. An unchanged x=110
  // used to survive the entire stage without a single input after takeoff.
  const first = narrow ? (group === 7 ? [117, 285] : [108, 276]) : gatePositions(0)
  const second = narrow ? (group === 7 ? [195, 363] : [204, 372]) : gatePositions(1)
  return [
    one('mooring', at - 40, x, group),
    one('mooring', at - 24, secondX, group + 1),
    ...first.map((cx) => one('shutter', at, cx, group)),
    ...second.map((cx) => one('shutter', at + 96, cx, group + 1)),
  ]
}

const ice: Entry[] = [
  ...flock(120, 60),
  ...flock(420, 420),
  one('mooring', 582, 240),
  ...flock(780, 60),
  ...H1['h1-gates'].entries,
  ...H1['h1-anchors'].entries.map((e) => (e.role === 'skim' ? { ...e, at: e.at + 90 } : e)),
  // 60–90 s: left and right mirrored sweeps. The second pass covers the two outer edges.
  ...flock(3610, 420),
  ...blades(3680, 3810),
  ...passage(4010, 3, 240, 324),
  ...flock(4370, 60),
  ...blades(4470, 4590),
  one('mooring', 4760, 240, 5),
  one('mooring', 4776, 156, 6),
  one('shutter', 4800, 430, 5),
  one('shutter', 4896, 50, 6),
  ...flock(5160, 420),
  // 90–120 s: alternate the entrance to two three-lane corridors.
  ...blades(5410, 5540),
  ...flock(5480, 60),
  ...passage(5780, 7, 156, 240, true),
  ...flock(6180, 420),
  ...blades(6270, 6400),
  ...passage(6640, 9, 324, 240, true),
  ...flock(6990, 60),
  // 120–150 s: two outside cuts, a full gate and a final single winch.
  ...flock(7210, 420),
  ...blades(7240, 7360),
  ...passage(7540, 11, 240, 156),
  ...flock(7940, 60),
  ...blades(8010, 8130),
  one('mooring', 8300, 240, 13),
  ...[62, 240, 418].map((x) => one('shutter', 8340, x, 13)),
  ...flock(8650, 420),
  ...blades(8610, 8730),
  // The last two trios become three pairs. One trio moved from the previous
  // section to cover an early core break, without increasing the total.
  ...H1['h1-breaker'].entries.filter((e) => e.at < 10320),
  ...flock(9738, 420, 2),
  ...flock(10080, 60, 2),
  ...flock(10424, 420, 2),
]

const mirrors = (...times: number[]) => times.map((t, i) => one('glider', t, i % 2 ? 432 : 48))
const duet = (t: number, x: number) => [
  one('scribe', t, x),
  one('scribe', t + 72, 480 - x),
  ...mirrors(t + 110, t + 182),
]
const chord = (t: number, x: number) => one('chord', t, x)
const relays = (t: number, x: number, other: number) => [one('relay', t, x), one('relay', t + 54, other)]

const corona: Entry[] = [
  // Move the two solo needles off the usual sweep line. They are still interceptable.
  ...H1['h1-echo'].entries.map((e) =>
    e.at === 330 || e.at === 750 ? { ...e, x: e.at === 330 ? 112 : 368 } : e,
  ),
  chord(2160, 192),
  ...mirrors(2220, 2400, 2460, 2640),
  one('relay', 2340, 192),
  chord(2520, 368),
  ...duet(2780, 128),
  one('scribe', 3210, 352),
  one('scribe', 3340, 160),
  // 60–90 s: alternate a recorded crossing with a rising flak. Learn both cues separately.
  ...duet(3600, 120),
  chord(3890, 280),
  ...relays(3950, 168, 252),
  ...mirrors(3970),
  ...duet(4200, 320),
  chord(4500, 180),
  ...mirrors(4610),
  ...relays(4630, 312, 228),
  ...duet(4890, 140),
  chord(5190, 240),
  ...mirrors(5300),
  // 90–120 s: a return path through the old line of fire.
  chord(5410, 180),
  ...duet(5580, 360),
  ...relays(5680, 288, 204),
  ...mirrors(5770),
  chord(5950, 300),
  ...duet(6120, 140),
  ...mirrors(6390),
  chord(6500, 220),
  ...relays(6550, 168, 252),
  ...duet(6780, 320),
  ...mirrors(7010),
  chord(7080, 320),
  // 120–150 s: wing guns against crossing sails and off-axis fork guns.
  ...duet(7220, 120),
  ...mirrors(7440, 7500),
  ...relays(7450, 180, 264),
  chord(7642, 280),
  ...duet(7790, 328),
  ...mirrors(8050, 8100),
  chord(8110, 160),
  ...relays(8170, 306, 222),
  ...duet(8380, 140),
  chord(8630, 325),
  ...mirrors(8730, 8810),
  chord(8820, 180),
  ...H1['h1-eclipse'].entries,
]

function stage(id: StageId, entries: Entry[]) {
  const h1: Encounter = {
    id,
    offset: 0,
    end: 10800,
    rank: 1,
    scene: id,
    entries: entries.sort((a, b) => a.at - b.at),
  }
  return { id, length: h1.end, spawns: [], h1 }
}
// Keep the H2.1 tables immutable. Old takeovers must replay the same paths and armour.
export const STAGES_21 = { ice: stage('ice', ice), corona: stage('corona', corona) }

function revised(id: StageId, entries: Entry[]) {
  const level = stage(id, entries)
  level.h1.revised = true
  return level
}

// Left-side muzzle centres. Reflect the right half so standing still in a
// previous opening cannot bypass the next gate. Winches never move with them.
const lanes = [46, 55, 168, 54, 130, 30, 30, 139, 201, 113, 206, 98, 185, 62]
const ice22 = ice.filter(e => e.at < 9600).map(e => {
  if (e.role === 'shutter') {
    const group = e.group ?? 0
    if (!group && e.at !== 1080) return e
    if (e.x === 240) return { ...e, x: group === 3 ? 220 : group === 11 ? 260 : 240 }
    // The narrow two-plus-two waves exchange inner and outer lanes.
    const lane = group >= 7 && group <= 10 && e.x > 240 ? (group % 2 ? group + 1 : group - 1) : group
    return { ...e, x: e.x < 240 ? lanes[lane] : 480 - lanes[lane] }
  }
  // Leave the outer strip open immediately after the high pass. A player
  // following the down arrow must not collide with the next descending blade.
  if (e.at === 3810 || e.at === 8730) return { ...e, x: 420 }
  if (e.at >= 780 && e.at < 840) return { ...e, at: e.at + 24 }
  if (e.at === 2280) return { ...e, at: 2440 }
  if (e.at >= 3270 && e.at < 3340) return { ...e, at: e.at - 30 }
  return e
})
for (let i = 0; i < 6; i++) ice22.push(one('skim', 9620 + 160 * i, i % 2 ? 55 : 425))

export const STAGES_22 = {
  ice: revised('ice', ice22),
  corona: revised('corona', [
    ...corona.filter(e => e.at < 9600),
    ...mirrors(9600, 9780, 9960, 10120, 10320, 10430),
  ]),
}
// Descend just outside the playfield after a high pass. The last flock
// crosses the top before the retreat cue instead of flying into the exit.
const ice23 = revised('ice', ice22.map(e => {
  if (e.role === 'crook' && (e.at === 3810 || e.at === 8730)) return { ...e, x: 481 }
  if (e.role === 'skim' && e.at >= 8650 && e.at <= 8698) return { ...e, at: e.at - 144 }
  return e
}))
ice23.h1.staggered = true
export const STAGES = { ice: ice23, corona: STAGES_22.corona }

export function isStage(id: unknown): id is StageId {
  return id === 'ice' || id === 'corona'
}
