import { previewSettings } from './engine/vfx'
import './style.css'
import { button, element, label } from './ui/dom'
import { formatScore, showPanel } from './ui/panel'
import { flagshipPrompt } from './ui/flagship'
import { DesktopFeedback } from './ui/desktop'
import { bindShowcase } from './ui/showcase'
import { TICK_HZ, type LevelId, type Replay, type SimInit } from './contract'
import { PROMPTS, UPGRADES } from './sim'
import { Effects } from './audio/effects'
import { BattleMusic } from './audio/music'
import { StepClock } from './engine/clock'
import { FrameMeter, IdleBaseline } from './engine/frames'
import { Flight, verifyReplay } from './engine/session'
import { Controls } from './input/controls'
import { createRange } from './render/range'
import { createOverlay } from './render/overlay'

const vfx = previewSettings(location.search)
let previousSubmitMs: number | undefined
let previousFrame = 0,
  endAt = 0
const canvas = element('space') as HTMLCanvasElement
const clock = new StepClock()
const controls = new Controls()
const showcase = bindShowcase()
const params = new URLSearchParams(location.search)
const soundV2 = vfx.enabled && params.get('audio') !== '1'
const air = params.get('air') !== '0'
const sound = new Effects(updateSound, vfx.enabled, soundV2)
const music = new BattleMusic()
const touch =
  matchMedia('(pointer: coarse)').matches ||
  (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches)
const desktop = new DesktopFeedback()
const deck = element('desktop-controls')
const hint = touch ? '拖动准星锁住舰腹，抬指齐射' : 'WASD / 方向键移动 · 主炮自动开火 · 空格齐射'
const progress = document.querySelector('progress')!
const requested = params.get('level')
const longLevel = requested === 'm1' ? 'm1' : 'm1b'
const defaultInit: SimInit = {
  seed: 1,
  levelId: requested === 'gunship-01' || requested === 'm0' ? requested : longLevel,
}
const scoreKey = () => 'sf2.best.' + defaultInit.levelId
const weapons = ['', '交替', '速射', '双发', '翼炮']
const sectors = ['断环入口', '交叉火网', '旗舰突围']
const measure = params.has('perf')
const baseline = measure && params.get('baseline') === '1' ? new IdleBaseline() : undefined
let sampling = false
let startAfterSample: (() => void) | undefined
let meter = new FrameMeter()
let flight = new Flight(defaultInit)
let screen: 'title' | 'playing' | 'paused' | 'result' = 'title'
let layered = params.get('depth') !== '0'
let debug = params.has('debug')
let lastHull = -1
let lastReplay: Replay | undefined
let replayStart = 0
let frameCount = 0,
  lastSample = 0
let dirty = true
let graphicsLost = false
let contextLosses = 0
let best = 0
try {
  best = Number(localStorage.getItem(scoreKey())) || 0
  sound.enabled = localStorage.getItem('sf2.audio') !== 'off'
  music.enabled = localStorage.getItem('sf2.music') !== 'off'
} catch {
  /* Storage is optional. */
}

if (params.has('music')) music.enabled = params.get('music') !== '0'
let tipTimer = 0
function prefetchMusic() {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  if (screen === 'title' && sound.enabled && !connection?.saveData) music.prefetch()
}
// Start the enabled soundtrack before scene construction and secondary model downloads.
prefetchMusic()
const range = (() => {
  try {
    return createRange(canvas, vfx)
  } catch (reason) {
    element('intro').textContent = '无法启动 3D 画面，请检查浏览器的 WebGL 2 支持。'
    element('tools').hidden = true
    throw reason
  }
})()
const overlay = createOverlay(element('marks') as HTMLCanvasElement, undefined, vfx)
let launchMs = 0
let displayedMusic = music.status
function updateSound() {
  if (!sound.activeContext) music.stop()
  else if (screen === 'playing') music.warm(sound.activeContext)
  const status = sound.status
  button('music').setAttribute('aria-pressed', String(music.enabled))
  displayedMusic = music.status
  button('music').dataset.status = displayedMusic
  button('music').setAttribute('aria-label', music.status === 'unavailable' ? '重试背景音乐' : '背景音乐')
  const needsTap = status === 'pending' && screen !== 'title'
  button('sound').setAttribute('aria-pressed', String(sound.enabled))
  button('sound').dataset.status = status
  element('listen').hidden =
    screen !== 'title' && screen !== 'paused' && !needsTap && status !== 'unavailable'
  label('listen', status === 'unavailable' ? '重试音效' : needsTap ? '点按启声' : '试听音效')
  element('level').hidden = !element('listen').hidden && screen !== 'title'
}
function soundTip(message: string) {
  clearTimeout(tipTimer)
  label('audio-tip', message)
  element('audio-tip').hidden = false
  tipTimer = window.setTimeout(() => {
    element('audio-tip').hidden = true
  }, 2400)
}
function setSound(on: boolean) {
  if (on) {
    sound.enabled = true
    sound.unlock('preview')
    prefetchMusic()
    soundTip(sound.status === 'unavailable' ? '声音启动失败，点按重试' : '正在试听齐射音效')
  } else {
    sound.mute()
    soundTip('全部声音已关闭')
  }
  try {
    localStorage.setItem('sf2.audio', on ? 'on' : 'off')
  } catch {
    /* optional */
  }
}

