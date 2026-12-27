import './style.css'
import '../ui/flight.css'
import { IDLE_INPUT, type Replay, type InputIntent } from '../contract'
import { StepClock } from '../engine/clock'
import { Flight } from '../engine/session'
import { previewSettings } from '../engine/vfx'
import { Controls } from '../input/controls'
import { prepareCues } from '../audio/prepare'
import { Effects } from '../audio/effects'
import { createOverlay } from '../render/overlay'
import { isH1, isStage, runReplay } from '../sim'
import { currentLang, languageButton, replacePageUrl, switchLanguage } from '../ui/i18n'
import { trials, isTrial, type TrialId, TrialFrames, LaunchTrace } from './trials'
import { sampleStage } from './stage-sample'
import { sampleH1 } from './sample'
import { signals } from './signals'
import { createWorld } from './world'

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const button = (id: string) => el<HTMLButtonElement>(id)
const root = document.querySelector('main')!
const full = root.hasAttribute('data-stages')
const params = new URLSearchParams(location.search)
const tr = (zh: string, eng: string) => (currentLang() === 'en' ? eng : zh)
const names: Record<TrialId, [string, string]> = {
  ice: ['冰彗裂谷', 'Icefall Rift'],
  corona: ['日冕回声', 'Corona Echo'],
  'h1-gates': ['两排换线', 'Split gates'],
  'h1-anchors': ['双锚取舍', 'Twin anchors'],
  'h1-score': ['双锚取舍', 'Twin anchors'],
  'h1-breaker': ['破冰犁', 'Icebreaker'],
  'h1-echo': ['录点回扫', 'Afterimage'],
  'h1-eclipse': ['冕蚀', 'Eclipse'],
  'h1-sealed': ['冕蚀', 'Eclipse'],
}
const rows: TrialId[] = full
  ? ['ice', 'corona']
  : ['h1-gates', 'h1-anchors', 'h1-breaker', 'h1-echo', 'h1-eclipse']
const pairs: Partial<Record<TrialId, TrialId>> = {
  'h1-anchors': 'h1-score',
  'h1-score': 'h1-anchors',
  'h1-eclipse': 'h1-sealed',
  'h1-sealed': 'h1-eclipse',
}
const clip = params.get('clip')
const level = params.get('level')
let chosen = isStage(level) ? level : 'ice'
let id: TrialId = full ? chosen : isH1(clip) ? clip : 'h1-gates'
let frames: TrialFrames | undefined
let launchTrace: LaunchTrace | undefined
let activeSince = 0
function chooseStage(next: typeof chosen) {
  chosen = next
  const url = new URL(location.href)
  url.searchParams.set('level', next)
  for (const key of ['at', 'sample']) url.searchParams.delete(key)
  replacePageUrl(url)
  select(next)
}
let active = false,
  dirty = true
const space = el<HTMLCanvasElement>('space')
const marks = el<HTMLCanvasElement>('marks')
const world = createWorld(space, () => {
  dirty = true
})
const cues = signals()
const overlay = createOverlay(marks, undefined, previewSettings('?guide=0&lockHints=off'), cues)
const prepared = full ? prepareCues() : undefined
const clock = new StepClock(),
  controls = new Controls(),
  sound = new Effects(undefined, true, true, prepared)
const file = el<HTMLInputElement>('file'),
  seek = el<HTMLInputElement>('seek')
const lobby = el('lobby'),
  hud = el('hud'),
  panel = el('panel')
let flight = new Flight({ seed: 1, levelId: id })
let playback: InputIntent[] | undefined
let source: Replay
const time = (tick: number) =>
  Math.floor(tick / 3600) + ':' + String(Math.floor(tick / 60) % 60).padStart(2, '0')
