import { previewSettings } from './engine/vfx'
import './style.css'
import { bindShowcase } from './ui/showcase'
import { TICK_HZ, type LevelId, type Replay, type SimInit } from './contract'
import { PROMPTS } from './sim'
import { Effects } from './audio/effects'
import { StepClock } from './engine/clock'
import { FrameMeter } from './engine/frames'
import { Flight, verifyReplay } from './engine/session'
import { Controls } from './input/controls'
import { createRange } from './render/range'
import { createOverlay } from './render/overlay'

const element = (id: string) => document.getElementById(id)!
const button = (id: string) => element(id) as HTMLButtonElement
function label(id: string, text: string) {
  const node = element(id)
  if (node.textContent !== text) node.textContent = text
}

const vfx = previewSettings(location.search)
let previousFrame = 0,
  endAt = 0
const canvas = element('space') as HTMLCanvasElement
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
const clock = new StepClock()
const controls = new Controls()
const showcase = bindShowcase()
const params = new URLSearchParams(location.search)
const soundV2 = vfx.enabled && params.get('audio') !== '1'
const air = params.get('air') !== '0'
const sound = new Effects(updateSound, vfx.enabled, soundV2)
const touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0
const hint = touch ? '拖动准星锁住舰腹，抬指齐射' : '拖动或方向键瞄准，松开左键或按空格齐射'
const progress = document.querySelector('progress')!
const defaultInit: SimInit = { seed: 1, levelId: params.get('level') === 'gunship-01' ? 'gunship-01' : 'm0' }
const scoreKey = 'sf2.best.' + defaultInit.levelId
const measure = params.has('perf')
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
let best = 0
try {
  best = Number(localStorage.getItem(scoreKey)) || 0
  sound.enabled = localStorage.getItem('sf2.audio') !== 'off'
} catch {
  /* Storage is optional. */
}

let tipTimer = 0
function updateSound() {
  const status = sound.status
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
    sound.unlock(true)
    soundTip(sound.status === 'unavailable' ? '声音启动失败，点按重试' : '正在试听齐射音效')
  } else {
    sound.mute()
    soundTip('音效已关闭')
  }
  try {
    localStorage.setItem('sf2.audio', on ? 'on' : 'off')
  } catch {
    /* optional */
  }
}

function formatScore(value: number) {
  return String(value).padStart(6, '0')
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
  label('locks', p.lockTotal + '/' + p.lockCap)
  label('shards', String(s.shards))
  progress.value = s.tick / s.levelLength
  const level = flight.sim.init.levelId
  const seconds = s.tick / TICK_HZ
  let prompt = p.lockTotal ? (touch ? '抬指齐射' : '松开左键或按空格齐射') : '准星扫过青色目标即可锁定'
  if (screen === 'result') prompt = '本次飞行结束'
  else if (flight.watching) prompt = '回放中'
  else if (level === 'stub-gunship-01') prompt = '自动演示 · 舰腹锁定'
  else if (overlay.teaching) prompt = '移开准星，锁定会保留'
  else if (level === 'm0' && seconds >= 35) prompt = '剩余时间'
  else if (s.prompt) prompt = PROMPTS[s.prompt][touch ? 'touch' : 'desktop']
  else if (level === 'm0' && seconds >= 20 && seconds < 25) prompt = '空心弹正在上浮，变实后躲避'
  label('prompt', prompt)
  label('time', ((s.levelLength - s.tick) / TICK_HZ).toFixed(1) + 's')
}

function show(next: typeof screen) {
  if (next !== 'playing') sound.stop()
  screen = next
  updateSound()
  element('audio-tip').hidden = true
  previousFrame = 0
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
  const s = flight.sim.snapshot
  const demo = flight.sim.init.levelId === 'stub-gunship-01'
  label(
    'level',
    flight.watching
      ? '飞行回放'
      : demo
        ? '齐射演示'
        : defaultInit.levelId === 'm0'
          ? '断环突袭  /  60 s'
          : '首舰演练  /  24.5 s',
  )
  label('best', formatScore(best))
  label('phase', flight.watching ? 'REPLAY' : demo ? 'DEMO' : 'MISSION  /  01')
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
  const perf = measure && (next === 'paused' || next === 'result') ? meter.report() : null
  const all = perf?.all
  element('metrics').hidden = !all || all.count < 20
  if (all && all.count >= 20) {
    const describe = (sample: typeof all) => sample.fps + ' FPS · P95 ' + sample.p95Ms + ' ms'
    const lines = ['全段 · ' + describe(all)]
    if (perf?.pressure && perf.pressure.count >= 20) lines.push('压力段 · ' + describe(perf.pressure))
    lines.push(
      '超过 33.3 ms 的帧 ' +
        all.slowFrames +
        (vfx.enabled ? ' · ' + ['低', '中', '高'][vfx.quality.tier] + '档' : ''),
    )
    element('metrics').style.whiteSpace = 'pre-line'
    label('metrics', lines.join('\n'))
  }
  label(
    'stats',
    result
      ? '得分  ' +
          formatScore(result.score) +
          '\n拆核 ' +
          result.coresBroken +
          '   清弹 ' +
          result.cancels +
          '   碎晶 ' +
          result.shards
      : '得分  ' +
          formatScore(s.score) +
          '\n' +
          (flight.watching || (flight.sim.init.levelId === 'm0' && s.tick >= 35 * TICK_HZ)
            ? '剩余 ' + ((s.levelLength - s.tick) / TICK_HZ).toFixed(1) + ' 秒'
            : hint),
  )
  label(
    'continue',
    next === 'paused' ? '继续飞行' : flight.watching ? '再看一次' : demo ? '开始突袭' : '再次出击',
  )
  button('save').disabled = s.tick === 0
  label('save', measure ? '导出回放与性能' : '导出回放')
}

