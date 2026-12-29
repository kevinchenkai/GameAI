// All player-facing copy. Simulation, replay data and developer errors stay language-free.
// {0} inserts a value. {0s} adds an English plural "s" unless that value is 1.
export type Lang = 'zh' | 'en'

const copy = {
  // Hangar
  title: ['Star Fighter 2 · 断环突袭', 'Star Fighter 2 · Ring Assault'],
  stages: ['选择关卡', 'Stages'],
  stageTouch: ['拖动战机 · 抬指齐射', 'Drag to fly · Lift to fire'],
  stageKeys: ['方向键移动 · 空格齐射', 'Arrows to fly · Space to fire'],
  closeStages: ['关闭选关', 'Close stages'],
  nextStage: ['下一关', 'Next stage'],
  retryStage: ['重试', 'Retry'],
  'stage.m1b': ['断环突围', 'Ring Breakout'],
  'stage.ice': ['冰彗裂谷', 'Icefall Rift'],
  'stage.corona': ['日冕回声', 'Corona Echo'],
  'stage.m0': ['练习', 'Practice'],
  'goal.m1b': ['锁定舰腹 · 拆核清弹', 'Break cores to clear shots'],
  'goal.ice': ['穿过缺口 · 拆锚开路', 'Switch lanes · Break anchors'],
  'goal.corona': ['引开录点弹 · 分侧拆核', 'Lure shots · Break both cores'],
  'goal.m0': ['拖动瞄准 · 练习齐射', 'Aim and fire a salvo'],
  'mission.ice': ['冰彗裂谷 · 180 s', 'Icefall Rift · 180 s'],
  'mission.corona': ['日冕回声 · 180 s', 'Corona Echo · 180 s'],
  'battle.ice': ['冰彗裂谷战场', 'Icefall Rift battlefield'],
  'battle.corona': ['日冕回声战场', 'Corona Echo battlefield'],
  'mission.m1b': ['断环突围 · 180 s', 'Ring Breakout · 180 s'],
  'mission.m1': ['断环突围 A · 180 s', 'Ring Breakout A · 180 s'],
  'mission.m0': ['断环突袭 · 60 s', 'Ring Assault · 60 s'],
  'mission.drill': ['首舰演练 · 24.5 s', 'Gunship Drill · 24.5 s'],
  longSummary: ['三阶段  /  四级火力', '3 stages  /  4 guns'],
  hintTouch: ['拖动准星锁住舰腹，抬指齐射', 'Drag to lock on, lift to fire a salvo'],
  hintDesktop: [
    'WASD / 方向键移动 · 主炮自动开火 · 空格齐射',
    'WASD / arrows to move · Auto-fire · Space for salvo',
  ],
  launchStage: ['开始任务', 'Launch'],
  startShort: ['开始突袭', 'Launch'],
  best: ['最高分', 'Best'],
  to60: ['练习 60s', 'Drill 60s'],
  to180: ['切换 180s', 'Play 180s'],
  demo: ['齐射演示', 'Salvo demo'],
  load: ['载入回放', 'Load replay'],
  depthOn: ['纵深开', 'Depth on'],
  depthOff: ['纵深关', 'Depth off'],
  viewer: ['战机模型，拖动旋转查看', 'Ship model, drag to rotate'],
  previous: ['上一个模型', 'Previous model'],
  next: ['下一个模型', 'Next model'],
  'craft.swift': ['我方 · 雨燕', 'Your ship · Swift'],
  'craft.skim': ['敌方 · 雪燕', 'Enemy · Skim'],
  'craft.shutter': ['敌方 · 闸翼', 'Enemy · Shutter'],
  'craft.crook': ['敌方 · 折刃', 'Enemy · Crook'],
  'craft.mooring': ['敌方 · 冰锚', 'Enemy · Mooring'],
  'craft.breaker': ['敌方 · 破冰犁', 'Enemy · Icebreaker'],
  'craft.glider': ['敌方 · 镜鳐', 'Enemy · Glider'],
  'craft.scribe': ['敌方 · 录针', 'Enemy · Scribe'],
  'craft.chord': ['敌方 · 合弦', 'Enemy · Chord'],
  'craft.relay': ['敌方 · 回声桩', 'Enemy · Relay'],
  'craft.eclipse': ['敌方 · 冕蚀', 'Enemy · Eclipse'],
  'craft.drone': ['敌方 · 无人机', 'Enemy · Drone'],
  'craft.dart': ['敌方 · 快机', 'Enemy · Dart'],
  'craft.manta': ['蝠翼 · 三向散射', 'Manta · 3-way spread'],
  'craft.pike': ['枪骑 · 定向突进', 'Pike · Straight charge'],
  'craft.bastion': ['双砧 · 向外侧绕开', 'Bastion · Go around it'],
  'craft.turret': ['敌方 · 浮升炮台', 'Enemy · Turret'],
  'craft.mine': ['敌方 · 浮雷', 'Enemy · Mine'],
  'craft.core': ['敌方 · 供能器', 'Enemy · Core'],
  'craft.gunship': ['敌方 · 炮舰 A', 'Enemy · Gunship A'],
  'craft.gunshipB': ['敌方 · 炮舰 B', 'Enemy · Gunship B'],

  // Sound
  music: ['背景音乐', 'Music'],
  musicRetry: ['重试背景音乐', 'Retry music'],
  'music.bwv847': ['战斗音乐 · 巴赫 BWV 847', 'Battle music · Bach BWV 847'],
  'music.sf2-ring': ['战斗音乐 · 破环升空', 'Battle music · Ringbreak Ascent'],
  'music.sf2-rift': ['战斗音乐 · 冰脉穿行', 'Battle music · Through the Ice Veins'],
  'music.sf2-corona': ['战斗音乐 · 双日回声', 'Battle music · Echoes of Twin Suns'],
  musicOff: ['背景音乐已关闭', 'Music off'],
  musicMuted: ['音乐已开启，当前为总静音', 'Music on, but all sound is muted'],
  sound: ['总声音', 'All sound'],
  soundRetry: ['重试音效', 'Retry sound'],
  soundTap: ['点按启声', 'Tap for sound'],
  soundTest: ['试听音效', 'Test sound'],
  soundTesting: ['正在试听齐射音效', 'Playing salvo sound'],
  soundFailed: ['声音启动失败，点按重试', 'Sound failed. Tap to retry'],
  soundOff: ['全部声音已关闭', 'All sound off'],

  // HUD
  battlefield: ['断环船坞战场', 'Broken Ring battlefield'],
  drag: ['拖动移动战机', 'Drag to move the ship'],
  hull: ['机体', 'Hull'],
  locks: ['锁定', 'Locks'],
  shards: ['碎晶', 'Shards'],
  score: ['得分', 'Score'],
  'weapon.1': ['交替', 'Cannon'],
  'weapon.2': ['速射', 'Rapid'],
  'weapon.3': ['双发', 'Twin'],
  'weapon.4': ['翼炮', 'Wing'],
  'sector.1': ['断环入口', 'Ring Gate'],
  'sector.2': ['交叉火网', 'Crossfire'],
  'sector.3': ['旗舰突围', 'Flagship Run'],
  replayLevel: ['回放 · {0}', 'Replay · {0}'],
  flagshipCore: ['旗舰 · 核心 {0}/{1}', 'Flagship · Core {0}/{1}'],
  flagshipHull: ['旗舰 {0}%', 'Flagship {0}%'],
  flightReplay: ['飞行回放', 'Flight replay'],

  // Prompts. Keep the English short enough for a 320 px phone.
  iceFourth: ['扫过标记冰锚补一锁', 'Sweep marked anchor for lock 4'],
  liftFire: ['抬指齐射', 'Lift to fire salvo'],
  releaseFire: ['松开左键或按空格齐射', 'Release or press Space to fire salvo'],
  lockBelly: ['锁住舰腹，击碎弹幕', 'Lock the core, shatter its shots'],
  sweep: ['准星扫过浮雷、炮台或供能器', 'Sweep over mines, turrets or cores'],
  flightOver: ['本次飞行结束', 'Flight over'],
  watching: ['回放中', 'Watching replay'],
  demoPrompt: ['自动演示 · 舰腹锁定', 'Auto demo · Locking the core'],
  locksHold: ['移开准星，锁定会保留', 'Aim away, your locks will hold'],
  timeLeft: ['剩余时间', 'Time left'],
  autoThenSpace: ['主炮自动开火 · 锁定后空格齐射', 'Auto-fire · Lock, then press Space'],
  hollow: ['空心弹正在上浮，变实后躲避', 'Hollow shots rise. Dodge when solid'],
  flagshipNear: ['旗舰接近 · 锁住左舷供能器', 'Flagship inbound · Lock its left core'],
  upgradeReady: ['{0}就绪 · {1} 秒后升级', '{0} ready · Upgrade in {1}s'],
  upgradeKills: ['击毁 {0}/{1} · {2} 秒内升级', 'Kills {0}/{1} · Upgrade within {2}s'],
  wingsOut: ['翼炮已展开 · 主炮自动开火', 'Wing guns out · Auto-fire'],
  upgraded: ['火力升级  /  Lv.{0} {1}', 'Weapon up  /  Lv.{0} {1}'],
  danger: ['先躲弹', 'Dodge first'],
  breakTouch: ['抬指齐射 · 拆核清弹', 'Lift to break core, clear shots'],
  breakKey: ['空格齐射 · 拆核清弹', 'Space to break core, clear shots'],
  turretCombo: ['两座炮台 · 各锁两格合击', 'Combo · 2 locks on each turret'],
  holdCombo: ['移开保锁 · 再锁 {0} 格可合击', 'Locks hold · {0} more for a combo'],
  coreParts: ['左舷核心 8 格 · 可分次击破', 'Left core 8 HP · Break it in rounds'],
  coreApproach: ['旗舰接近 · 锁定左舷核心', 'Flagship inbound · Lock its left core'],
  coreFull: ['满锁 · 本轮伤核，不清弹', 'Full · Damages core, no clear yet'],
  salvoFlying: ['齐射中', 'Salvo away'],
  coreAgain: ['命中 −{0} · 剩 {1} 血，再来一轮', 'Hit −{0} · {1} HP left, go again'],
  coreMore: ['命中 −{0} · 剩 {1} 血，继续锁定', 'Hit −{0} · {1} HP left, keep locking'],
  coreReturn: ['已保留 {0} 锁 · 回扫补 {1} 锁', '{0} lock{0s} held · Sweep back for {1}'],
  coreToBreak: ['再锁 {0} 格即可拆核', '{0} more lock{0s} to break the core'],
  coreToFull: ['再锁 {0} 格满锁', '{0} more lock{0s} to full'],
  coreFill: ['还差 {0} 锁满格 · 攻击核心', '{0} more lock{0s} · Attack the core'],
  coreStart: ['左舷核心 · 先攒满一轮', 'Left core · Build a full salvo'],

  // Keyboard and mouse deck
  controls: ['键鼠操作', 'Keyboard and mouse'],
  controlsHead: ['操作', 'CONTROLS'],
  move: ['移动', 'Move'],
  arrows: ['方向键', 'Arrows'],
  fine: ['半速微调', 'Half speed'],
  holdShift: ['按住 Shift', 'Hold Shift'],
  salvo: ['锁定齐射', 'Fire salvo'],
  space: ['空格', 'Space'],
  pause: ['暂停', 'Pause'],
  mouseTip: ['也可按住左键拖动，松开齐射', 'Or drag with the left button, release to fire'],
  gun: ['主炮', 'Main gun'],
  autoFire: ['自动开火', 'Auto-fire'],
  aimIdle: ['准星扫过目标锁定', 'Sweep over targets to lock'],
  aimTip: ['瞄准叠锁，锁数越多倍率越高', 'More locks, higher multiplier'],
  coreBroken: ['拆核成功', 'Core broken'],
  hitRemaining: ['已命中 · 还差 {0} 锁', 'Hit · {0} more lock{0s} needed'],
  salvoHit: ['齐射命中', 'Salvo hit'],
  noLock: ['尚未锁定 · 主炮自动开火', 'No lock yet · Auto-fire is on'],
  'target.core': ['供能器', 'Core'],
  'target.turret': ['炮台', 'Turret'],
  'target.mine': ['浮雷', 'Mine'],
  fullAuto: ['满锁 · 即将自动齐射', 'Full · Auto salvo incoming'],
  breakReady: ['可拆核清弹', 'Core break ready'],
  killReady: ['{0}可击毁', '{0}: kill ready'],
  killsReady: ['可击毁 {0}/{1} 个目标', 'Kill ready: {0}/{1} targets'],
  pressSpace: ['{0} · 空格齐射', '{0} · Press Space'],
  keepAiming: ['{0} · 持续瞄准', '{0} · Keep aiming'],
  toFull: ['距满锁还差 {0} 锁', '{0} more lock{0s} to full'],
  targetNeeds: ['{0}还差 {1} 锁', '{0}: {1} more lock{1s}'],
  allNeed: ['全部击毁还差 {0} 锁', 'Kill all: {0} more lock{0s}'],

  // Battlefield tags. The boxes beside the sight fit about ten monospace letters.
  cut: ['截断', 'Cut off'],
  shardGain: ['+{0} 碎晶 +{1}', '+{0} shard{0s} +{1}'],
  coreBonus: ['拆核 +{0}', 'Core +{0}'],
  fullLock: ['满锁', 'Full lock'],
  breakCore: ['拆核', 'Core break'],
  toClear: ['{0} 发待清', 'Clears {0}'],
  combo: ['合击 +{0}', 'Combo +{0}'],

  // Pause and result
  operation: ['断环突围', 'RING BREAKOUT'],
  paused: ['已暂停', 'Paused'],
  replayOver: ['回放结束', 'Replay over'],
  demoOver: ['演示完成', 'Demo complete'],
  won: ['突袭成功', 'Mission clear'],
  lost: ['机体损毁', 'Ship destroyed'],
  finalScore: ['本局得分', 'Score'],
  flawless: ['无伤通关', 'No damage'],
  record: ['个人新纪录', 'New best'],
  kills: ['击毁', 'Kills'],
  hits: ['受击', 'Hits taken'],
  cores: ['拆核', 'Cores'],
  cleared: ['清弹', 'Cleared'],
  peakLocks: ['最高锁数', 'Peak locks'],
  multi: ['多目标齐射', 'Multi-salvos'],
  pausedStats: ['得分  {0}\n{1}', 'Score  {0}\n{1}'],
  secondsLeft: ['剩余 {0} 秒', '{0}s left'],
  resume: ['继续飞行', 'Resume'],
  watchAgain: ['再看一次', 'Watch again'],
  flyAgain: ['再次出击', 'Fly again'],
  save: ['导出回放', 'Save replay'],
  savePerf: ['导出回放与性能', 'Save replay + perf'],
  home: ['主界面', 'Main menu'],
  perfAll: ['全段 {0} FPS · P95 {1} ms', 'Overall {0} FPS · P95 {1} ms'],
  perfPressure: ['压力 {0} FPS · P95 {1} ms', 'Stress {0} FPS · P95 {1} ms'],
  perfSlow: ['≥50 ms {0} 帧 · 最长 {1} ms', '≥50 ms: {0} · Longest {1} ms'],
  'tier.0': ['低档', 'Low'],
  'tier.1': ['中档', 'Medium'],
  'tier.2': ['高档', 'High'],

  // Status and errors
  baselineRun: ['空场采样中 · 开始游戏可跳过', 'Measuring idle frame rate · Launch to skip'],
  baselineDone: ['空场 {0} FPS · P95 {1} ms', 'Idle {0} FPS · P95 {1} ms'],
  restoring: [
    '正在恢复画面，若长时间未恢复请刷新页面',
    'Restoring graphics. If this takes too long, refresh the page',
  ],
  noWebgl: [
    '无法启动 3D 画面，请检查浏览器的 WebGL 2 支持。',
    'Could not start 3D graphics. Check that your browser supports WebGL 2.',
  ],
  replayVersion: ['回放版本与当前版本不同', 'This replay is from a different version'],
  badReplay: [
    '无法校验回放，请选择完整的 SF2 JSON 文件',
    'Could not verify the replay. Choose a complete SF2 JSON file',
  ],
  badSample: ['无法校验示例回放', 'Could not verify the sample replay'],
  noSample: ['未找到可用的示例回放', 'Sample replay not found'],
} satisfies Record<string, readonly [zh: string, en: string]>

