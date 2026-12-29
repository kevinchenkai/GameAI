import { version as h5Version } from '../package.json'
import { previewSettings } from './engine/vfx'
import './style.css'
import './ui/flight.css'
import { button, element, label } from './ui/dom'
import { formatScore, showPanel } from './ui/panel'
import { flagshipPrompt } from './ui/flagship'
import { DesktopFeedback } from './ui/desktop'
import { bindShowcase } from './ui/showcase'
import { languageButton, replacePageUrl, switchLanguage, t, teachingPrompt, translatePage, type CopyKey } from './ui/i18n'
import { TICK_HZ, type LevelId, type Replay, type SimInit } from './contract'
import { isStage, UPGRADES } from './sim'
import { prepareCues } from './audio/prepare'
import { Effects } from './audio/effects'
import { BattleMusic } from './audio/music'
import { StepClock } from './engine/clock'
import { FrameMeter, IdleBaseline } from './engine/frames'
import { Flight, verifyReplay } from './engine/session'
import { Controls } from './input/controls'
import { fieldOf, observeLayout } from './render/bleed'
import { campaign } from './render/campaign'
import { bestFor, bindStages, nextMission, type Mission } from './ui/stages'
import { missingLock } from './h1/feedback'
import { LaunchTrace, TrialFrames } from './h1/trials'
import { createOverlay } from './render/overlay'

const build = new URL(import.meta.url).pathname.split('/').pop()!
label('version', 'v' + h5Version)
translatePage()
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
const soundV3 = soundV2 && params.get('audio') !== '2'
const prepared = soundV2 ? prepareCues(soundV3) : undefined
const sound = new Effects(updateSound, vfx.enabled, soundV2, prepared)
const music = new BattleMusic()
const touch =
  matchMedia('(pointer: coarse)').matches ||
  (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches)
const desktop = new DesktopFeedback()
const deck = element('desktop-controls')
const hint = () => t(touch ? 'hintTouch' : 'hintDesktop')
const progress = document.querySelector('progress')!
const requested = params.get('level')
showcase.reset(isStage(requested) ? requested : undefined)
const longLevel = requested === 'm1' ? 'm1' : 'm1b'
const defaultInit: SimInit = {
  seed: 1,
  levelId: isStage(requested) || requested === 'gunship-01' || requested === 'm0' ? requested : longLevel,
}
document.body.dataset.sector = defaultInit.levelId
let returnMission: Mission | 'm1' = isStage(requested) ? requested : longLevel
const scoreKey = () => 'sf2.best.' + defaultInit.levelId
const weapon = (rank: number) => t(`weapon.${rank}` as CopyKey)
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
let best = bestFor(defaultInit.levelId)
try {
  sound.enabled = localStorage.getItem('sf2.audio') !== 'off'
  music.enabled = localStorage.getItem('sf2.music') !== 'off'
} catch {
  /* Storage is optional. */
}

