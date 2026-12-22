import { catalog } from './fx/catalog.mjs'
import { synth } from './fx/synth.mjs'
import { shot } from './stage/travel.mjs'
import { world } from './stage/world.mjs'

const $ = (q) => document.querySelector(q),
  $$ = (q) => Array.from(document.querySelectorAll(q))
const icons = {
  pair: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M12 2v20M5 12h4m6 0h4"/>',
  cube: '<path d="m12 2 9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5"/>',
  isolate:
    '<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6M12 6l1.5 4.5L18 12l-4.5 1.5L12 18l-1.5-4.5L6 12l4.5-1.5Z"/>',
  film: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 9h20M9 4 6 9m10-5-3 5m-3 3 5 2.5-5 2.5Z"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3ZM16 10l5 5m0-5-5 5"/>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3Zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  tune: '<path d="M3 7h3m6 0h9M3 17h9m6 0h3"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>',
  full: '<path d="M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5"/>',
  shrink: '<path d="M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6"/>',
  spark:
    '<path d="M12 1 15 9l8 3-8 3-3 8-3-8-8-3 8-3Zm-8 3 2 2m14-2-2 2M4 20l2-2m14 2-2-2"/><circle cx="12" cy="12" r="1.1"/>',
  pause: '<path d="M6 4h4v16H6zm8 0h4v16h-4Z" fill="currentColor" stroke="none"/>',
  play: '<path d="m6 4 13 8-13 8Z" fill="currentColor"/>',
  loop: '<path d="M16 3l3 3-3 3m3-3H7a4 4 0 0 0-4 4v2m5 9-3-3 3-3m-3 3h12a4 4 0 0 0 4-4v-2"/>',
  once: '<path d="M16 3l3 3-3 3m3-3H7a4 4 0 0 0-4 4v2m5 9-3-3 3-3m-3 3h12a4 4 0 0 0 4-4v-2M11 11l1.5-1v4.5"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  x: '<path d="M5 5l14 14M19 5 5 19"/>'
}
const icon = (el, key) => {
  el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons[key] + '</svg>'
}
$$('i').forEach((i) => icon(i, i.dataset.icon))
const scene = $('#scene'),
  reference = $('#reference'),
  bar = $('#timebar')
const bound = (x, a, b) => Math.min(b, Math.max(a, x))
let index = 0,
  time = 0.11,
  playing = true,
  mode = 'live',
  rate = 1,
  repeat = 0,
  dirty = true,
  prev = 0,
  stage = null
let messageTimeout,
  audio = null,
  source = null,
  volume = null,
  enabled = false,
  mutedByUser = false
const buffers = [],
  pcm = []
const gameplay = { yaw: 0, elevation: 46, zoom: 1, moving: false }
const compare = () => mode === 'compare'
const referenceContext = reference.getContext('2d', { alpha: false })
const show = (message) => {
  clearTimeout(messageTimeout)
  $('#notice').textContent = message
  messageTimeout = setTimeout(() => ($('#notice').textContent = ''), 2300)
}
const updateRange = (el) =>
  el.style.setProperty('--progress', (100 * (el.value - el.min)) / (el.max - el.min) + '%')