const code = () => (rows.includes(id) ? 'A' : 'B')
const name = () => tr(...names[id]) + (pairs[id] ? ' · ' + code() : '')
function select(next: TrialId) {
  id = next
  const c = trials[id],
    other = pairs[id]
  root.dataset.scene = c.scene
  const stage = isStage(next) ? next : undefined
  world.select(params.get('units') === 'legacy' ? undefined : stage,
    params.get('scenery') === 'legacy' ? undefined : stage)
  const nodes = rows.map((key, i) => {
    const item = document.createElement('button')
    const { offset, end, scene } = trials[key]
    const start = Math.ceil(offset / 60) * 60
    const label = scene === 'ice' ? tr('冰域', 'Ice') : tr('日冕', 'Corona')
    item.innerHTML =
      '<span class="num">0' +
      (i + (full ? 2 : 1)) +
      '</span><span><b>' +
      tr(...names[key]) +
      '</b><em>' +
      label +
      ' &nbsp; / &nbsp; ' +
      time(start) +
      ' – ' +
      time(end) +
      '</em></span><span class="duration">' +
      (end - start) / 60 +
      ' s</span>'
    item.dataset.clip = key
    item.setAttribute('aria-pressed', String(key === id || key === other))
    if (isStage(key)) {
      item.querySelector('em')!.textContent =
        key === 'ice'
          ? tr('穿过缺口 · 拆锚开路', 'Switch lanes · Break anchors')
          : tr('引开录点弹 · 分侧拆核', 'Lure shots · Break both cores')
    }
    item.onclick = () => (isStage(key) ? chooseStage(key) : select(key))
    return item
  })
  document.querySelector('nav')!.replaceChildren(...nodes)
  const ice = c.scene === 'ice'
  button('a').textContent = 'A · ' + (ice ? tr('联动锚', 'Linked') : tr('连续拆核', 'Free sweep'))
  button('b').textContent = 'B · ' + (ice ? tr('得分锚', 'Score only') : tr('短暂闭甲', 'Armor lock'))
  for (const k of ['a', 'b']) {
    button(k).hidden = !other
    button(k).setAttribute('aria-pressed', String(k.toUpperCase() === code()))
    button(k).onclick = () => {
      if (other && k.toUpperCase() !== code()) select(other)
    }
  }
  el('solo').hidden = !!other
  el('solo').textContent =
    tr('机体全满 · 武器等级 ', 'Full hull · Weapon ') + ['', 'I', 'II', 'III', 'IV'][c.rank]
  el('clip').textContent = name()
}
function translate() {
  languageButton(button('lang'))
  const touch = matchMedia('(pointer: coarse)').matches
  const labels = {
    title: full ? tr('整关试飞', 'Stage trials') : tr('航段试飞', 'Flight trials'),
    launch: tr('开始试飞  ↗', 'Launch  ↗'),
    open: tr('载入回放', 'Load replay'),
    sound: sound.enabled ? tr('音效开', 'Sound on') : tr('静音', 'Muted'),
    guide: touch
      ? tr('拖动移动 · 抬指齐射', 'Drag to fly · Lift to fire')
      : tr('方向键移动 · 空格齐射', 'Arrows to fly · Space to fire'),
    retry: tr('重新试飞', 'Retry'),
    back: full ? tr('选择关卡', 'Stages') : tr('选择航段', 'Flight trials'),
    watch: tr('回看', 'Replay'),
    save: tr('导出回放', 'Save replay'),
  }
  for (const [key, value] of Object.entries(labels)) el(key).textContent = value
  seek.setAttribute('aria-label', tr('回放位置', 'Replay position'))
  button('pause').setAttribute('aria-label', tr('暂停', 'Pause'))
  select(id)
}
function showLobby() {
  if (full) id = chosen
  active = false
  controls.reset()
  sound.stop()
  playback = undefined
  root.dataset.screen = 'title'
  button('pause').disabled = button('home').disabled = true
  lobby.hidden = false
  hud.hidden = panel.hidden = true
  marks.style.visibility = 'hidden'
  document.querySelector('output')!.textContent = ''
  translate()
}
function reset() {
  controls.reset()
  clock.reset()
  sound.stop()
  sound.resetTiming()
  overlay.reset()
  cues.clear()
  lobby.hidden = true
  hud.hidden = false
  marks.style.visibility = 'visible'
  dirty = true
}
function fly(launch = false) {
  if (flight.finished) return
  ;(document.activeElement as HTMLElement)?.blur()
  frames?.resume()
  active = true
  root.dataset.screen = 'playing'
  button('pause').disabled = false
  button('home').disabled = true
  panel.hidden = true
  button('pause').hidden = false
  controls.reset()
  clock.reset()
  if (launch && sound.enabled) {
    if (prepared?.has('launch')) launchTrace?.mark('launchClipCached')
    launchTrace?.mark('audioRequest')
  }
  sound.unlock(launch ? 'launch' : 'resume', launch ? launchTrace : undefined)
  if (launch && sound.enabled) launchTrace?.mark('audioReturned')
  // A queued RAF timestamp can predate a blocking AudioContext constructor.
  // Boot latency is measured separately. It must not advance the new run.
  activeSince = full ? performance.now() : 0
}
function start() {
  launchTrace = full ? new LaunchTrace() : undefined
  if (isStage(id)) chooseStage(id)
  frames = full ? new TrialFrames() : undefined
  reset()
  playback = undefined
  flight = new Flight(
    { seed: 1, levelId: id },
    { ua: navigator.userAgent, startedAt: new Date().toISOString() },
  )
  fly(true)
}
function step(input: InputIntent, muted = false) {
  if (flight.finished) return
  flight.step(input)
  const { events, sim } = flight,
    s = sim.snapshot
  cues.advance(events)
  overlay.advance(s, events)
  if (muted) return
  if (events.some((e) => e.t === 'volley' && e.cause === 'key')) controls.confirmKeyVolley()
  sound.beginTick(events, s.entities, false, false, s.levelId)
  let cannon = false
  for (const e of events) {
    if (e.t === 'spawn' && e.kind === 'shot') {
      if (cannon) continue
      cannon = true
    }
    sound.play(e, s.entities, s.player.lockCap, s.player.x, false)
  }
}
function fold(value: boolean) {
  panel.classList.toggle('folded', value)
  button('fold').textContent = value ? tr('展开', 'Expand') : tr('收起', 'Hide')
}
function describe() {
  root.dataset.screen = flight.finished ? 'result' : 'paused'
  button('pause').disabled = true
  button('home').disabled = false
  const s = flight.sim.snapshot
  const label =
    s.status === 'lost'
      ? tr('机体损毁', 'Hull lost')
      : s.status === 'won'
        ? tr('试飞完成', 'Flight complete')
        : flight.finished
          ? tr('回放结束', 'Replay ended')
          : tr('暂停', 'Paused')
  el('result').textContent = label + ' · t' + (s.tick + trials[id].offset)
  el('summary').textContent =
    tr('拆核 ', 'Cores ') +
    s.coresBroken +
    tr('　清弹 ', '   Cleared ') +
    s.cancels +
    tr('　得分 ', '   Score ') +
    s.score
  button('resume').textContent =
    s.status !== 'playing'
      ? tr('再次试飞', 'Fly again')
      : s.tick < source.ticks || flight.watching
        ? tr('从此接管', 'Take over')
        : tr('继续', 'Resume')
  const advance = id === 'ice' && s.status === 'won' && !!frames && flight.eligibleForRecord
  if (advance) button('resume').textContent = tr('下一关', 'Next stage')
  button('retry').hidden = !advance && s.status !== 'playing'
  button('compare').hidden = !pairs[id]
  button('compare').textContent = tr('同输入对照 ', 'Compare ') + (code() === 'A' ? 'B' : 'A')
  for (const key of ['save', 'watch', 'compare']) button(key).disabled = !s.tick
}
function pause() {
  active = false
  sound.stop()
  controls.reset()
  // Playback owns the whole input tape. Only a live flight (or a takeover)
  // should replace that tape with the prefix recorded so far.
  if (!flight.watching || !full) source = flight.export()
  seek.max = String(source.ticks)
  seek.value = String(flight.sim.snapshot.tick)
  panel.hidden = false
  button('pause').hidden = true
  dirty = true
  fold(false)
  describe()
}
// Rebuild the render history as well as the simulation, including split-gun feedback.
function scrub() {
  frames = undefined
  const tick = Number(seek.value)
  const { inputs, sim } = runReplay(source)
  playback = inputs
  reset()
  flight = new Flight(sim.init, source.meta, playback)
  for (let i = 0; i < tick; i++) step(inputs[i], true)
  describe()
}
function watch(replay: Replay, paired = false) {
  const key = replay?.init?.levelId
  if (!isTrial(key) || full !== isStage(key)) throw Error('Trial')
  const check = runReplay(replay)
  if (!check.ok || !check.inputs.length) throw Error('Invalid replay')
  frames = undefined
  select(paired ? pairs[key]! : key)
  reset()
  source = replay
  playback = check.inputs
  flight = new Flight(
    { ...check.sim.init, levelId: id },
    { pilot: replay.meta?.pilot, note: paired ? 'H1 paired inputs' : full ? 'H2 playback' : 'H1 playback' },
    playback,
  )
  fly()
}
function save() {
  const replay = {
    ...flight.export(),
    trialFrames: frames?.summary(),
    startup: frames && launchTrace?.summary(world.timings()),
  }
  if (full && flight.watching && !replay.meta.note) replay.meta.note = 'H2 playback'
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(replay)], { type: 'application/json' }))
  link.download = 'sf2-' + id + '-' + replay.ticks + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
