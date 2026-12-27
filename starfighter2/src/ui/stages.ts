import type { LevelId } from '../contract'
import { button, element } from './dom'
import { t } from './i18n'
import { formatScore } from './panel'

export const stages = ['m1b', 'ice', 'corona', 'm0'] as const
export type Mission = typeof stages[number]

export function bestFor(id: LevelId) {
  try {
    return Number(localStorage.getItem('sf2.best.' + id)) || 0
  } catch {
    return 0
  }
}

export function nextMission(id: LevelId) {
  return id === 'm1b' ? 'ice' : id === 'ice' ? 'corona' : undefined
}

export function bindStages(select: (mission: Mission) => void) {
  const dialog = element('levels') as HTMLDialogElement
  const main = document.querySelector('main')!
  function close() {
    dialog.close()
    main.dataset.screen = 'title'
  }
  button('close-levels').onclick = close
  dialog.oncancel = event => {
    event.preventDefault()
    close()
  }
  function open(current: LevelId) {
    const nodes = stages.map((key, i) => {
      const card = document.createElement('button')
      card.dataset.mission = key
      card.setAttribute('aria-pressed', String(key === current))
      const num = document.createElement('span')
      num.textContent = i === 3 ? '↻' : '0' + (i + 1)
      const body = document.createElement('span')
      const name = document.createElement('b')
      name.textContent = t(`stage.${key}`)
      const hint = document.createElement('small')
      hint.textContent = t(`goal.${key}`)
      body.append(name, hint)
      const stats = document.createElement('span')
      stats.textContent = i === 3 ? '60 s' : '180 s'
      const best = document.createElement('small')
      best.textContent = t('best') + ' ' + formatScore(bestFor(key))
      stats.append(best)
      card.append(num, body, stats)
      card.onclick = () => {
        close()
        if (current !== key) select(key)
      }
      return card
    })
    element('missions').replaceChildren(...nodes)
    main.dataset.screen = 'levels'
    dialog.showModal()
  }
  return { open, close, dialog }
}