if (params.has('music')) music.enabled = params.get('music') !== '0'
let tipTimer = 0
function savingData() {
  return !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
}
music.select(defaultInit.levelId)
let musicWait: number | undefined
function requestMusic() {
  window.clearTimeout(musicWait)
  musicWait = undefined
  if (sound.enabled && (screen !== 'title' || !savingData())) music.prefetch()
}
function queueHangarMusic() {
  window.clearTimeout(musicWait)
  musicWait = undefined
  if (!sound.enabled || !music.enabled || savingData()) return
  // Wait for the transfer only, not shader compilation or in-flight adoption.
  // Switching missions or launching invalidates both the deadline and the callback.
  const timer = window.setTimeout(requestMusic, 8000)
  musicWait = timer
  void range.playerDownload.then(() => {
    if (musicWait === timer) requestMusic()
  })
}
function updateGallery() {
  const id = defaultInit.levelId
  const unavailable = isStage(id) && canvas.dataset[id] !== 'ready'
  button('next').hidden = button('previous').hidden = unavailable
  if (unavailable) showcase.reset(id)
}
const range = (() => {
  try {
    const scenes = campaign(canvas, vfx, () => {
      dirty = true
      if (screen === 'title') updateGallery()
    })
    scenes.select(defaultInit.levelId)
    return scenes
  } catch (reason) {
    element('intro').textContent = t('noWebgl')
    element('tools').hidden = true
    throw reason
  }
})()
const overlay = createOverlay(element('marks') as HTMLCanvasElement, undefined, vfx)
const picker = bindStages(selectMission)
let startup: LaunchTrace | undefined
let trialFrames: TrialFrames | undefined
let activeSince = 0
let launchMs = 0
let viaNext = false
let displayedMusic = music.status
function updateSound() {
  if (!sound.activeContext) music.stop()
  else if (screen === 'playing') music.warm(sound.activeContext)
  const status = sound.status
  button('music').setAttribute('aria-pressed', String(music.enabled))
  button('music').title = t(`music.${music.trackId}`)
  displayedMusic = music.status
  button('music').dataset.status = displayedMusic
  button('music').setAttribute('aria-label', t(music.status === 'unavailable' ? 'musicRetry' : 'music'))
  const needsTap = status === 'pending' && screen !== 'title'
  button('sound').setAttribute('aria-pressed', String(sound.enabled))
  button('sound').dataset.status = status
  element('listen').hidden =
    screen !== 'title' && screen !== 'paused' && !needsTap && status !== 'unavailable'
  label('listen', t(status === 'unavailable' ? 'soundRetry' : needsTap ? 'soundTap' : 'soundTest'))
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
    requestMusic()
    soundTip(t(sound.status === 'unavailable' ? 'soundFailed' : 'soundTesting'))
  } else {
    sound.mute()
    soundTip(t('soundOff'))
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
    const stage = isStage(level) ? (level === 'ice' ? '02  /  ' : '03  /  ') + t(`stage.${level}`) : flagship
      ? level === 'm1b' && core
        ? t('flagshipCore', core.hp, core.lockHp!)
        : t('flagshipHull', Math.ceil((100 * flagship.hp) / flagship.hpMax))
      : '0' + (sector + 1) + '  /  ' + t(`sector.${sector + 1}` as CopyKey)
    label('level', flight.watching ? t('replayLevel', stage) : stage)
    label('power', weapon(rank))
    label('rank', 'Lv.' + rank)
    element('weapon').toggleAttribute('data-upgraded', upgraded)
  }
  let prompt = t(p.lockTotal ? (touch ? 'liftFire' : 'releaseFire') : 'sweep')
  if (screen === 'result') prompt = t('flightOver')
  else if (flight.watching) prompt = t('watching')
  else if (isStage(level)) {
    if (missingLock(s, flight.sim.tuning)) prompt = t('iceFourth')
    else if (!p.lockTotal) prompt = t(`goal.${level}`)
  }
  else if (level === 'stub-gunship-01') prompt = t('demoPrompt')
  else if (overlay.teaching && (touch || p.lockTotal)) prompt = t('locksHold')
  else if (level === 'm0' && seconds >= 35) prompt = t(touch ? 'timeLeft' : 'autoThenSpace')
  else if (s.prompt) prompt = teachingPrompt(s.prompt, touch) ?? prompt
  else if (seconds >= 20 && seconds < 25 && (level === 'm0' || rank)) prompt = t('hollow')
  else if (rank && !p.lockTotal && seconds >= 4) {
    const next = UPGRADES[rank - 1]
    const kills = p.defeated ?? 0
    if (seconds >= 157 && seconds < 160) prompt = t('flagshipNear')
    else if (next && kills >= next.kills)
      prompt = t('upgradeReady', weapon(next.level), Math.ceil(next.earliest - seconds))
    else if (next)
      prompt = t('upgradeKills', kills, next.kills, Math.ceil(next.guaranteed - seconds))
    else prompt = t('wingsOut')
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
    prompt = t('upgraded', rank, weapon(rank))
  if (!flight.watching && level === 'm1b' && screen === 'playing') {
    if (overlay.danger) prompt = t('danger')
    else if (core) prompt = flagshipPrompt(s, core, touch, flight.sim.tuning) || prompt
    else if (overlay.clearNow) prompt = t(touch ? 'breakTouch' : 'breakKey')
    else if (vfx.guide && overlay.hintBox?.gain) {
      prompt =
        p.lockTotal === 1 && s.entities.some((e) => e.kind === 'turret' && e.locks)
          ? t('turretCombo')
          : t('holdCombo', p.lockCap - p.lockTotal)
    } else if (seconds >= 157 && seconds < 159 && !p.lockTotal) prompt = t('coreParts')
  }
  label('prompt', prompt)
  label('time', ((s.levelLength - s.tick) / TICK_HZ).toFixed(1) + 's')
}

