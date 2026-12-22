import { studio } from './stage/studio.mjs'
import { mark } from './icons.mjs'
import { orbitControls } from './camera.mjs'
import { soundBank } from './fx/audio.mjs'
import { catalog } from './fx/index.mjs'

const get = (id) => document.getElementById(id)
const canvas = document.querySelector('canvas')
const busy = get('busy')

function problem(message) {
  busy.hidden = false
  busy.querySelector('.spinner').hidden = true
  busy.querySelector('span').textContent = message
}
try {
  start()
} catch (error) {
  console.error(error)
  problem('The 3D viewer needs WebGL 2. Check hardware acceleration and reload.')
}

function start() {
  const compact = matchMedia('(pointer: coarse)').matches || navigator.deviceMemory < 5
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const engine = studio(canvas, {
    capacity: compact ? 2 : 5,
    shadowSize: compact ? 1024 : 2048,
    mirrorScale: compact ? 0.4 : 0.59
  })
  const { opt } = engine
  const surface = get('world')
  const seek = get('seek'),
    cards = [...get('cards').children]
  const rates = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2]
  const defaults = {
    motion: !reduce,
    shake: reduce ? 0 : 1,
    bloom: 1,
    exposure: 1,
    quality: compact ? 0 : 1,
    reflections: true,
    shadows: true
  }
  const options = Object.keys(defaults)
  const context = window.AudioContext ? new AudioContext({ latencyHint: 'interactive' }) : null
  const bank = context ? soundBank(context) : null
  let spec = catalog[0],
    time = spec.hero,
    pristine = true,
    view = 'scene'
  let rate = 1,
    playing = false,
    loop = false,
    sequence = false,
    sound = !!bank
  let source,
    clockAt = 0,
    offset = 0,
    playToken = 0,
    pending = false
  let repaint = 0,
    qualityFrame = 0,
    requested = 0,
    toast = 0,
    reveal = 0,
    scrubbing = false
  let pixelWidth = 0,
    pixelHeight = 0
  const reset = orbitControls(canvas, opt, paint, () => cast(spec.index))
  for (const i of document.querySelectorAll('[data-icon]')) mark(i, i.dataset.icon)

  function notify(text) {
    const box = get('feedback')
    box.textContent = text
    box.style.opacity = 1
    clearTimeout(toast)
    toast = setTimeout(() => {
      box.style.opacity = 0
    }, 2100)
  }
  function icon(id, key) {
    mark(get(id).querySelector('i'), key)
  }
  function pressed(element, state) {
    element.setAttribute('aria-pressed', String(state))
  }
  function transport() {
    const on = playing || pending
    icon('play', on ? 'pause' : 'play')
    const action = on ? 'Pause' : 'Play'
    get('play').title = action + ' (Space)'
    get('play').setAttribute('aria-label', action)
    get('all').classList.toggle('on', sequence)
    get('all').querySelector('span').textContent = sequence ? 'Stop all' : 'Play all'
    get('all').title = sequence ? 'Stop the sequence (A)' : 'Play all five attacks in order (A)'
    icon('all', sequence ? 'pause' : 'reel')
    icon('sound', sound ? 'sound' : 'muted')
    pressed(get('sound'), sound)
    get('sound').title = sound ? 'Mute (M)' : 'Unmute (M)'
    pressed(get('loop'), loop)
    get('speed').textContent = rate + '×'
    for (const [i, button] of [...get('rates').children].entries()) pressed(button, rates[i] === rate)
  }
  function label() {
    get('title').textContent = spec.title
    get('place').textContent = spec.level
    get('serial').textContent = String(spec.index + 1).padStart(2, '0')
    get('length').textContent = spec.duration.toFixed(2)
    seek.max = spec.duration
    for (const [i, b] of cards.entries()) b.setAttribute('aria-current', String(i === spec.index))
    get('segments').replaceChildren(
      ...spec.accents.map((at) => {
        const tick = document.createElement('span')
        tick.style.setProperty('--at', (100 * at) / spec.duration + '%')
        return tick
      })
    )
  }
  function draw(samples = 1) {
    engine.render(spec.index, time, samples)
    get('position').textContent = time.toFixed(2)
    seek.value = time
    seek.style.setProperty('--at', (100 * time) / spec.duration + '%')
    seek.setAttribute('aria-valuetext', time.toFixed(2) + ' seconds')
  }
  function paint() {
    clearTimeout(qualityFrame)
    if (!repaint && !playing)
      repaint = requestAnimationFrame(() => {
        repaint = 0
        if (!playing) draw()
      })
    if (!playing && opt.quality > 0) {
      qualityFrame = setTimeout(() => {
        if (!playing && !pending && !scrubbing) draw(opt.quality === 2 ? 8 : 4)
      }, 155)
    }
  }
  function resize() {
    const w = surface.clientWidth,
      h = surface.clientHeight
    if (!w || !h) return
    const width = Math.round(Math.min(w, h * 2.47))
    const height = Math.round(Math.min(h, width / 1.13))
    canvas.style.width = width + 'px'
    canvas.style.height = height + 'px'
    const ratio = Math.min(
      [0.93, 1.42, 2.5][opt.quality],
      devicePixelRatio * (opt.quality === 2 ? 1.42 : 1),
      Math.sqrt([810000, 2050000, 4260000][opt.quality] / (width * height))
    )
    const a = Math.max(4, Math.round(width * ratio)),
      b = Math.max(4, Math.round(height * ratio))
    if (a !== pixelWidth || b !== pixelHeight) {
      pixelWidth = a
      pixelHeight = b
      engine.resize(a, b)
    }
    paint()
  }
  function show(mode) {
    view = mode
    for (const b of document.querySelectorAll('[data-view]')) pressed(b, b.dataset.view === mode)
    opt.level = mode !== 'solo'
    paint()
  }

  function stopSound() {
    source?.stop()
    source = null
  }
  function halt() {
    playToken++
    pending = false
    playing = false
    cancelAnimationFrame(requested)
    stopSound()
    transport()
  }
  function pause() {
    halt()
    paint()
  }
  function clock() {
    return source ? context.currentTime : performance.now() * 0.001
  }
  function nextShot(index) {
    if (sound && !bank.ready(index)) {
      cast(index, sequence)
      return
    }
    const carry = Math.min(0.065, Math.max(0, offset + (clock() - clockAt) * rate - spec.duration))
    const different = spec.index !== index
    spec = catalog[index]
    offset = time = carry
    if (different) reset()
    label()
    stopSound()
    if (sound && context.state === 'running') source = bank.play(spec.id, { offset, rate })
    clockAt = clock()
    draw()
    requested = requestAnimationFrame(advance)
  }
  function advance() {
    if (!playing) return
    time = Math.max(offset, Math.min(spec.duration, offset + (clock() - clockAt) * rate))
    if (time >= spec.duration) {
      const next = spec.index + 1
      if (sequence && (next < catalog.length || loop)) {
        nextShot(next % catalog.length)
        return
      }
      if (!sequence && loop) {
        nextShot(spec.index)
        return
      }
      sequence = false
      halt()
      draw()
      paint()
      return
    }
    draw()
    requested = requestAnimationFrame(advance)
  }
  async function run() {
    halt()
    if (pristine || time >= spec.duration - 0.0001) time = 0
    pristine = false
    pending = true
    const turn = playToken
    transport()
    const resume = sound ? context.resume() : null
    const ready = sound ? bank.prepare(spec.id, true) : null
    draw()
    if (sound) {
      try {
        await Promise.all([resume, ready])
      } catch {
        if (turn !== playToken) return
        sound = false
        notify('Audio unavailable. Playing silently.')
      }
    }
    if (turn !== playToken) return
    requested = requestAnimationFrame(() => {
      if (turn !== playToken) return
      pending = false
      playing = true
      offset = time
      if (sound && context.state === 'running') source = bank.play(spec.id, { offset, rate })
      clockAt = clock()
      transport()
      requested = requestAnimationFrame(advance)
    })
  }
  function toggle() {
    if (playing || pending) pause()
    else run()
  }
  function cast(index, all = false) {
    closeMenus()
    const different = index !== spec.index
    spec = catalog[index]
    time = 0
    sequence = all
    if (different) reset()
    label()
    run()
  }
  function playAll() {
    if (sequence) {
      sequence = false
      pause()
    } else cast(0, true)
  }
  function change(delta) {
    cast((spec.index + delta + catalog.length) % catalog.length)
  }
  function moveTo(target) {
    time = Math.max(0, Math.min(spec.duration, target))
    pristine = false
    paint()
  }
  function step(delta) {
    pause()
    moveTo((Math.round(time * spec.rate) + delta) / spec.rate)
  }
  function jump(direction) {
    pause()
    const hits = direction > 0 ? spec.accents : [...spec.accents].reverse()
    moveTo(hits.find((at) => direction * (at - time) > 0.003) ?? (direction > 0 ? spec.duration : 0))
  }
  function mute() {
    if (!context) {
      notify('Web Audio is unavailable.')
      return
    }
    const running = playing || pending
    sound = !sound
    if (running) run()
    transport()
  }
  function setRate(r) {
    rate = r
    if (playing || pending) run()
    transport()
    closeMenus()
  }
  function repeat() {
    loop = !loop
    transport()
  }
  function closeMenus() {
    for (const id of ['panel', 'rates']) get(id).hidden = true
    for (const id of ['speed', 'options']) get(id).setAttribute('aria-expanded', 'false')
  }
  function pop(id, button) {
    const open = get(id).hidden
    closeMenus()
    if (open) {
      get(id).hidden = false
      get(button).setAttribute('aria-expanded', 'true')
    }
  }
  function controls() {
    pop('panel', 'options')
  }
  function awaken() {
    if (get('restore').hidden) return
    get('restore').classList.add('visible')
    clearTimeout(reveal)
    reveal = setTimeout(() => get('restore').classList.remove('visible'), 1600)
  }
  function hide() {
    closeMenus()
    get('restore').hidden = !document.body.classList.toggle('clean')
    if (!get('restore').hidden) {
      document.activeElement?.blur()
      awaken()
    }
    resize()
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (document.fullscreenEnabled) await document.documentElement.requestFullscreen()
      else hide()
    } catch {
      notify('Full screen is unavailable here.')
    }
  }
  function restore() {
    Object.assign(opt, defaults)
    for (const id of options) {
      const field = get(id)
      if (field.type === 'checkbox') field.checked = opt[id]
      else field.value = opt[id]
    }
    reset()
    resize()
  }
  for (const id of options) {
    const field = get(id)
    field.addEventListener('input', () => {
      opt[id] = field.type === 'checkbox' ? field.checked : Number(field.value)
      if (id === 'quality') resize()
      else paint()
    })
  }
  for (const r of rates) {
    const b = document.createElement('button')
    b.textContent = r + '×'
    b.onclick = () => setRate(r)
    get('rates').append(b)
  }
  const actions = {
    play: toggle,
    prev: () => change(-1),
    next: () => change(1),
    all: playAll,
    speed: () => pop('rates', 'speed'),
    loop: repeat,
    sound: mute,
    options: controls,
    close: closeMenus,
    defaults: restore,
    reset,
    hide,
    restore: hide,
    fullscreen
  }
  for (const [id, action] of Object.entries(actions)) get(id).onclick = action
  for (const [i, b] of cards.entries()) b.onclick = () => cast(i)
  for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => show(b.dataset.view)
  seek.addEventListener('input', () => {
    if (playing || pending) {
      scrubbing = true
      halt()
    }
    moveTo(+seek.value)
  })
  function finishSeek() {
    if (!scrubbing) return
    scrubbing = false
    if (time < spec.duration) run()
    else paint()
  }
  seek.addEventListener('change', finishSeek)
  seek.addEventListener('pointercancel', finishSeek)
  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('.popover,#options,#speed')) closeMenus()
    awaken()
  })
  document.addEventListener('pointermove', awaken)
  document.addEventListener('fullscreenchange', () =>
    icon('fullscreen', document.fullscreenElement ? 'shrink' : 'full')
  )
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
    else paint()
  })
  const keys = {
    ' ': toggle,
    enter: () => cast(spec.index),
    arrowleft: () => change(-1),
    arrowright: () => change(1),
    ',': () => step(-1),
    '.': () => step(1),
    '[': () => jump(-1),
    ']': () => jump(1),
    m: mute,
    l: repeat,
    r: reset,
    f: fullscreen,
    i: () => show(view === 'solo' ? 'scene' : 'solo'),
    a: playAll,
    c: controls,
    h: hide,
    escape: () => {
      closeMenus()
      if (!get('restore').hidden) hide()
    }
  }
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    const key = e.key.toLowerCase()
    if (key !== 'escape' && e.target.matches('select,input:not(#seek)')) return
    if (key === 'enter' && e.target.matches('button:focus-visible, a')) return
    if (e.target === seek && key.startsWith('arrow')) return
    const runKey = keys[key] || (/^[1-5]$/.test(key) ? () => cast(+key - 1) : null)
    if (!runKey) return
    e.preventDefault()
    if (!e.repeat || ',.[]'.includes(key)) runKey()
  })
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    halt()
    problem('Graphics interrupted. Waiting for the GPU to recover.')
  })
  canvas.addEventListener('webglcontextrestored', () => location.reload())
  window.addEventListener('pagehide', (event) => {
    pause()
    if (!event.persisted) {
      clearTimeout(qualityFrame)
      cancelAnimationFrame(repaint)
      bank?.dispose()
      context?.close()
      engine.dispose()
    }
  })
  new ResizeObserver(resize).observe(surface)
  window.addEventListener('resize', resize)
  if (!document.fullscreenEnabled) get('fullscreen').hidden = true
  if (bank) for (const { id } of catalog) bank.prepare(id).catch(() => {})
  label()
  transport()
  restore()
  draw()
  busy.hidden = true
  if (!compact) {
    let i = 1
    const queue = window.requestIdleCallback?.bind(window) ?? ((cb) => setTimeout(cb, 32))
    function prepareNext() {
      if (!document.hidden && !playing && !pending && !scrubbing) {
        engine.warm(i++)
        if (i < catalog.length) queue(prepareNext)
      } else if (i < catalog.length) setTimeout(() => queue(prepareNext), 450)
    }
    requestAnimationFrame(() => requestAnimationFrame(() => queue(prepareNext)))
  }
}