function draw(a: number, trace?: LaunchTrace) {
  const s = flight.sim.snapshot,
    c = trials[id],
    tick = c.offset + s.tick
  world(s, tick, c.scene === 'ice', a, false, cues.defeated)
  const submitted = trace ? performance.now() : 0
  el('clip').textContent = name() + (flight.watching ? tr(' · 回放', ' · Replay') : '')
  overlay.draw(s, flight.sim.tuning, a, false, true)
  el('tick').textContent = (flight.watching ? tr('回放 · ', 'REPLAY · ') : '') + 't' + tick
  el('weapon').textContent = tr('武器 ', 'LV ') + s.player.weaponLevel + tr('  /  锁定 ', '  /  LOCKS ') +
    s.player.lockTotal + '/' + s.player.lockCap
  el('hull').textContent = '▰'.repeat(s.player.hull) + '▱'.repeat(s.player.hullMax - s.player.hull)
  el('time').textContent = active ? time(Math.max(c.offset + 1, tick)) + ' / ' + time(c.end) : 't' + tick
  el('score').textContent = String(s.score).padStart(6, '0')
  el('progress').style.transform = 'scaleX(' + s.tick / s.levelLength + ')'
  return submitted
}
function frame(now: number) {
  if (!lobby.hidden) world(flight.sim.snapshot, now * 0.06, trials[id].scene === 'ice', 1, true)
  else if (active) {
    const tick = flight.sim.snapshot.tick
    const trace = frames && launchTrace?.captures(tick) ? launchTrace : undefined
    const begin = trace ? performance.now() : 0
    if (trace && sound.status === 'ready') trace.mark('audioReadyObserved')
    const stamp = Math.max(activeSince, now)
    frames?.add(stamp, tick)
    const a = clock.advance(stamp, () => step(controls.read(flight.sim.tuning)))
    if (flight.finished) pause()
    const stepped = trace ? performance.now() : 0
    const submitted = draw(active ? a : 1, trace)
    trace?.frame(tick, begin, stepped, submitted, now, flight.sim.snapshot.tick)
  } else if (dirty) {
    draw(1)
    dirty = false
  }
  requestAnimationFrame(frame)
}
controls.bind(space, () => active && !flight.watching, document.querySelector('section')!)
button('lang').onclick = () => {
  if (lobby.hidden) return
  switchLanguage()
  translate()
  if (document.querySelector('output')!.textContent) showFileError()
}
button('sound').onclick = () => {
  if (sound.enabled) sound.mute()
  else {
    sound.enabled = true
    sound.unlock('preview')
  }
  translate()
}
button('launch').onclick = button('retry').onclick = start
button('pause').onclick = pause
button('resume').onclick = () => {
  if (flight.sim.snapshot.status !== 'playing') {
    if (id === 'ice' && frames && flight.eligibleForRecord && flight.sim.snapshot.status === 'won')
      chooseStage('corona')
    return start()
  }
  if (flight.watching) {
    const prefix = flight.export()
    flight.seek(
      { ...prefix, meta: { note: (full ? 'H2 takeover at ' : 'H1 takeover at ') + prefix.ticks } },
      prefix.ticks,
      true,
    )
    playback = undefined
  }
  fly()
}
button('fold').onclick = () => fold(!panel.classList.contains('folded'))
button('save').onclick = save
button('home').onclick = showLobby
button('watch').onclick = () => watch(flight.export())
button('compare').onclick = () => watch(flight.export(), true)
button('open').onclick = () => file.click()
file.onchange = async () => {
  const chosen = file.files?.[0]
  file.value = ''
  if (!chosen) return
  try {
    if (chosen.size > 2_000_000) throw Error('size')
    const data = JSON.parse(await chosen.text())
    if (!lobby.hidden) watch(data)
  } catch {
    showFileError()
  }
}
function showFileError() {
  document.querySelector('output')!.textContent = full
    ? tr('请载入 H2 整关回放。', 'Choose an H2 stage replay.')
    : tr('请载入校验通过的 H1 回放。', 'Choose a valid H1 replay.')
}
seek.onchange = scrub
window.addEventListener('keydown', (e) => {
  if (e.repeat || !lobby.hidden) return
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (active) pause()
    else if (flight.sim.snapshot.status === 'playing') button('resume').click()
  }
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && active) pause()
})
window.addEventListener('blur', () => {
  if (active) pause()
})
new ResizeObserver(() => {
  dirty = true
}).observe(space)
showLobby()
document.documentElement.dataset.ready = ''
const at = Number(params.get('at'))
const inRange =
  params.has('at') && Number.isSafeInteger(at) && at >= trials[id].offset && at <= trials[id].end
if (params.get('sample') === '1') {
  const sample = isStage(id) ? sampleStage(id, params.get('cannon') === '1').replay : sampleH1(id).replay
  playback = runReplay(sample).inputs
  source = sample
  seek.max = String(sample.ticks)
  seek.value = inRange ? String(at - trials[id].offset) : seek.max
  panel.hidden = false
  button('pause').hidden = true
  scrub()
  fold(inRange)
} else if (inRange) {
  reset()
  for (let i = trials[id].offset; i < at && !flight.finished; i++) step(IDLE_INPUT, true)
  pause()
  fold(true)
}
requestAnimationFrame(frame)
