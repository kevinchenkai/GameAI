import { shipSamples } from './ship-samples'
import type { Capture } from './artifacts'
import { crossingVisibility, flashMeter, isolate, markerSamples } from './vfx'
import { BEAM_TICKS, previewSettings } from '../../src/engine/vfx'
import { createRange } from '../../src/render/range'
import { createOverlay } from '../../src/render/overlay'
import { createSim, decodeInputs } from '../../src/sim'
import { isFighter, FIELD_W as W, FIELD_H as H, type Replay, type SimEvent } from '../../src/contract'
import { Color, Mesh } from 'three'
import { inspectHull } from './hull'
import { checkHearts } from './hearts'
import { inspect } from './pixels'
import { laneMedian, sampleUnits } from './contrast'

const world = document.querySelector<HTMLCanvasElement>('#scene')!
const hud = document.querySelector<HTMLCanvasElement>('#hud')!
const settings = previewSettings(location.search)
const range = createRange(world, settings)
const marks = new Set<string>()
let inspectEffects: (() => void) | undefined
let sampleMarkers: (() => void) | undefined
let probe: { x: number; y: number } | undefined
const overlay = createOverlay(
  hud,
  (kind, id) => {
    marks.add(kind + id)
    if (kind === 'effects') inspectEffects?.()
    if (kind === 'markers') sampleMarkers?.()
    if ((kind === 'socket' || (settings.enabled && kind === 'markers')) && probe) {
      const { data } = hud
        .getContext('2d')!
        .getImageData(Math.floor((probe.x * hud.width) / W), Math.floor((probe.y * hud.height) / H), 1, 1)
      if (data[0] === 207 && data[1] === 115 && data[2] === 240) marks.add('purple' + kind)
    }
  },
  settings,
)
const image = document.createElement('canvas')
const ctx = image.getContext('2d', { willReadFrequently: true })!