function updateHud() {
  const s = flight.sim.snapshot,
    p = s.player
  if (p.hull !== lastHull) {
    lastHull = p.hull
    const segments = Array.from({ length: Math.min(p.hullMax, 8) }, (_, i) => {
      const node = document.createElement('i')
      if (i >= p.hull) node.className = 'off'
      return node
    })
    element('hull').replaceChildren(...segments)
    element('hull').setAttribute('aria-label', String(p.hull))
  }
  label('score', formatScore(s.score))
  label('locks', screen === 'result' ? '—' : p.lockTotal + '/' + p.lockCap)
  label('shards', String(s.shards))
  progress.value = s.tick / s.levelLength
  const level = flight.sim.init.levelId
  const seconds = s.tick / TICK_HZ
  const rank = p.weaponLevel
  const upgraded = !!p.upgradedAt && s.tick - p.upgradedAt < 2.5 * TICK_HZ
  element('weapon').hidden = !rank
  const core = rank && s.entities.find((e) => e.kind === 'core' && e.flagship)
  if (rank) {
    const sector = Math.min(2, Math.floor(seconds / 60))
    const flagship = core && s.entities.find((e) => e.id === core.parent)
    label(
      'level',
      (flight.watching ? '回放 · ' : '') +
        (flagship
          ? level === 'm1b' && core
            ? '旗舰 · 核心 ' + core.hp + '/' + core.lockHp
            : '旗舰 ' + Math.ceil((100 * flagship.hp) / flagship.hpMax) + '%'
          : '0' + (sector + 1) + '  /  ' + sectors[sector]),
    )
    label('power', weapons[rank])
    label('rank', 'Lv.' + rank)
    element('weapon').toggleAttribute('data-upgraded', upgraded)
  }
  let prompt = p.lockTotal ? (touch ? '抬指齐射' : '松开左键或按空格齐射') : '准星扫过浮雷、炮台或供能器'
  if (screen === 'result') prompt = '本次飞行结束'
  else if (flight.watching) prompt = '回放中'
  else if (level === 'stub-gunship-01') prompt = '自动演示 · 舰腹锁定'
  else if (overlay.teaching && (touch || p.lockTotal)) prompt = '移开准星，锁定会保留'
  else if (level === 'm0' && seconds >= 35) prompt = touch ? '剩余时间' : '主炮自动开火 · 锁定后空格齐射'
  else if (s.prompt) prompt = PROMPTS[s.prompt][touch ? 'touch' : 'desktop']
  else if (seconds >= 20 && seconds < 25 && (level === 'm0' || rank)) prompt = '空心弹正在上浮，变实后躲避'
  else if (rank && !p.lockTotal && seconds >= 4) {
    const next = UPGRADES[rank - 1]
    const kills = p.defeated ?? 0
    if (seconds >= 157 && seconds < 160) prompt = '旗舰接近 · 锁住左舷供能器'
    else if (next && kills >= next.kills)
      prompt = weapons[next.level] + '就绪 · ' + Math.ceil(next.earliest - seconds) + ' 秒后升级'
    else if (next)
      prompt = '击毁 ' + kills + '/' + next.kills + ' · ' + Math.ceil(next.guaranteed - seconds) + ' 秒内升级'
    else prompt = '翼炮已展开 · 主炮自动开火'
  }
  if (!deck.hidden) {
    const cue = desktop.describe(s)
    if (cue.prompt && (!overlay.teaching || cue.state !== 'ready')) prompt = cue.prompt
    label('target-state', cue.status)
    if (deck.dataset.state !== cue.state) deck.dataset.state = cue.state
    if (deck.hasAttribute('data-precise') !== controls.precise)
      deck.toggleAttribute('data-precise', controls.precise)
  }
  if (!flight.watching && rank && upgraded && screen === 'playing' && !p.lockTotal)
    prompt = '火力升级  /  Lv.' + rank + ' ' + weapons[rank]
  if (!flight.watching && level === 'm1b' && screen === 'playing') {
    if (overlay.danger) prompt = '先躲弹'
    else if (core) prompt = flagshipPrompt(s, core, touch, flight.sim.tuning) || prompt
    else if (overlay.clearNow) prompt = (touch ? '抬指' : '空格') + '齐射 · 拆核清弹'
    else if (vfx.guide && overlay.hintBox?.gain) {
      prompt =
        p.lockTotal === 1 && s.entities.some((e) => e.kind === 'turret' && e.locks)
          ? '两座炮台 · 各锁两格合击'
          : '移开保锁 · 再锁 ' + (p.lockCap - p.lockTotal) + ' 格可合击'
    } else if (seconds >= 157 && seconds < 159 && !p.lockTotal) prompt = '左舷核心 8 格 · 可分次击破'
  }
  label('prompt', prompt)
  label('time', ((s.levelLength - s.tick) / TICK_HZ).toFixed(1) + 's')
}

