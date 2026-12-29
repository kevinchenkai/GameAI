import { WebGLRenderer } from 'three'
import type { LevelId, SimEvent, SimSnapshot, StageId, Tuning } from '../contract'
import type { VfxSettings } from '../engine/vfx'
import { StageDownloads } from '../h1/stage-downloads'
import { signals } from '../h1/signals'
import { createWorld } from '../h1/world'
import { isStage } from '../sim'
import type { ModelView } from '../ui/showcase'
import { observeLayout } from './bleed'
import { createRange } from './range'

// One canvas, renderer and resize owner. Construct either scene only on first use.
// Stage-specific GLBs and textures are released by world.select on every change.
export function campaign(canvas: HTMLCanvasElement, settings: VfxSettings, refresh: () => void) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
  const params = new URLSearchParams(location.search)
  const downloads = new StageDownloads()
  const cues = signals()
  let dock: ReturnType<typeof createRange> | undefined
  let world: ReturnType<typeof createWorld> | undefined
  let stage: StageId | undefined
  function resize() {
    if (stage) world?.resize()
    else dock?.resize()
  }
  observeLayout(canvas, resize)
  function select(level: LevelId) {
    const next = isStage(level) ? level : undefined
    if (next === stage && (stage || dock)) return downloads.clear()
    stage = next
    if (stage) world ??= createWorld(canvas, refresh, renderer, downloads)
    else dock ??= createRange(canvas, settings, renderer)
    world?.select(params.get('units') === 'legacy' ? undefined : stage,
      params.get('scenery') === 'legacy' ? undefined : stage)
    downloads.clear()
    resize()
  }
  function clear() {
    cues.clear()
    dock?.clear()
  }
  function advance(s: SimSnapshot, events: readonly SimEvent[]) {
    if (!stage) return dock!.advance(s, events)
    cues.advance(events)
  }
  function draw(s: SimSnapshot, t: Tuning, a: number, layered: boolean, view: ModelView | null) {
    if (!stage) return dock!.draw(s, t, a, layered, view)
    world!(s, view ? view.time * 2.88 : s.tick, stage === 'ice', a, !!view, cues.defeated,
      !view && settings.quality.tier === 0, view ?? undefined)
  }
  return {
    select, clear, advance, draw,
    prepareNext(id: StageId, saveData: boolean) {
      downloads.prepare(id, params, saveData)
    },
    restoreVictory(level: LevelId, prefix: readonly SimEvent[]) {
      if (!stage) dock?.restoreVictory(level, prefix)
      else cues.advance(prefix)
    },
    stageTimings: () => world?.timings() ?? {},
    get stage() { return stage },
    get cues() { return stage ? cues : undefined },
    get ready() { return stage ? Promise.resolve() : dock!.ready },
    get playerAdoptedAt() { return stage ? undefined : dock?.playerAdoptedAt },
    get unitsAdoptedAt() { return stage ? undefined : dock?.unitsAdoptedAt },
    get playerDownload() { return stage ? world!.playerDownload : dock!.playerDownload },
    get playerTiming() { return stage ? world!.timings() : dock?.playerTiming },
    retryFailed() {
      if (!stage) return dock?.retryFailed()
      if (canvas.dataset[stage] === 'fallback' || canvas.dataset.scenery === 'fallback')
        world?.select(params.get('units') === 'legacy' ? undefined : stage,
          params.get('scenery') === 'legacy' ? undefined : stage)
    },
  }
}