function makeSounds() {
  const code =
    'const make=' +
    synth.toString() +
    ';onmessage=e=>{for(const [i,s] of e.data.entries()){const pair=make(s);postMessage([i,pair],pair.map(x=>x.buffer))}}'
  const fallback = () => {
    for (const [i, s] of catalog.entries()) if (!pcm[i]) pcm[i] = synth(s)
    syncSound()
  }
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
  let worker
  try {
    worker = new Worker(url)
  } catch {
    URL.revokeObjectURL(url)
    fallback()
    return
  }
  worker.onmessage = ({ data: [i, channels] }) => {
    pcm[i] = channels
    if (i === index && enabled) syncSound()
    if (pcm.filter(Boolean).length === catalog.length) {
      worker.terminate()
      URL.revokeObjectURL(url)
    }
  }
  worker.onerror = () => {
    worker.terminate()
    URL.revokeObjectURL(url)
    fallback()
  }
  worker.postMessage(catalog)
}
function stopSound() {
  if (!source) return
  const t = audio.currentTime
  volume.gain.cancelScheduledValues(t)
  volume.gain.setTargetAtTime(0, t, 0.005)
  source.stop(t + 0.025)
  source = null
}
function syncSound() {
  stopSound()
  if (!enabled || !audio || !playing || !pcm[index] || time >= 5 || document.hidden) return
  if (!buffers[index]) {
    const buffer = audio.createBuffer(2, pcm[index][0].length, 48000)
    pcm[index].forEach((arr, channel) => buffer.copyToChannel(arr, channel))
    buffers[index] = buffer
  }
  source = audio.createBufferSource()
  source.buffer = buffers[index]
  source.playbackRate.value = rate
  volume = audio.createGain()
  const now = audio.currentTime
  volume.gain.setValueAtTime(0, now)
  volume.gain.linearRampToValueAtTime(0.85, now + 0.008)
  source.connect(volume)
  volume.connect(audio.destination)
  const clip = source,
    bus = volume
  clip.onended = () => {
    clip.disconnect()
    bus.disconnect()
    if (source === clip) source = null
  }
  clip.start(now, time)
}
function sound(on) {
  if (on) {
    audio ??= new AudioContext()
    audio.resume()
  }
  enabled = on
  icon($('#sound i'), on ? 'sound' : 'mute')
  $('#sound span').textContent = on ? 'Sound on' : 'Sound off'
  $('#sound').ariaLabel = on ? 'Mute sound' : 'Enable sound'
  syncSound()
}
function unlock() {
  if (!mutedByUser && !enabled) sound(true)
  else if (enabled) audio.resume()
}
function updateTime() {
  $('#now').textContent = time.toFixed(2)
  bar.value = time
  updateRange(bar)
}
function play(val) {
  playing = val
  prev = performance.now()
  icon($('#toggle i'), playing ? 'pause' : 'play')
  $('#toggle').ariaLabel = playing ? 'Pause' : 'Play'
  syncSound()
}
function seek(t) {
  time = bound(t, 0, 5)
  dirty = true
  updateTime()
  prev = performance.now()
  syncSound()
}
function toggle() {
  if (time >= 4.994) seek(0)
  if (!playing) unlock()
  play(!playing)
}
function setIndex(i) {
  index = (i + catalog.length) % catalog.length
  const s = catalog[index]
  $('#name').textContent = s.title
  $('#element').textContent = s.type
  $('#number').textContent = '0' + (index + 1)
  $('#impact').replaceChildren(
    ...s.hits.map((hit) => {
      const mark = document.createElement('b')
      mark.style.left = hit.at * 20 + '%'
      return mark
    })
  )
  $$('.pick').forEach((el, j) => (el.ariaPressed = '' + (index === j)))
  dirty = true
}
function panel(open) {
  $('#settings').hidden = !open
  $('#tune').ariaExpanded = '' + open
}
function switchMode(next) {
  mode = next
  panel(false)
  stage.aim.value = 0
  Object.assign(stage.state, gameplay, { showFloor: next !== 'solo', moving: next === 'motion' || compare() })
  stage.state.point.set(0, 0, 0)
  reference.hidden = !compare()
  scene.ariaLabel = compare()
    ? 'Free camera. Drag to orbit, click to replay.'
    : '3D attack. Click to cast, drag to orbit, scroll to zoom.'
  $('#tip').textContent = compare() ? 'Drag the free camera to orbit' : 'Click to cast · Drag to orbit'
  values()
  resize()
}
function cast(i = index, pos = null) {
  unlock()
  if (pos) stage.state.point.copy(pos)
  else stage.state.point.set(0, 0, 0)
  stage.aim.value = 0
  setIndex(i)
  time = 0
  updateTime()
  play(true)
}
function repeatMode(val) {
  repeat = val
  const label = ['Play all', 'Repeat one', 'Play once'][repeat]
  $('#loop').title = label + ' · L'
  $('#loop').ariaLabel = label
  $('#loop').ariaPressed = '' + (repeat !== 2)
  icon($('#loop i'), repeat === 1 ? 'once' : 'loop')
}
function cycle() {
  repeatMode((repeat + 1) % 3)
  show($('#loop').ariaLabel)
}
function next() {
  if (repeat === 2) {
    play(false)
    seek(5)
    return
  }
  if (repeat === 0) {
    setIndex(index + 1)
    stage.state.point.set(0, 0, 0)
  }
  time = 0
  dirty = true
  syncSound()
}
function speed() {
  const speeds = [1, 1.5, 2, 0.25, 0.5, 0.75]
  rate = speeds[(speeds.indexOf(rate) + 1) % speeds.length]
  $('#speed').textContent = rate + '×'
  syncSound()
}
function minimal() {
  const hide = document.body.classList.toggle('minimal')
  $('#ui').inert = hide
  $('#restore').hidden = !hide
  panel(false)
  resize()
}
function full() {
  if (document.fullscreenElement) document.exitFullscreen()
  else if (document.documentElement.requestFullscreen)
    document.documentElement
      .requestFullscreen()
      .catch(() => show('Full screen is unavailable in this window.'))
  else show('Use your browser’s full screen command.')
}
document.onfullscreenchange = () => icon($('#full i'), document.fullscreenElement ? 'shrink' : 'full')
function values() {
  if (!compare()) mode = !stage.state.showFloor ? 'solo' : stage.state.moving ? 'motion' : 'live'
  document.body.dataset.mode = mode
  for (const button of $$('nav button')) button.ariaPressed = String(button.dataset.mode === mode)
  for (const el of $$('#values input')) {
    if (el.type === 'checkbox') {
      el.checked = stage.state[el.name]
      continue
    }
    el.value = stage.state[el.name]
    el.previousElementSibling.value =
      el.name === 'elevation' ? el.value + '°' : Math.round(el.value * 100) + '%'
    updateRange(el)
  }
  dirty = true
}
function releaseCamera() {
  if (!stage.state.moving) return
  const [yaw, elevation, zoom] = shot(index, time)
  Object.assign(stage.state, { moving: false, yaw, elevation, zoom })
  values()
}
function center() {
  Object.assign(stage.state, gameplay)
  stage.state.point.set(0, 0, 0)
  stage.aim.value = 0
  values()
}
function resize() {
  const { width, height } = scene.getBoundingClientRect()
  if (width < 1 || height < 1) return
  const pixels = compare() ? 1375000 : 2750000
  const px = Math.min(devicePixelRatio || 1, 2, Math.sqrt(pixels / (width * height)))
  stage.resize(Math.round(width * px), Math.round(height * px))
  if (compare()) {
    reference.width = scene.width
    reference.height = scene.height
  }
  dirty = true
}
function controls() {
  stage.resize(320, 180)
  catalog.forEach((s, i) => {
    const b = document.createElement('button')
    b.className = 'pick'
    b.ariaLabel = s.title
    b.title = s.title + ' · ' + (i + 1)
    b.innerHTML = '<img alt="" draggable="false"><span>' + (i + 1) + '</span>'
    stage.render(i, s.peak)
    b.firstChild.src = scene.toDataURL('image/jpeg', 0.9)
    stage.render(i, s.hit + 0.2)
    b.onclick = () => cast(i)
    $('#picks').appendChild(b)
  })
  $$('nav button').forEach((b) => (b.onclick = () => switchMode(b.dataset.mode)))
  $('#toggle').onclick = toggle
  $('#sound').onclick = () => {
    mutedByUser = enabled
    sound(!enabled)
  }
  $('#cast').onclick = () => cast()
  $('#loop').onclick = cycle
  $('#speed').onclick = speed
  $('#hide').onclick = minimal
  $('#restore').onclick = minimal
  $('#tune').onclick = () => panel($('#settings').hidden)
  $('#close').onclick = () => panel(false)
  $('#full').onclick = full
  $('#reset').onclick = () => {
    for (const el of $$('#values input'))
      stage.state[el.name] = el.type === 'checkbox' ? el.defaultChecked : Number(el.defaultValue)
    center()
  }
  for (const el of $$('#values input'))
    el.oninput = () => {
      const val = el.type === 'checkbox' ? el.checked : Number(el.value)
      if (el.name === 'zoom' || el.name === 'elevation') releaseCamera()
      stage.state[el.name] = val
      stage.aim.value = 0
      values()
    }
  let resume = false
  bar.onpointerdown = () => {
    resume = playing
    play(false)
  }
  bar.oninput = () => seek(+bar.value)
  bar.onchange = () => {
    if (resume) play(true)
    resume = false
  }
  bar.onpointerup = () => {
    if (resume) play(true)
    resume = false
  }
  const pointer = (e) => {
    const r = scene.getBoundingClientRect()
    return stage.point((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
  }
  let held = null
  scene.onpointerdown = (e) => {
    if (!$('#settings').hidden) {
      panel(false)
      return
    }
    scene.setPointerCapture(e.pointerId)
    held = { x: e.clientX, y: e.clientY, yaw: stage.state.yaw, el: stage.state.elevation, drag: false }
  }
  scene.onpointermove = (e) => {
    if (held) {
      const dx = e.clientX - held.x,
        dy = e.clientY - held.y
      if (!held.drag && Math.hypot(dx, dy) < 5) return
      if (!held.drag && stage.state.moving) {
        releaseCamera()
        held.yaw = stage.state.yaw
        held.el = stage.state.elevation
      }
      held.drag = true
      stage.aim.value = 0
      scene.classList.add('moving')
      stage.state.yaw = held.yaw - dx * 0.38
      stage.state.elevation = bound(held.el + dy * 0.24, 20, 86)
      values()
    } else if (e.pointerType === 'mouse' && !compare() && !stage.state.moving && stage.state.showFloor) {
      pointer(e)
      dirty = true
    }
  }
  scene.onpointerleave = () => {
    stage.aim.value = 0
    dirty = true
  }
  scene.onpointercancel = () => {
    held = null
    scene.classList.remove('moving')
  }
  scene.onpointerup = (e) => {
    if (held && !held.drag) cast(index, compare() ? null : pointer(e))
    held = null
    scene.classList.remove('moving')
  }
  scene.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      releaseCamera()
      stage.state.zoom = bound(stage.state.zoom * Math.exp(-e.deltaY * 0.00125), 0.7, 1.8)
      stage.aim.value = 0
      values()
    },
    { passive: false }
  )
  reference.onclick = toggle
  window.onresize = resize
  document.onvisibilitychange = () => {
    prev = performance.now()
    if (document.hidden) stopSound()
    else if (playing) play(true)
  }
  document.onkeydown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
    if (e.target.matches('input') && ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key))
      return
    const k = e.key.toLowerCase()
    if (k === ' ') {
      e.preventDefault()
      cast()
    } else if (/^[123456]$/.test(k)) cast(+k - 1)
    else if (k === 'arrowright' || k === 'arrowleft') cast(index + (k === 'arrowright' ? 1 : -1))
    else if (k === 'k') toggle()
    else if (k === 'm') $('#sound').click()
    else if (k === 'h') minimal()
    else if (k === 'l') cycle()
    else if (k === 'r') center()
    else if (k === 'd') {
      stage.state.moving = !stage.state.moving
      stage.aim.value = 0
      values()
    } else if (k === 'f') full()
    else if (k === '[' || k === ']') {
      const hits = catalog[index].hits
      const target =
        k === ']'
          ? hits.find((h) => h.at > time + 0.002) || hits[0]
          : [...hits].reverse().find((h) => h.at < time - 0.002) || hits.at(-1)
      e.preventDefault()
      play(false)
      seek(target.at)
    } else if (k === ',' || k === '.') {
      e.preventDefault()
      play(false)
      seek((Math.round(time * 24) + (k === ',' ? -1 : 1)) / 24)
    } else if (k === 'c') panel($('#settings').hidden)
    else if (k === 'escape') {
      panel(false)
      if (document.body.classList.contains('minimal')) minimal()
    }
  }
}
function draw() {
  const t = Math.max(0.009, time)
  if (compare()) {
    stage.render(index, t, gameplay)
    referenceContext.drawImage(scene, 0, 0)
  }
  stage.render(index, t)
  dirty = false
}
function tick(ts) {
  if (playing && !document.hidden) {
    time += Math.max(0, ts - prev) * 0.001 * rate
    if (time >= 5) next()
    dirty = true
    updateTime()
  }
  prev = ts
  if (dirty) draw()
  requestAnimationFrame(tick)
}
function start() {
  try {
    stage = world(scene)
    controls()
    setIndex(0)
    makeSounds()
    repeatMode(0)
    resize()
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      stage.state.shake = false
      playing = false
    }
    values()
    updateTime()
    draw()
    play(playing)
    $('#boot').classList.add('done')
    requestAnimationFrame(tick)
  } catch (err) {
    console.error(err)
    $('#ui').hidden = true
    $('#boot').removeAttribute('aria-hidden')
    $('#boot').role = 'alert'
    $('#boot').textContent =
      'Afterstrike could not start. Use a WebGL 2 browser with hardware acceleration enabled.'
  }
}
start()