function show(next: typeof screen, newRecord = false) {
  if (next !== 'playing') {
    sound.stop()
    music.stop(next === 'result')
  }
  screen = next
  if (next !== 'title') {
    sampling = false
    startAfterSample = undefined
    element('baseline').hidden = true
  }
  updateSound()
  element('audio-tip').hidden = true
  previousFrame = 0
  previousSubmitMs = undefined
  meter.interrupt()
  dirty = true
  controls.reset()
  clock.reset()
  document.querySelector('main')!.dataset.screen = next
  element('intro').hidden = next !== 'title'
  element('panel').hidden = next !== 'paused' && next !== 'result'
  element('hud').hidden = element('strip').hidden = next === 'title'
  element('tools').hidden = next !== 'title'
  button('pause').disabled = next !== 'playing'
  element('error').hidden = true
  const demo = flight.sim.init.levelId === 'stub-gunship-01'
  deck.hidden = touch || flight.watching || demo || next === 'result'
  if (next === 'title') {
    label('target-state', '瞄准叠锁，锁数越多倍率越高')
    deck.dataset.state = 'idle'
    deck.removeAttribute('data-precise')
  }
  const long = defaultInit.levelId === 'm1' || defaultInit.levelId === 'm1b'
  const title = long
    ? defaultInit.levelId === 'm1b'
      ? '断环突围 B · 180 s'
      : '断环突围 A · 180 s'
    : defaultInit.levelId === 'm0'
      ? '断环突袭 · 60 s'
      : '首舰演练 · 24.5 s'
  label('level', flight.watching ? '飞行回放' : demo ? '齐射演示' : long ? '三阶段  /  四级火力' : title)
  label('mission-name', title)
  label('mission', long ? '切换 60s' : '切换 180s')
  label('start', long ? '开始突围' : '开始突袭')
  label('best', formatScore(best))
  if (next === 'paused' || next === 'result') {
    showPanel(
      flight,
      next,
      newRecord,
      hint,
      measure ? meter.report() : null,
      vfx.enabled ? vfx.quality.tier : undefined,
    )
  }
}

function launch(levelId: LevelId = defaultInit.levelId, playback?: ReturnType<typeof verifyReplay>) {
  launchMs = Math.round(performance.now())
  desktop.reset()
  vfx.quality.reset()
  if (screen !== 'title') range.retryFailed()
  range.clear()
  overlay.reset()
  sound.resetTiming()
  music.reset()
  meter = new FrameMeter()
  contextLosses = 0
  lastHull = -1
  lastReplay = playback?.replay
  replayStart = 0
  flight = playback
    ? new Flight(playback.replay.init, playback.replay.meta, playback.inputs)
    : new Flight(
        { ...defaultInit, levelId },
        { device: touch ? 'touch' : 'desktop', ua: navigator.userAgent, startedAt: new Date().toISOString() },
      )
  show('playing')
}