function show(next: typeof screen, newRecord = false) {
  if (next === 'playing') {
    trialFrames?.resume()
    activeSince = performance.now()
  }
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
  element('tools').hidden = button('lang').hidden = next !== 'title'
  button('pause').disabled = next !== 'playing'
  element('error').hidden = true
  const demo = flight.sim.init.levelId === 'stub-gunship-01'
  deck.hidden = !!range.stage || touch || flight.watching || demo || next === 'result'
  if (next === 'title') {
    trialFrames = startup = undefined
    label('target-state', t('aimTip'))
    deck.dataset.state = 'idle'
    deck.removeAttribute('data-precise')
  }
  const long = isStage(defaultInit.levelId) || defaultInit.levelId === 'm1' || defaultInit.levelId === 'm1b'
  const mission = defaultInit.levelId
  const title = t(`mission.${isStage(mission) || mission === 'm1b' || mission === 'm1' || mission === 'm0' ? mission : 'drill'}`)
  label('level', flight.watching ? t('flightReplay') : demo ? t('demo') : long ? t('longSummary') : title)
  const [name, duration] = title.split(' · ')
  const route = range.stage
  const sector = route === 'ice' ? '02  /  ICEFALL' : route === 'corona' ? '03  /  CORONA' :
    long ? '01  /  ORBITAL DOCK' : '00  /  TRAINING'
  label('sector', sector)
  label('hint', route ? t(touch ? 'stageTouch' : 'stageKeys') : hint())
  document.querySelector('section')!.setAttribute('aria-label', t(route ? `battle.${route}` : 'battlefield'))
  if (next === 'title') updateGallery()
  button('depth').hidden = !!route
  label('objective', route ? t(`goal.${route}`) : long ? t('goal.m1b') : mission === 'm0' ? t('goal.m0') : '')
  const time = document.createElement('span')
  const variant = name.match(/ [AB]$/)?.[0] ?? ''
  time.textContent = variant + ' · ' + duration
  element('mission-name').replaceChildren(name.slice(0, name.length - variant.length), time)
  label('mission', t(long ? 'to60' : 'to180'))
  label('start', t(long ? 'launchStage' : 'startShort'))
  label('best', formatScore(best))
  button('again').hidden = true
  if (next === 'paused' || next === 'result') {
    showPanel(
      flight,
      next,
      newRecord,
      hint(),
      measure ? meter.report() : null,
      vfx.enabled ? vfx.quality.tier : undefined,
    )
    if (next === 'result' && canAdvance()) {
      label('continue', t('nextStage'))
      button('again').hidden = false
    }
  }
}

