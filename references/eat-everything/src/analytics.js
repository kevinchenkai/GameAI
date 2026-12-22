import { allowed } from '../receiver/catalog.js'

const endpoint = typeof COUNTS_URL === 'string' ? COUNTS_URL : ''
export const sharingAvailable = Boolean(endpoint)

// Keep only totals, never a click history. Offline batches expire in memory.
export function counters(source, send = fetch, url = endpoint) {
  let enabled = false
  const pending = new Map()
  function count(group, action, level, amount = 1) {
    if (!enabled || !allowed(group, action, level, amount)) return
    const key = group + '/' + action + '/' + level
    const row = pending.get(key)
    if (row && allowed(group, action, level, row[3] + amount)) row[3] += amount
    else {
      if (row || pending.size >= 96) flush()
      pending.set(key, [group, action, level, amount])
    }
  }
  function flush() {
    if (!enabled || !pending.size) return
    const body = JSON.stringify([source, [...pending.values()].sort()])
    pending.clear()
    try {
      // text/plain keeps this a simple CORS request, including from a bundled file.
      send(url, {
        method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
        keepalive: true, headers: { 'Content-Type': 'text/plain' }, body,
      }).catch(() => {})
    } catch {}
  }
  function enable(value) {
    enabled = value === true && Boolean(url)
    if (!enabled) pending.clear()
  }
  return { count, flush, enable }
}

export function buttonName(button, dialog, tiles) {
  if (button.dataset.pick !== undefined) return tiles[Number(button.dataset.pick)]?.name
  const name = button.dataset.act || button.id
  if (name === 'close') {
    if (dialog === 'pause') return 'resume'
    if (dialog === 'help') return 'help_done'
    const back = ['preview', 'newBadges', 'privacy'].includes(dialog) && !button.classList?.contains('exit')
    return dialog + (back ? '_back' : '_close')
  }
  if (name === 'home' || name === 'newBadges') return dialog + '_' + name
  if (name === 'sound') return button.getAttribute('aria-label') === 'Mute sound' ? 'sound_off' : 'sound_on'
  return name
}

export function gameActions(count) {
  let started = false, sliding = false, lava = false
  return {
    reset() { started = sliding = lava = false },
    update(run) {
      if (run.started && !started) {
        count('round', 'started')
        count('hero', run.hero.name)
        started = true
      }
      if (run.sliding && !sliding) count('gameplay', 'ice')
      if (run.onLava && !lava) count('gameplay', 'lava')
      sliding = run.sliding
      lava = run.onLava
      for (const ev of run.events) {
        switch (ev.type) {
          case 'grab':
            count('gameplay', 'bite')
            count('item', ev.it.kind)
            if (ev.dashing) count('gameplay', 'dash_bite')
            if (ev.comboUp) count('gameplay', 'combo_' + ev.comboUp)
            break
          case 'grow':
            count('gameplay', 'size_' + (ev.level + 1))
            if (ev.level === 5) count('gameplay', 'chase')
            break
          case 'island': count('round', 'won'); break
          case 'timeout': count('round', 'timed_out'); break
          // Local obstacle feedback doesn't send new labels to the counts receiver.
          case 'hazard':
          case 'smash':
          case 'bump': break
          default: count('gameplay', ev.type)
        }
      }
    },
  }
}