function finish() {
  const s = flight.sim.snapshot
  const newRecord =
    flight.eligibleForRecord && flight.sim.init.levelId === defaultInit.levelId && s.score > best
  if (newRecord) {
    best = s.score
    try {
      localStorage.setItem(scoreKey(), String(best))
    } catch {
      /* session only */
    }
  }
  endAt = performance.now()
  show('result', newRecord)
}
function step() {
  if (screen !== 'playing') return
  const input = controls.read(flight.sim.tuning)
  flight.step(input)
  if (!deck.hidden) desktop.advance(flight.sim.snapshot, flight.events, input)
  if (input.fire === 'key' && flight.events.some((e) => e.t === 'volley' && e.cause === 'key')) {
    controls.confirmKeyVolley()
  }
  if (measure) meter.observe(flight.events)
  range.advance(flight.sim.snapshot, flight.events)
  overlay.advance(flight.sim.snapshot, flight.events)
  music.step(sound.activeContext, flight.sim.snapshot.tick, flight.events, flight.sim.snapshot.levelLength)
  if (music.status !== displayedMusic) updateSound()
  sound.beginTick(flight.events, flight.sim.snapshot.entities, vfx.quality.tier > 0 && air, overlay.clearNow)
  let cannonPlayed = false
  for (const e of flight.events) {
    if (e.t === 'spawn' && e.kind === 'shot') {
      if (cannonPlayed) continue
      cannonPlayed = true
    }
    sound.play(
      e,
      flight.sim.snapshot.entities,
      flight.sim.snapshot.player.lockCap,
      flight.sim.snapshot.player.x,
      music.status === 'playing',
    )
  }
  if (flight.finished) finish()
}

function frame(now: number) {
  if (graphicsLost) {
    requestAnimationFrame(frame)
    return
  }
  if (sampling && baseline) {
    if (!document.hidden) baseline.sample(now)
    if (baseline.result) {
      sampling = false
      label('baseline', '空场 ' + baseline.result.fps + ' FPS · P95 ' + baseline.result.p95Ms + ' ms')
      startAfterSample?.()
    }
  } else if (screen === 'playing' || screen === 'title' || dirty) {
    const previousTier = vfx.quality.tier
    const previousPlayer = range.playerAdoptedAt
    const previousUnits = range.unitsAdoptedAt
    // Attribute the measured interval to the quality used to render it.
    if (measure && screen === 'playing')
      meter.record(now, flight.sim.snapshot.tick, vfx.enabled ? vfx.quality.tier : undefined)
    if (vfx.enabled && screen === 'playing') {
      if (previousFrame) vfx.quality.sample(now - previousFrame, flight.sim.snapshot.tick, previousSubmitMs)
      previousFrame = now
      const tier = String(vfx.quality.tier)
      if (canvas.dataset.quality !== tier) canvas.dataset.quality = tier
    }
    const recording = measure && screen === 'playing'
    const automatic = screen === 'playing' && vfx.enabled && vfx.quality.fixed === undefined
    const start = recording || automatic ? performance.now() : 0
    const alpha = screen === 'playing' ? clock.advance(now, step) : 1
    const a = screen === 'playing' ? alpha : 1
    const { snapshot, tuning } = flight.sim
    const trace = recording && screen === 'playing' && meter.traceFrame(snapshot.tick)
    const updated = trace ? performance.now() : 0
    range.draw(snapshot, tuning, a, layered, screen === 'title' ? showcase(now / 48) : null)
    const drawn = trace ? performance.now() : 0
    if (measure && screen === 'playing') {
      if (previousTier !== vfx.quality.tier) meter.transition('quality', snapshot.tick, Number(canvas.dataset.worldDpr))
      if (previousPlayer !== range.playerAdoptedAt) meter.transition('swift', snapshot.tick)
      if (previousUnits !== range.unitsAdoptedAt) meter.transition('units', snapshot.tick)
    }
    if (screen !== 'title') {
      const resultTail =
        screen === 'result' ? Math.max(0, Math.floor(((now - endAt) * TICK_HZ) / 1000)) : undefined
      overlay.draw(snapshot, tuning, a, debug, layered, resultTail, flight.sim.init.mode?.volley === 'auto')
      updateHud()
      if (trace || automatic) {
        const end = performance.now()
        previousSubmitMs = end - start
        if (trace) meter.submitted(snapshot.tick, vfx.quality.tier, start, updated, drawn, end)
      }
    }
    const hidden = !debug || screen !== 'playing'
    if (element('fps').hidden !== hidden) element('fps').hidden = hidden
    if (debug) frameCount++
    if (debug && now - lastSample >= 500) {
      label('fps', Math.round((frameCount * 1000) / (now - lastSample)) + ' FPS')
      frameCount = 0
      lastSample = now
    }
    dirty = vfx.enabled && screen === 'result' && now - endAt < 250
  }
  requestAnimationFrame(frame)
}