// The switch always speaks the language it leads to.
export const SWITCH = {
  zh: { to: 'en', tag: 'en', text: 'EN', label: 'Switch to English' },
  en: { to: 'zh', tag: 'zh-CN', text: '中', label: '切换为中文' },
} as const

export type CopyKey = keyof typeof copy
export const COPY: Readonly<Record<CopyKey, readonly [zh: string, en: string]>> = copy

// The shared inline boot script picks the first language before anything is painted.
let lang: Lang = typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'zh'
export const currentLang = () => lang

export function t(key: CopyKey, ...values: (string | number)[]) {
  const text = COPY[key][lang === 'en' ? 1 : 0]
  if (!values.length) return text
  return text.replace(/\{(\d)(s?)\}/g, (_, i: string, plural: string) => {
    const value = values[Number(i)]
    return plural ? (value === 1 ? '' : 's') : String(value)
  })
}

export function setLang(next: Lang) {
  lang = next
}

// WebView's shell observes html[lang]. Persist only explicit hangar actions,
// never a temporary QA link or the device default.
export function languageButton(button: HTMLButtonElement) {
  const other = SWITCH[lang]
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN'
  button.textContent = other.text
  button.lang = other.tag
  button.setAttribute('aria-label', other.label)
}

export function switchLanguage() {
  setLang(SWITCH[lang].to)
  try {
    localStorage.setItem('sf2.lang', lang)
  } catch {
    // Private storage may be unavailable. This page can still switch.
  }
  const url = new URL(location.href)
  if (url.searchParams.has('lang')) {
    url.searchParams.set('lang', lang)
    replacePageUrl(url)
  }
}