export async function renderSeries({
  replay,
  ticks,
  depth,
  images = ticks,
  output,
}: {
  output?: { name: string; mode: Capture; strict?: boolean; lethal?: number }
  images?: number[]
  replay: Replay
  ticks: number[]
  depth: boolean
}) {
  const sim = createSim(replay.init),
    events: SimEvent[] = []
  await range.ready
  if (settings.enabled && world.dataset.debris !== 'blender') throw Error('Missing Blender debris')
  range.clear()
  if (world.dataset.units !== 'blender' && world.dataset.units !== 'legacy')
    throw Error('Missing Blender units')
  if (world.dataset.gunship !== 'gunship-v2') throw Error('Missing gunship V2')
  if (!location.search.includes('legacy') && world.dataset.model !== 'swift-v2')
    throw Error('Missing Swift V2')
  overlay.reset()
  image.width = hud.width
  image.height = hud.height
  // Stream selected images individually so full DPR runs never buffer a whole series of PNGs.
  const save = (tick: number) => {
    const target = window as Window & { saveArtFrame?: (id: string, png: string) => Promise<void> }
    if (!output || !target.saveArtFrame) throw Error('Missing frame output')
    return target.saveArtFrame(output.name + '-' + tick + '-d' + Number(depth), image.toDataURL())
  }
  const rows = []
  let savedLast = false
  const flashesPerSecond = flashMeter()
  let hit = -20
  const flashes = new Map<number, number>()
  let coverTicks = 0,
    maxCover = 0,
    minMark = 1,
    minReady = 1
  const pending: string[] = []
  const shots = new Set<number>()
  const explosions = new Map<number, number>()
  const inputs = decodeInputs(replay.inputs)
  // Render the exact last pose before each death, including in sparse screenshot runs.
  const lastPoses = new Set<number>()
  if (settings.enabled) {
    const scout = createSim(replay.init)
    for (const input of inputs) {
      scout.step(input)
      events.length = 0
      scout.drainEvents(events)
      if (events.some((e) => e.t === 'kill' && e.kind === 'gunship')) lastPoses.add(scout.snapshot.tick - 1)
    }
  }
  for (const input of inputs) {
    sim.step(input)
    const s = sim.snapshot
    events.length = 0
    sim.drainEvents(events)
    range.advance(s, events)
    overlay.advance(s, events)
    let transition = false
    for (const e of events) {
      if (e.t === 'enemyFire' && e.pattern.startsWith('fan')) flashes.set(e.id, e.tick)
      if (e.t === 'kill' && e.kind === 'gunship') {
        transition = true
        if (e.by === 'shot') shots.add(e.id)
      }
      if (e.t === 'playerHit') hit = e.tick
      if (e.t === 'kill' && e.kind === 'gunship') explosions.set(e.id, e.tick)
      if (
        e.t === 'cancel' ||
        e.t === 'flakSolid' ||
        e.t === 'lockGained' ||
        (e.t === 'despawn' && (e.reason === 'levelEnd' || e.reason === 'fizzle'))
      )
        transition = true
    }
    // Preserve the complete camera and effect history, including the ticks between fixtures.
    const capture = ticks.includes(s.tick)
    if (capture || lastPoses.has(s.tick)) range.draw(s, sim.tuning, 1, depth, null)
    if (!capture && !transition && !flashes.size) continue
    marks.clear()
    probe = flashes.size
      ? s.entities.find(
          (e) => e.kind === 'core' && e.targetable && e.x >= 1 && e.x < W - 1 && e.y >= 1 && e.y < H - 1,
        )
      : undefined
    const errors: string[] = []
    let isolated: ReturnType<typeof isolate>
    let samples: ReturnType<typeof markerSamples> = []
    inspectEffects =
      capture && settings.enabled
        ? () => {
            isolated = isolate(hud, range.inspection, s, errors)
          }
        : undefined
    sampleMarkers =
      settings.enabled && (capture || flashes.size)
        ? () => {
            samples = markerSamples(hud, s)
          }
        : undefined
    overlay.draw(s, sim.tuning, 1, false, depth, undefined, sim.init.mode?.volley === 'auto')
    inspectEffects = sampleMarkers = undefined
    const markers = samples.map((read) => read())
    if (flashes.size) {
      coverTicks = markers.some((v) => v.core && v.covered) ? coverTicks + 1 : 0
      maxCover = Math.max(maxCover, coverTicks)
      if (coverTicks > 10) errors.push('G8b covered ' + coverTicks)
    } else coverTicks = 0
    for (const marker of markers) {
      if (marker.core) minMark = Math.min(minMark, marker.visible)
      if (marker.lethal) minReady = Math.min(minReady, marker.visible)
      if (marker.visible < (marker.lethal ? 0.8 : 0.7))
        errors.push('marker ' + marker.id + ' ' + marker.visible.toFixed(2))
    }
    if (settings.enabled) {
      if (
        s.tick === 2274 &&
        s.player.lockTotal === 3 &&
        s.entities.some((e) => e.id === 474 && e.kind === 'mine' && e.targetable) &&
        !marks.has('candidate474')
      )
        errors.push('missed fourth candidate')
      if (marks.has('full' + s.player.lockCap) !== (s.player.lockTotal === s.player.lockCap))
        errors.push('full lock')
      if (s.player.lockTotal >= 2 && !marks.has('mult' + s.player.lockTotal))
        errors.push('missing multiplier')
      for (const [id, tick] of explosions) {
        const age = s.tick - tick
        if ((range.inspection.fx?.wreck?.kill.id === id) !== (age >= 0 && age < 100))
          errors.push('wreck lifetime ' + age)
      }
    }
    for (const e of s.entities) {
      if (e.kind === 'flak' || e.kind === 'bullet') {
        if (!marks.has((e.harmful ? 'solid' : 'warning') + e.id)) errors.push('projectile state ' + e.id)
      }
      if (s.levelId === 'm1b' && e.flagship && e.targetable) {
        // A prior crack must survive the next beam's flight (3 + 4 + 1).
        const impact = e.coreHit ? e.coreHit.tick + BEAM_TICKS : Infinity
        const previousDamage = e.hp + (e.coreHit?.amount ?? 0) < e.hpMax
        if (marks.has('cracked' + e.id) !== (previousDamage || s.tick >= impact))
          errors.push('flagship crack persistence')
        if (marks.has('crackImpact' + e.id) !== (s.tick === impact)) errors.push('flagship crack timing')
      }
      if (marks.has('ready' + e.id) !== (e.targetable && e.hp > 0 && e.locks >= e.hp))
        errors.push('lock state ' + e.id)
    }
    for (const e of events) {
      if (e.t === 'cancel' && !marks.has('cancel' + e.owner)) errors.push('missing shards')
      if (
        settings.enabled &&
        e.t === 'despawn' &&
        (e.reason === 'fizzle' || e.reason === 'levelEnd') &&
        (e.kind === 'flak' || e.kind === 'bullet') &&
        !marks.has('dissolve' + e.id)
      )
        errors.push('missing dissolve')
      if (settings.enabled && e.t === 'cancel' && e.points.some((_, j) => !marks.has('crystal' + j)))
        errors.push('cancel crystal')
      if (e.t === 'despawn' && e.reason === 'cancelled' && marks.has('solid' + e.id))
        errors.push('stale bullet')
      if (e.t === 'flakSolid' && !marks.has('solid' + e.id)) errors.push('delayed flak')
    }
    for (const [id, start] of flashes) {
      const age = s.tick - start
      if (marks.has('muzzle' + id) !== age < 4) errors.push('G8 duration')
      if (
        age < 4 &&
        probe &&
        (!marks.has('purplesocket') || (settings.enabled && !marks.has('purplemarkers')))
      )
        errors.push('G8 socket colour')
      if (age >= 17) flashes.delete(id)
    }
    for (const [id, start] of explosions) {
      const age = s.tick - start
      const delay = shots.has(id) ? 0 : 8
      if (age <= 8 && marks.has('burst' + id) !== age >= delay) errors.push('burst timing')
    }
    if (!capture) {
      if (errors.length) pending.push(s.tick + ' ' + errors.join(', '))
      continue
    }
    errors.push(...pending)
    pending.length = 0
    ctx.fillStyle = '#040a15'
    ctx.fillRect(0, 0, image.width, image.height)
    ctx.drawImage(world, 0, 0, image.width, image.height)
    const lane = laneMedian(ctx.getImageData(0, 0, image.width, image.height))
    if (lane > 0.12) errors.push('P4 bright channel ' + lane.toFixed(3))
    ctx.drawImage(hud, 0, 0)
    const expectedDpr = Math.min(devicePixelRatio, settings.enabled && settings.quality.tier === 0 ? 1.5 : 2)
    if (
      Math.abs(world.width - world.clientWidth * expectedDpr) > 1 ||
      Math.abs(hud.width - hud.clientWidth * Math.min(2, devicePixelRatio)) > 1
    )
      errors.push('Resolution mismatch')
    const core = range.projectedCore()
    const drift = Math.hypot(core.x - s.player.x, core.y - s.player.y)
    if (world.dataset.model === 'swift-v2' && !core.named) errors.push('Core node missing')
    if (drift > 1) errors.push('core offset ' + drift)
    const composite = ctx.getImageData(0, 0, image.width, image.height)
    const i =
      4 *
      (Math.floor((s.player.x * image.width) / W) + image.width * Math.floor((s.player.y * image.height) / H))
    if (
      !s.entities.some(
        (e) => e.harmful && Math.hypot(e.x - s.player.x, e.y - s.player.y) - e.radius - s.player.coreR < 7,
      ) &&
      Math.min(...composite.data.slice(i, i + 3)) < 240
    )
      errors.push('V3 core')
    const luminance = flashesPerSecond(composite, s.tick)
    if (luminance.count > 3) errors.push('V12 flashes')
    const solid = events.filter((e) => e.t === 'flakSolid')
    const stats = inspect(composite, s, s.tick - hit < 14, errors, solid)
    const crossings = settings.enabled ? crossingVisibility(composite, s) : []
    if (crossings.some((v) => v < 0.95)) errors.push('flak visibility ' + Math.min(...crossings))
    const hint = overlay.hintBox
    if (hint)
      for (const e of s.entities) {
        const margin =
          e.kind === 'core' ? 36 : e.harmful && (e.kind === 'bullet' || e.kind === 'flak') ? e.radius + 7 : 0
        if (
          margin &&
          Math.hypot(
            Math.max(hint.x - e.x, e.x - hint.x - hint.width, 0),
            Math.max(hint.y - e.y, e.y - hint.y - hint.height, 0),
          ) < margin
        )
          errors.push('hint overlap ' + e.id)
      }
    const hull = inspectHull(range.inspection, s, errors)
    const units = { batches: 0, triangles: 0, support: 0, gunship: 0, instances: 0 }
    const hits: { kind: string; id: number; slot: number; count: number; tint: number }[] = []
    for (const batch of Object.values(range.inspection.fleet?.batches ?? {})) {
      if (!batch.visible) continue
      units.batches++
      units.instances += batch.count
      const entities = s.entities.filter((e) => e.kind === batch.name)
      if (batch.count !== entities.length) errors.push('Instance mismatch ' + batch.name)
      // Read back per-instance paint for every slot, including neighbours of flashing units.
      if (isFighter(batch.name)) {
        const color = new Color()
        for (const [slot, e] of entities.entries()) {
          batch.getColorAt(slot, color)
          const base = 0.72 + (0.28 * e.hp) / e.hpMax
          if (Math.abs(color.r - base - 0.33 * Math.min(4, e.hitFlash)) > 0.0001)
            errors.push('Tint mismatch ' + e.id)
          if (e.hitFlash) hits.push({ kind: batch.name, id: e.id, slot, count: batch.count, tint: color.r })
        }
      }
      if (batch.count > batch.instanceMatrix.count) errors.push('Overflow ' + batch.name)
      const g = batch.geometry
      const triangles = (batch.count * (g.index?.count ?? g.attributes.position.count)) / 3
      if (batch.name === 'turret') {
        units.support = batch.count * range.inspection.fleet!.supportTriangles
        if (triangles > 800 * batch.count) errors.push('Mounted turret budget')
      }
      units.triangles += triangles
    }
    units.triangles -= units.support
    // Up to two additional wing models during the no-kill M1 stress case.
    const maxBatches = output?.name === 'm1Pressure' ? 6 : 4
    if (units.batches > maxBatches || units.triangles + units.support > 10000)
      errors.push('Small units budget')
    for (const e of s.entities)
      if (e.kind === 'gunship')
        range.inspection.active.get(e.id)?.traverseVisible((part) => {
          if (part instanceof Mesh) {
            const g = part.geometry
            units.gunship += Math.min(g.drawRange.count, g.index?.count ?? g.attributes.position.count) / 3
          }
        })
    if (s.tick === output?.lethal && (!crossings.length || !markers.some((m) => m.lethal)))
      errors.push('phase missing lethal target or solid')
    if (output?.name === 'hold8' && s.tick < 2326 && !hint) errors.push('missing hold panel')
    const selected =
      images.includes(s.tick) ||
      errors.length > 0 ||
      (output?.strict && stats.rawRatios.some((ratio) => ratio < 3))
    savedLast = !!(output && output.mode !== 'none' && selected)
    if (savedLast) await save(s.tick)
    rows.push({
      lane,
      units,
      hits,
      samples: sampleUnits(composite, s),
      hull,
      hint,
      crossings,
      isolated,
      markers,
      coverTicks,
      luminance,
      tick: s.tick,
      drift,
      named: core.named,
      errors,
      ...stats,
      signals: [...marks],
      ...(!output && { png: selected ? image.toDataURL() : '' }),
    })
  }
  if (rows.length !== ticks.length || image.width < 1 || Math.abs(image.width / image.height - W / H) > 0.01)
    throw Error('Missing or mis-sized frame')
  if (pending.length) {
    const last = rows.at(-1)!
    last.errors.push(...pending)
    if (output && output.mode !== 'none' && !savedLast) await save(last.tick)
  }
  return rows.map((row) => ({ ...row, maxCover, minMark, minReady }))
}
Object.assign(window, { renderSeries, checkHearts, shipProfile: shipSamples.bind(null, range, overlay) })