function launch(
  levelId: LevelId = defaultInit.levelId,
  playback?: ReturnType<typeof verifyReplay>,
  destination: 'playing' | 'title' = 'playing',
) {
  startup = !playback && isStage(levelId) ? new LaunchTrace() : undefined
  trialFrames = startup ? new TrialFrames() : undefined
  viaNext = false
  launchMs = Math.round(performance.now())
  desktop.reset()
  vfx.quality.reset()
  document.body.dataset.sector = levelId
  range.select(levelId)
  if (screen !== 'title' || range.stage) range.retryFailed()
  range.clear()
  overlay.reset(range.cues)
  sound.resetTiming()
  music.select(levelId)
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
        {
          device: touch ? 'touch' : 'desktop', ua: navigator.userAgent,
          startedAt: new Date().toISOString(), h5Version, build,
        },
      )
  show(destination)
  if (destination === 'title') queueHangarMusic()
  else requestMusic()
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
  const next = nextMission(defaultInit.levelId)
  if (next && canAdvance()) range.prepareNext(next, savingData())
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
  sound.beginTick(flight.events, flight.sim.snapshot.entities, vfx.quality.tier > 0 && air, overlay.clearNow, flight.sim.init.levelId)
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
      label('baseline', t('baselineDone', baseline.result.fps, baseline.result.p95Ms))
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
    const fromTick = flight.sim.snapshot.tick
    const launchTrace = screen === 'playing' && startup?.captures(fromTick) ? startup : undefined
    if (launchTrace && sound.status === 'ready') launchTrace.mark('audioReadyObserved')
    const stamp = trialFrames ? Math.max(now, activeSince) : now
    if (screen === 'playing') trialFrames?.add(stamp, fromTick)
    const begin = launchTrace ? performance.now() : 0
    const alpha = screen === 'playing' ? clock.advance(stamp, step) : 1
    const a = screen === 'playing' ? alpha : 1
    const { snapshot, tuning } = flight.sim
    const trace = recording && screen === 'playing' && meter.traceFrame(snapshot.tick)
    const updated = trace || launchTrace ? performance.now() : 0
    range.draw(snapshot, tuning, a, layered, screen === 'title' ? showcase(now / 48) : null)
    const drawn = trace || launchTrace ? performance.now() : 0
    if (measure && screen === 'playing') {
      if (previousTier !== vfx.quality.tier) meter.transition('quality', snapshot.tick, Number(canvas.dataset.worldDpr))
      if (previousPlayer !== range.playerAdoptedAt) meter.transition('swift', snapshot.tick)
      if (previousUnits !== range.unitsAdoptedAt) meter.transition('units', snapshot.tick)
    }
    if (screen !== 'title') {
      const resultTail =
        screen === 'result' ? Math.max(0, Math.floor(((now - endAt) * TICK_HZ) / 1000)) : undefined
      overlay.draw(snapshot, tuning, a, debug, !!range.stage || layered, resultTail, flight.sim.init.mode?.volley === 'auto')
      updateHud()
      launchTrace?.frame(fromTick, begin, updated, drawn, now, snapshot.tick)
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
  label('depth', t(layered ? 'depthOn' : 'depthOff'))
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
  const checked = verifyReplay(data, 'campaign')
  launch(checked.replay.init.levelId, checked)
  if (Number.isFinite(startSeconds) && startSeconds > 0) {
    replayStart = startSeconds
    const to = Math.min(checked.replay.ticks - 1, Math.round(startSeconds * TICK_HZ))
    if (!range.stage) range.restoreVictory(checked.replay.init.levelId, flight.seek(checked.replay, to))
    else for (let i = 0; i < to; i++) {
      flight.step(checked.inputs[i])
      range.advance(flight.sim.snapshot, flight.events)
      overlay.advance(flight.sim.snapshot, flight.events)
    }
  }
  if (checked.warnings.length) error(t('replayVersion'))
}
function download() {
  // Optional local measurements describe this playback device, never the recorded pilot.
  // Keep diagnostics outside the replay contract and never feed them back into the simulation.
  const recording = {
    ...flight.export(),
    trialFrames: trialFrames?.summary(),
    startup: startup?.summary(range.stageTimings()),
  }
  const replay = measure
    ? {
        ...recording,
        diagnostics: {
          version: 1,
          build,
          playback: flight.watching,
          viaNext,
          units: range.stage ? canvas.dataset[range.stage] : canvas.dataset.units,
          unitsAdoptedAt: range.unitsAdoptedAt,
          playerModel: range.stage ? canvas.dataset.stageModel : canvas.dataset.model,
          playerAdoptedAt: range.playerAdoptedAt,
          startup: { launchMs, ...range.playerTiming, ...music.timing },
          gunshipModel: range.stage ? undefined : canvas.dataset.gunship,
          worldDpr: Number(canvas.dataset.worldDpr),
          hudDpr: Math.min(2, devicePixelRatio),
          depth: range.stage ? true : layered,
          shadows: !range.stage && vfx.shadows,
          contextLosses,
          vfx: vfx.bare ? 'off' : vfx.enabled ? 'v3' : 'legacy',
          guide: !range.stage && vfx.enabled && vfx.guide,
          audio: sound.status,
          soundVersion: soundV3 ? 3 : soundV2 ? 2 : 1,
          music: music.enabled ? music.trackId : 'off',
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
  fieldOf(canvas),
)
function canAdvance() {
  return flight.eligibleForRecord && flight.sim.snapshot.status === 'won' &&
    flight.sim.init.levelId === defaultInit.levelId && !!nextMission(defaultInit.levelId)
}
function startMission() {
  launch()
  const trace = sound.enabled ? startup : undefined
  if (prepared?.has('launch')) trace?.mark('launchClipCached')
  trace?.mark('audioRequest')
  sound.unlock('launch', trace)
  trace?.mark('audioReturned')
  activeSince = performance.now()
}
function selectMission(id: Mission | 'm1', play = false) {
  if (id !== 'm0') returnMission = id
  defaultInit.levelId = id
  best = bestFor(id)
  const url = new URL(location.href)
  url.searchParams.set('level', id)
  for (const key of ['replay', 'sample', 'at']) url.searchParams.delete(key)
  replacePageUrl(url)
  showcase.reset(isStage(id) ? id : undefined)
  if (play) {
    startMission()
    viaNext = true
    return
  }
  launch(defaultInit.levelId, undefined, 'title')
}
on('choose', () => picker.open(defaultInit.levelId))
on('start', startMission)
on('again', startMission)
on('mission', () => selectMission(defaultInit.levelId === 'm0' ? returnMission : 'm0'))
on('demo', () => {
  launch('stub-gunship-01')
  sound.unlock('launch')
})
on('pause', pause)
on('continue', () => {
  if (screen === 'result' && canAdvance()) return selectMission(nextMission(defaultInit.levelId)!, true)
  if (screen === 'paused') show('playing')
  else if (lastReplay) playData(lastReplay, replayStart)
  else return startMission()
  sound.unlock('resume')
})
on('home', () => {
  launch(defaultInit.levelId, undefined, 'title')
})
on('lang', () => {
  switchLanguage()
  showHangar()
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
  requestMusic()
  if (music.enabled && sound.enabled && screen === 'playing' && sound.status !== 'ready') sound.unlock()
  updateSound()
  soundTip(
    !music.enabled ? t('musicOff') : !sound.enabled ? t('musicMuted') : button('music').title,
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
    if (screen !== 'title' || picker.dialog.open || selected.size > 2_000_000) throw Error()
    const data = JSON.parse(await selected.text())
    if (screen === 'title' && !picker.dialog.open) playData(data)
  } catch {
    error(t('badReplay'))
  }
}
// Three.js restores its GPU objects. Keep the clock stopped until the player resumes.
function setGraphicsLost(lost: boolean) {
  graphicsLost = lost
  if (lost) {
    if (picker.dialog.open) picker.close()
    contextLosses++
    pause()
    if (sampling) baseline?.interrupt()
  }
  for (const id of ['start', 'continue', 'demo', 'load', 'mission', 'home', 'again', 'choose']) button(id).disabled = lost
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
observeLayout(canvas, () => {
  dirty = true
})
window.addEventListener('resize', () => {
  dirty = true
})
window.addEventListener('keydown', (e) => {
  if (picker.dialog.open || graphicsLost || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (screen === 'paused') {
      sound.unlock()
      show('playing')
    } else pause()
  } else if (e.code === 'KeyR') {
    startMission()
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

// Static copy first. The labels that depend on state then replace their defaults.
function showHangar() {
  translatePage()
  languageButton(button('lang'))
  label('hint', hint())
  changeDepth()
  if (baseline?.result) label('baseline', t('baselineDone', baseline.result.fps, baseline.result.p95Ms))
  show('title')
}
showHangar()
// A URL replay may select a different track once its level is known.
if (!params.has('replay') && requested !== 'stub-gunship-01') queueHangarMusic()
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
      const start = () => {
        if (screen !== 'title' || picker.dialog.open || !new URL(location.href).searchParams.has('replay')) return
        try {
          playData(data, Number(params.get('at')))
        } catch {
          error(t('badSample'))
        }
      }
      if (sampling) startAfterSample = start
      else start()
    })
    .catch(() => {
      if (screen === 'title') error(t('noSample'))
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
        const prefix = flight.seek(lastReplay ?? flight.export(), tick, true)
        meter = new FrameMeter()
        lastReplay = undefined
        desktop.reset()
        vfx.quality.reset()
        range.clear()
        range.restoreVictory(flight.sim.init.levelId, prefix)
        overlay.reset(range.cues)
        sound.resetTiming()
        music.reset()
        show(flight.finished ? 'result' : 'paused')
      },
    },
  })
}
requestAnimationFrame(frame)