function changeDepth() {
  label('depth', layered ? '纵深开' : '纵深关')
  button('depth').setAttribute('aria-pressed', String(layered))
  dirty = true
}
function pause() {
  if (screen !== 'playing') return
  if (measure) meter.pausedAt(flight.sim.snapshot.tick)
  show('paused')
}
function error(message: string) {
  label('error', message)
  element('error').hidden = false
}
function playData(data: unknown, startSeconds = 0) {
  if (graphicsLost) return
  const checked = verifyReplay(data)
  launch(checked.replay.init.levelId, checked)
  if (Number.isFinite(startSeconds) && startSeconds > 0) {
    replayStart = startSeconds
    flight.seek(checked.replay, Math.min(checked.replay.ticks - 1, Math.round(startSeconds * TICK_HZ)))
  }
  if (checked.warnings.length) error('回放版本与当前版本不同')
}
function download() {
  // Optional local measurements describe this playback device, never the recorded pilot.
  // Keep diagnostics outside the replay contract and never feed them back into the simulation.
  const recording = flight.export()
  const replay = measure
    ? {
        ...recording,
        diagnostics: {
          version: 1,
          build: new URL(import.meta.url).pathname.split('/').pop(),
          playback: flight.watching,
          units: canvas.dataset.units,
          unitsAdoptedAt: range.unitsAdoptedAt,
          playerModel: canvas.dataset.model,
          playerAdoptedAt: range.playerAdoptedAt,
          startup: { launchMs, ...range.playerTiming, ...music.timing },
          gunshipModel: canvas.dataset.gunship,
          worldDpr: Number(canvas.dataset.worldDpr),
          hudDpr: Math.min(2, devicePixelRatio),
          depth: layered,
          shadows: vfx.shadows,
          contextLosses,
          vfx: vfx.bare ? 'off' : vfx.enabled ? 'v3' : 'legacy',
          guide: vfx.enabled && vfx.guide,
          audio: sound.status,
          soundVersion: soundV2 ? 2 : 1,
          music: music.enabled ? 'bwv847' : 'off',
          musicStatus: music.status,
          musicStartTick: music.startTick,
          musicSession: music.report(),
          baseline: baseline?.result,
          airEnabled: soundV2 && air,
          viewport: [innerWidth, innerHeight],
          dpr: devicePixelRatio,
          qualityChanges: vfx.quality.changes,
          pacing30: vfx.quality.pacing,
          qualityMode: params.get('quality') ?? 'auto',
          frames: meter.report(),
        },
      }
    : recording
  const url = URL.createObjectURL(new Blob([JSON.stringify(replay)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'sf2-' + replay.init.levelId + '-' + replay.ticks + '.json'
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
function on(id: string, action: () => void) {
  button(id).onclick = () => {
    button(id).blur()
    action()
  }
}
controls.bind(
  canvas,
  () => screen === 'playing' && !flight.watching && flight.sim.init.levelId !== 'stub-gunship-01',
)
on('start', () => {
  launch()
  sound.unlock('launch')
})
on('mission', () => {
  defaultInit.levelId = defaultInit.levelId === 'm1' || defaultInit.levelId === 'm1b' ? 'm0' : longLevel
  try {
    best = Number(localStorage.getItem(scoreKey())) || 0
  } catch {
    best = 0
  }
  const url = new URL(location.href)
  url.searchParams.set('level', defaultInit.levelId)
  url.searchParams.delete('replay')
  url.searchParams.delete('at')
  history.replaceState(null, '', url)
  launch()
  show('title')
})
on('demo', () => {
  launch('stub-gunship-01')
  sound.unlock('launch')
})
on('pause', pause)
on('continue', () => {
  const restart = screen === 'result' && !lastReplay
  if (screen === 'paused') show('playing')
  else if (lastReplay) playData(lastReplay, replayStart)
  else launch()
  sound.unlock(restart ? 'launch' : 'resume')
})
on('home', () => {
  launch()
  show('title')
  prefetchMusic()
})
on('depth', () => {
  layered = !layered
  changeDepth()
})
on('save', download)
on('listen', () => setSound(true))
on('sound', () => setSound(!sound.enabled))
on('music', () => {
  music.enabled = !music.enabled || music.status === 'unavailable'
  music.retry()
  prefetchMusic()
  if (music.enabled && sound.enabled && screen === 'playing' && sound.status !== 'ready') sound.unlock()
  updateSound()
  soundTip(
    !music.enabled
      ? '背景音乐已关闭'
      : !sound.enabled
        ? '音乐已开启，当前为总静音'
        : '战斗音乐 · 巴赫 BWV 847',
  )
  try {
    localStorage.setItem('sf2.music', music.enabled ? 'on' : 'off')
  } catch {
    /* Storage is optional. */
  }
})
canvas.addEventListener('pointerdown', () => {
  if (sound.status === 'pending') sound.unlock()
})
const file = element('file') as HTMLInputElement
on('load', () => {
  sound.unlock()
  file.click()
})
file.onchange = async () => {
  const selected = file.files?.[0]
  if (!selected) return
  file.value = ''
  try {
    if (selected.size > 1_000_000) throw Error()
    playData(JSON.parse(await selected.text()))
  } catch {
    error('无法校验回放，请选择完整的 SF2 JSON 文件')
  }
}
// Three.js restores its GPU objects. Keep the clock stopped until the player resumes.
function setGraphicsLost(lost: boolean) {
  graphicsLost = lost
  if (lost) {
    contextLosses++
    pause()
    if (sampling) baseline?.interrupt()
  }
  for (const id of ['start', 'continue', 'demo', 'load', 'mission', 'home']) button(id).disabled = lost
  element('graphics-status').hidden = !lost
  dirty = true
}
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault()
  setGraphicsLost(true)
})
canvas.addEventListener('webglcontextrestored', () => setGraphicsLost(false))
window.addEventListener('blur', pause)
window.addEventListener('pagehide', pause)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (sampling) baseline?.interrupt()
    pause()
  }
})
// ResizeObserver runs after layout. Redraw even while paused when the canvas backing store resets.
new ResizeObserver(() => {
  dirty = true
}).observe(canvas)
window.addEventListener('resize', () => {
  dirty = true
})
window.addEventListener('keydown', (e) => {
  if (graphicsLost || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (screen === 'paused') {
      sound.unlock()
      show('playing')
    } else pause()
  } else if (e.code === 'KeyR') {
    launch()
    sound.unlock('launch')
  } else if (e.code === 'KeyV') {
    layered = !layered
    changeDepth()
  } else if (e.code === 'KeyH') {
    debug = !debug
    dirty = true
  } else if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
    if (screen === 'title') button('start').click()
    else if (screen !== 'playing') button('continue').click()
  }
})

