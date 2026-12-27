import type { StageId } from '../contract'
import { t, type CopyKey } from './i18n'

const lineup = [
  { id: 'swift', size: 2.9 },
  { id: 'drone', size: 5.6 },
  { id: 'dart', size: 5.9 },
  { id: 'manta', size: 4.7 },
  { id: 'pike', size: 4.8 },
  { id: 'bastion', size: 4.25 },
  { id: 'turret', size: 5.1 },
  { id: 'mine', size: 7.5 },
  { id: 'core', size: 5.6 },
  { id: 'gunship', size: 1.85 },
  { id: 'gunshipB', size: 1.6 },
] as const

const gallery = {
  ice: [['skim',5.2], ['shutter',2.95], ['crook',4.1], ['mooring',4.4], ['breaker',.72]],
  corona: [['glider',5.2], ['scribe',5], ['chord',2.25], ['relay',4.1], ['eclipse',1.05]],
} as const

// Only a viewer. The selection never enters the simulation or a replay.
export function bindShowcase() {
  const windowFrame = document.getElementById('viewer')!
  const name = document.getElementById('craft')!
  let index = 0
  let stage: StageId | undefined
  const unit = () => stage && index > 0 ? gallery[stage][index - 1] : undefined
  let held: number | undefined
  let x = 0,
    y = 0,
    turn = 0,
    pitch = 0
  const select = (step: number) => {
    const length = stage ? gallery[stage].length + 1 : lineup.length
    index = (index + step + length) % length
    const key: CopyKey = `craft.${unit()?.[0] ?? lineup[index].id}`
    name.dataset.t = key
    name.textContent = t(key)
    turn = pitch = 0
  }
  select(0)
  document.getElementById('previous')!.onclick = () => select(-1)
  document.getElementById('next')!.onclick = () => select(1)
  windowFrame.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    held = e.pointerId
    windowFrame.setPointerCapture(held)
    x = e.clientX
    y = e.clientY
  }
  windowFrame.onpointermove = (e) => {
    if (e.pointerId !== held) return
    const dx = (e.clientX - x) / windowFrame.clientWidth
    const kind = unit()?.[0]
    // Show the two capital ships from the front and sides. Keep room for idle roll.
    if (kind === 'breaker' || kind === 'eclipse') turn = Math.max(-1, Math.min(1, turn + dx * 3))
    else turn += dx * Math.PI * 2
    pitch = Math.max(-0.9, Math.min(0.95, pitch + ((e.clientY - y) * 3) / windowFrame.clientHeight))
    x = e.clientX
    y = e.clientY
  }
  windowFrame.onlostpointercapture = () => {
    held = undefined
  }
  const view = (time: number) => {
    return { ...lineup[stage ? 0 : index], unit: unit(), time, turn, pitch }
  }
  return Object.assign(view, { reset: (route?: StageId) => {
    stage = route
    select(-index)
  } })
}
export type ModelView = ReturnType<ReturnType<typeof bindShowcase>>
