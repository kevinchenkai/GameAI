import { TICK_HZ } from '../contract'
import type { FrameMeter } from '../engine/frames'
import type { Flight } from '../engine/session'
import type { Tier } from '../engine/vfx'
import { button, element, label } from './dom'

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
  label(
    'phase',
    rank
      ? (flight.watching ? 'REPLAY' : '断环突围') + '  /  LV.' + rank
      : flight.watching
        ? 'REPLAY'
        : demo
          ? 'DEMO'
          : 'MISSION  /  01',
  )
  label(
    'headline',
    next === 'paused'
      ? '已暂停'
      : flight.watching
        ? '回放结束'
        : demo
          ? '演示完成'
          : s.status === 'won'
            ? '突袭成功'
            : '机体损毁',
  )
  const result = s.result
  const all = perf?.all
  element('metrics').hidden = !all || all.count < 20
  if (all && all.count >= 20) {
    const describe = (sample: typeof all) => sample.fps + ' FPS · P95 ' + sample.p95Ms + ' ms'
    const lines = ['全段 ' + describe(all)]
    if (perf?.pressure && perf.pressure.count >= 20) lines.push('压力 ' + describe(perf.pressure))
    if (perf?.longest) {
      const tier = quality !== undefined ? ' · ' + ['低', '中', '高'][quality] + '档' : ''
      lines.push('≥50 ms ' + perf.cadence.atLeast50 + ' 帧 · 最长 ' + perf.longest.ms + ' ms' + tier)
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
    const remaining = '剩余 ' + ((s.levelLength - s.tick) / TICK_HZ).toFixed(1) + ' 秒'
    const detail = rank || flight.watching || (flight.sim.init.levelId === 'm0' && s.tick >= 35 * TICK_HZ)
    label('stats', '得分  ' + formatScore(s.score) + '\n' + (detail ? remaining : hint))
  }
  label(
    'continue',
    next === 'paused' ? '继续飞行' : flight.watching ? '再看一次' : demo ? '开始突袭' : '再次出击',
  )
  button('save').disabled = s.tick === 0
  label('save', perf ? '导出回放与性能' : '导出回放')
}
