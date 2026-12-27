import { TICK_HZ } from '../contract'
import type { FrameMeter } from '../engine/frames'
import type { Flight } from '../engine/session'
import type { Tier } from '../engine/vfx'
import { button, element, label } from './dom'
import { t } from './i18n'

export function formatScore(value: number) {
  return String(value).padStart(6, '0')
}

export function showPanel(
  flight: Flight,
  next: 'paused' | 'result',
  newRecord: boolean,
  hint: string,
  perf: ReturnType<FrameMeter['report']> | null,
  quality: Tier | undefined,
) {
  const s = flight.sim.snapshot
  const demo = flight.sim.init.levelId === 'stub-gunship-01'
  const rank = s.player.weaponLevel
  const level = flight.sim.init.levelId
  label(
    'phase',
    rank
      ? (flight.watching ? 'REPLAY' : level === 'ice' || level === 'corona' ? t(`stage.${level}`) : t('operation')) + '  /  LV.' + rank
      : flight.watching
        ? 'REPLAY'
        : demo
          ? 'DEMO'
          : level === 'm0' ? t('stage.m0') : 'MISSION  /  01',
  )
  label(
    'headline',
    next === 'paused'
      ? t('paused')
      : flight.watching
        ? t('replayOver')
        : demo
          ? t('demoOver')
          : s.status === 'won'
            ? t('won')
            : t('lost'),
  )
  const result = s.result
  const all = perf?.all
  element('metrics').hidden = !all || all.count < 20
  if (all && all.count >= 20) {
    const lines = [t('perfAll', all.fps, all.p95Ms)]
    if (perf?.pressure && perf.pressure.count >= 20)
      lines.push(t('perfPressure', perf.pressure.fps, perf.pressure.p95Ms))
    if (perf?.longest) {
      const tier = quality !== undefined ? ' · ' + t(`tier.${quality}`) : ''
      lines.push(t('perfSlow', perf.cadence.atLeast50, perf.longest.ms) + tier)
    }
    label('metrics', lines.join('\n'))
  }
  element('stats').hidden = !!result
  element('debrief').hidden = !result
  if (result) {
    label('final-score', formatScore(result.score))
    label('kills', String(result.kills))
    label('hits', String(result.hitsTaken))
    label('cores', String(result.coresBroken))
    label('cleared', String(result.cancels))
    label('peak-locks', String(flight.stats.peakLocks))
    label('multi', String(flight.stats.multiVolleys))
    element('flawless').hidden = demo || result.result !== 'won' || result.hitsTaken !== 0
    element('record').hidden = !newRecord
  } else {
    const remaining = t('secondsLeft', ((s.levelLength - s.tick) / TICK_HZ).toFixed(1))
    const detail = rank || flight.watching || (flight.sim.init.levelId === 'm0' && s.tick >= 35 * TICK_HZ)
    label('stats', t('pausedStats', formatScore(s.score), detail ? remaining : hint))
  }
  label(
    'continue',
    t(next === 'paused' ? 'resume' : flight.watching ? 'watchAgain' : demo ? 'startShort' : 'flyAgain'),
  )
  button('save').disabled = s.tick === 0
  label('save', t(perf ? 'savePerf' : 'save'))
}