export function replacePageUrl(url: URL) {
  try {
    history.replaceState(history.state, '', url)
  } catch {
    // Some embedded origins disallow URL rewrites.
  }
}

// The simulation owns timing and IDs. Only the UI chooses device-specific copy.
const teaching = new Map<string, { touch: CopyKey; desktop: CopyKey }>([
  ['lift-to-fire', { touch: 'liftFire', desktop: 'releaseFire' }],
  ['lock-core', { touch: 'lockBelly', desktop: 'lockBelly' }],
])

export function teachingPrompt(id: string, touch: boolean) {
  const keys = teaching.get(id)
  return keys && t(touch ? keys.touch : keys.desktop)
}

// Static markup names its copy with data-t, data-t-label and data-t-title.
export function translatePage() {
  const root = document.documentElement
  root.lang = lang === 'en' ? 'en' : 'zh-CN'
  document.title = t('title')
  for (const node of document.querySelectorAll<HTMLElement>('[data-t]'))
    node.textContent = t(node.dataset.t as CopyKey)
  for (const node of document.querySelectorAll<HTMLElement>('[data-t-label]'))
    node.setAttribute('aria-label', t(node.dataset.tLabel as CopyKey))
  for (const node of document.querySelectorAll<HTMLElement>('[data-t-title]'))
    node.title = t(node.dataset.tTitle as CopyKey)
  root.dataset.ready = ''
}