function launch(levelId: LevelId = defaultInit.levelId, playback?: ReturnType<typeof verifyReplay>) {
  range.clear()
  overlay.reset()
  sound.resetTiming()
  meter = new FrameMeter()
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
  if (!flight.watching && flight.sim.init.levelId === defaultInit.levelId && s.score > best) {
    best = s.score
    try {
      localStorage.setItem(scoreKey, String(best))
    } catch {
      /* session only */
    }
  }
  endAt = performance.now()
  show('result')
}
function step() {
  if (screen !== 'playing') return
  flight.step(controls.read())
  range.advance(flight.sim.snapshot, flight.events)
  overlay.advance(flight.sim.snapshot, flight.events)
  sound.beginTick(flight.events, flight.sim.snapshot.entities, vfx.quality.tier > 0 && air)
  for (const e of flight.events) {
    sound.play(
      e,
      flight.sim.snapshot.entities,
      flight.sim.snapshot.player.lockCap,
      flight.sim.snapshot.player.x,
    )
  }
  if (flight.finished) finish()
}

function frame(now: number) {
  if (screen === 'playing' || screen === 'title' || dirty) {
    if (vfx.enabled && screen === 'playing') {
      if (previousFrame) vfx.quality.sample(now - previousFrame)
      previousFrame = now
      canvas.dataset.quality = String(vfx.quality.tier)
    }
    if (measure && screen === 'playing')
      meter.record(now, flight.sim.snapshot.tick, vfx.enabled ? vfx.quality.tier : undefined)
    const alpha = screen === 'playing' ? clock.advance(now, step) : 1
    const a = screen === 'playing' ? alpha : 1
    const { snapshot, tuning } = flight.sim
    range.draw(snapshot, tuning, a, layered, screen === 'title' ? showcase(now / 48) : null)
    if (screen !== 'title') {
      const tail =
        screen === 'result' && vfx.enabled ? Math.max(0, Math.floor(((now - endAt) * TICK_HZ) / 1000)) : 0
      overlay.draw(snapshot, tuning, a, debug, layered, tail)
      updateHud()
    }
    element('fps').hidden = !debug || screen !== 'playing'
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
  if (screen === 'playing') show('paused')
}
function error(message: string) {
  label('error', message)
  element('error').hidden = false
}
function playData(data: unknown, startSeconds = 0) {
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
          playback: flight.watching,
          depth: layered,
          vfx: vfx.bare ? 'off' : vfx.enabled ? 'v3' : 'legacy',
          guide: vfx.enabled && vfx.guide,
          audio: sound.status,
          soundVersion: soundV2 ? 2 : 1,
          airEnabled: soundV2 && air,
          viewport: [innerWidth, innerHeight],
          dpr: devicePixelRatio,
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
  sound.unlock()
})
on('demo', () => {
  launch('stub-gunship-01')
  sound.unlock()
})
on('pause', pause)
on('continue', () => {
  if (screen === 'paused') show('playing')
  else if (lastReplay) playData(lastReplay, replayStart)
  else launch()
  sound.unlock()
})
on('home', () => {
  launch()
  show('title')
})
on('depth', () => {
  layered = !layered
  changeDepth()
})
on('save', download)
on('listen', () => setSound(true))
on('sound', () => setSound(!sound.enabled))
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
window.addEventListener('blur', pause)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
// ResizeObserver runs after layout. Redraw even while paused when the canvas backing store resets.
new ResizeObserver(() => {
  dirty = true
}).observe(canvas)
window.addEventListener('resize', () => {
  dirty = true
})
window.addEventListener('keydown', (e) => {
  if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (screen === 'paused') {
      sound.unlock()
      show('playing')
    } else pause()
  } else if (e.code === 'KeyR') {
    launch()
    sound.unlock()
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
if (params.get('level') === 'stub-gunship-01') launch('stub-gunship-01')
const sample = params.get('replay')
if (sample && /^[a-z0-9_-]+$/i.test(sample)) {
  fetch('./replays/' + sample + '.json')
    .then((response) => response.json())
    .then(async (data) => {
      // On a cold visit the tiny replay can beat the GLB. Give the model a bounded
      // head start without blocking manual launch or replacing a hull mid-flight.
      await Promise.race([range.ready, new Promise((resolve) => setTimeout(resolve, 1500))])
      if (screen === 'title') playData(data, Number(params.get('at')))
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
        range.clear()
        overlay.reset()
        sound.resetTiming()
        show(flight.finished ? 'result' : 'paused')
      },
    },
  })
}
requestAnimationFrame(frame)
