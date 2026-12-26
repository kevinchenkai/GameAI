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

// Only a viewer. The selection never enters the simulation or a replay.
export function bindShowcase() {
  const windowFrame = document.getElementById('viewer')!
  const name = document.getElementById('craft')!
  let index = 0
  let held: number | undefined
  let x = 0,
    y = 0,
    turn = 0,
    pitch = 0
  const select = (step: number) => {
    index = (index + step + lineup.length) % lineup.length
    const key: CopyKey = `craft.${lineup[index].id}`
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
    turn += ((e.clientX - x) * Math.PI * 2) / windowFrame.clientWidth
    pitch = Math.max(-0.9, Math.min(0.95, pitch + ((e.clientY - y) * 3) / windowFrame.clientHeight))
    x = e.clientX
    y = e.clientY
  }
  windowFrame.onlostpointercapture = () => {
    held = undefined
  }
  return (time: number) => {
    const selected = lineup[index]
    return { ...selected, time, turn, pitch }
  }
}
export type ModelView = ReturnType<ReturnType<typeof bindShowcase>>