label('hint', hint)
changeDepth()
show('title')
if (baseline) {
  void range.ready.then(() => {
    if (screen !== 'title') return
    sampling = true
    element('baseline').hidden = false
  })
}
if (params.get('level') === 'stub-gunship-01') launch('stub-gunship-01')
const sample = params.get('replay')
if (sample && /^[a-z0-9_-]+$/i.test(sample)) {
  fetch('./replays/' + sample + '.json')
    .then((response) => response.json())
    .then(async (data) => {
      // On a cold visit the tiny replay can beat the GLB. Give the model a bounded
      // head start without blocking manual launch. Late arrival uses the same safe swap gate.
      if (baseline) await range.ready
      else await Promise.race([range.ready, new Promise((resolve) => setTimeout(resolve, 1500))])
      if (screen !== 'title') return
      const start = () => {
        try {
          playData(data, Number(params.get('at')))
        } catch {
          error('无法校验示例回放')
        }
      }
      if (sampling) startAfterSample = start
      else start()
    })
    .catch(() => {
      if (screen === 'title') error('未找到可用的示例回放')
    })
}
if (import.meta.env.DEV) {
  Object.assign(window, {
    __sf2: {
      snapshot: () => structuredClone(flight.sim.snapshot),
      frames: () => meter.report(),
      exportReplay: () => flight.export(),
      loadReplay: playData,
      step: () => {
        if (screen !== 'paused') return
        show('playing')
        step()
        pause()
      },
      jump: (tick: number) => {
        flight.seek(lastReplay ?? flight.export(), tick, true)
        meter = new FrameMeter()
        lastReplay = undefined
        desktop.reset()
        vfx.quality.reset()
        range.clear()
        overlay.reset()
        sound.resetTiming()
        music.reset()
        show(flight.finished ? 'result' : 'paused')
      },
    },
  })
}
requestAnimationFrame(frame)
