import { STAGES } from './stages'
import { H1_LEVELS, type Encounter } from './h1'
import { TICK_HZ, type FighterKind } from '../../contract'

/** 秒 → tick（数据按秒书写，加载时换算一次）。 */
export const sec = (s: number) => Math.round(s * TICK_HZ)
/** 逻辑像素 / 秒 → 逻辑像素 / tick。 */
export const pps = (v: number) => v / TICK_HZ

export interface FanSpec {
  count: number
  /** 总展开角（度）。 */
  spread: number
  /** 弹速，逻辑像素 / tick。 */
  speed: number
  /** 前几轮去掉中间一发（形成通向供能器的缺口）。 */
  gapVolleys: number
  /** 从第几轮起朝向玩家（1 起算）。 */
  aimFrom: number
}

export interface GunshipSpec {
  type: 'gunship'
  name: string
  x: number
  y: number
  hp: number
  enterTicks: number
  /** 到达后下压速度，逻辑像素 / tick。 */
  advance: number
  stopY: number
  swayAmp: number
  swayPeriod: number
  /** 到达后多少 tick 首次开火。 */
  firstFire: number
  fireInterval: number
  fan: FanSpec
  /** 炮口相对舰体中心的 y 偏移。 */
  muzzleY: number
  /** 到达后多少 tick 开始撤离。 */
  retreatAfter: number
  retreatVx: number
  core: { dx: number; dy: number; hp: number }
  /** 首次可锁时显示「锁住舰腹」提示。 */
  tutorial?: boolean
}

export interface DroneSpec {
  type: 'drone'
  /** 飞行编队成员，未指定时为普通无人机。 */
  kind?: FighterKind
  hp?: number
  x: number
  y: number
  enterTicks: number
  vx: number
  vy: number
  swayAmp: number
  swayPeriod: number
  fire?: { first: number; interval: number; speed: number }
}

export interface MineSpec {
  type: 'mine'
  x: number
  y: number
}

/** 下层炮台：随下层卷动，进入战场后定时发射浮升弹。 */
export interface TurretSpec {
  type: 'turret'
  x: number
  y: number
  /** 进入战场（y ≥ fieldTop）后多少 tick 首次开火。 */
  first: number
  interval: number
  /** 浮升时间（tick），期间无害、随下层卷动。 */
  riseTicks: number
  /** 转实后的弹速，逻辑像素 / tick。 */
  speed: number
}

export type SpawnSpec = GunshipSpec | DroneSpec | MineSpec | TurretSpec

export interface SpawnRecord { tick: number; spec: SpawnSpec }

export interface LevelDef {
  h1?: Encounter
  id: string
  /** 关卡长度（tick），到时判定胜利。 */
  length: number
  spawns: SpawnRecord[]
}

export function defineLevel(id: string, lengthSec: number, records: SpawnRecord[]): LevelDef {
  // 稳定排序：同 tick 保持书写顺序。
  const spawns = records.map((r, i) => ({ r, i }))
    .sort((a, b) => a.r.tick - b.r.tick || a.i - b.i)
    .map(({ r }) => r)
  return { id, length: sec(lengthSec), spawns }
}

const at = (s: number, spec: SpawnSpec): SpawnRecord => ({ tick: sec(s), spec })

function droneColumn(start: number, x: number, count: number): SpawnRecord[] {
  return Array.from({ length: count }, (_, i) => at(start + i * 0.35, {
    type: 'drone', x, y: 70, enterTicks: 40, vx: 0, vy: pps(96), swayAmp: 18, swayPeriod: 120,
  }))
}

function sideDrone(s: number, fromLeft: boolean, y: number): SpawnRecord {
  return at(s, {
    type: 'drone', x: fromLeft ? -20 : 500, y, enterTicks: 0,
    vx: (fromLeft ? 1 : -1) * pps(84), vy: pps(30), swayAmp: 0, swayPeriod: 1,
    fire: { first: 40, interval: sec(1.6), speed: pps(150) },
  })
}

/** 第一艘炮舰（教学）：供能器在舰体中轴上。参数见 docs/design/gunship-01.md。 */
export const GUNSHIP_01: GunshipSpec = {
  type: 'gunship', name: 'gunship-01', x: 336, y: 120, hp: 96,
  enterTicks: sec(1), advance: pps(20), stopY: 360, swayAmp: 24, swayPeriod: sec(6),
  firstFire: sec(1.5), fireInterval: sec(2.4),
  fan: { count: 5, spread: 60, speed: pps(140), gapVolleys: 2, aimFrom: 3 },
  muzzleY: 40, retreatAfter: sec(12), retreatVx: pps(60),
  core: { dx: 0, dy: 44, hp: 3 },
  tutorial: true,
}

/** I1 联调关卡：M0 前 24.5 秒，含第一艘炮舰遭遇。 */
export const LEVEL_GUNSHIP_01 = defineLevel('gunship-01', 24.5, [
  ...droneColumn(1.0, 170, 5),
  ...droneColumn(3.5, 310, 5),
  // 四颗浮雷沿默认准星路径（x=240）经过，约 7.3–9.1 s 进入准星。
  ...[0, 1, 2, 3].map(i => at(2.2, { type: 'mine', x: 240, y: -20 - i * 55 })),
  at(10, GUNSHIP_01),
  sideDrone(14, true, 150),
  sideDrone(16.5, false, 170),
  sideDrone(19, true, 190),
])

// ---------- M0a 完整 60 秒 ----------

/**
 * 第二艘炮舰（测量用）：舰体固定在 x=150 不漂移，供能器放在外侧 x=70（舰体轮廓之外，渲染画支架相连）。
 * 对准舰体中轴射击时准星离供能器 80 px，必须主动向外偏移才能锁到。没有教学提示，扇形弹一开始就朝向玩家。
 */
export const GUNSHIP_02: GunshipSpec = {
  ...GUNSHIP_01, name: 'gunship-02', x: 150, y: 120, hp: 72,
  swayAmp: 0,
  firstFire: sec(1.2), fireInterval: sec(2.4),
  fan: { count: 5, spread: 60, speed: pps(150), gapVolleys: 0, aimFrom: 1 },
  retreatAfter: sec(13), retreatVx: -pps(60),
  core: { dx: -80, dy: 40, hp: 3 },
  tutorial: false,
}

function turret(s: number, x: number): SpawnRecord {
  return at(s, { type: 'turret', x, y: -20, first: 20, interval: sec(1.8), riseTicks: sec(0.6), speed: pps(160) })
}

/** 快机：从上角斜切穿过战场，成对出现，同一路线前后间隔 0.4 s。 */
function dartPair(s: number, fromLeft: boolean, y: number): SpawnRecord[] {
  const spec = (): SpawnSpec => ({
    type: 'drone', kind: 'dart', x: fromLeft ? -20 : 500, y, enterTicks: 0,
    vx: (fromLeft ? 1 : -1) * pps(170), vy: pps(150), swayAmp: 0, swayPeriod: 1,
  })
  return [at(s, spec()), at(s + 0.4, spec())]
}

/** M0a 完整关卡：前 24.5 秒与 gunship-01 完全相同，之后接炮台、快机、第二艘炮舰和收尾混战。 */
export const LEVEL_M0 = defineLevel('m0', 60, [
  ...LEVEL_GUNSHIP_01.spawns,
  // 20–35 s：炮台（左、右、左）+ 两组快机
  turret(20, 90), turret(24, 390), turret(28, 90),
  ...dartPair(22, false, 60), ...dartPair(30, true, 80),
  // 35–50 s：第二艘炮舰 + 内侧两颗浮雷（锁核后向内补第 4 锁）
  at(35, GUNSHIP_02),
  at(36.5, { type: 'mine', x: 215, y: -20 }),
  at(36.5, { type: 'mine', x: 245, y: -65 }),
  turret(42, 400), turret(46, 380),
  // 50–60 s：快机 ×6 + 炮台 ×2 混合，58 s 后不再刷新
  ...dartPair(50, true, 60), ...dartPair(52.5, false, 90), ...dartPair(55, true, 120),
  turret(51, 100), turret(54, 380),
])

// M1. Keep the opening spawn order, including simultaneous lock targets, untouched.
function escort(start: number, x: number, direction: number, armored = false): SpawnRecord[] {
  return [0, 1, 2].map(i => at(start + i * 0.55, {
    type: 'drone', x: x - direction * i * 26, y: 38, enterTicks: 36,
    vx: direction * pps(32), vy: pps(115), swayAmp: 35, swayPeriod: sec(2.8),
    hp: armored ? 7 : 3,
    fire: i === 1 ? { first: 36, interval: sec(1.9), speed: pps(165) } : undefined,
  }))
}

// Replace the firing wingman while preserving the number and timing of arrivals.
function squad(start: number, x: number, direction: 1 | -1, kind: 'manta' | 'bastion', armored = false) {
  const wave = escort(start, x, direction, armored)
  const heavy = kind === 'bastion'
  wave[1] = at(start + 0.55, {
    type: 'drone', kind, x: x - direction * 26, y: 38, enterTicks: 36,
    vx: direction * pps(heavy ? 46 : 38), vy: pps(heavy ? 82 : 102),
    swayAmp: heavy ? 0 : 56, swayPeriod: sec(3.6),
    fire: { first: 42, interval: sec(heavy ? 1.35 : 2.2), speed: pps(heavy ? 192 : 162) },
  })
  return wave
}

function pikePair(s: number, fromLeft: boolean): SpawnRecord[] {
  return [0, 1].map(i => at(s + i * 0.4, {
    type: 'drone', kind: 'pike', x: fromLeft ? 82 + 108 * i : 398 - 108 * i, y: 48, enterTicks: 36,
    vx: 0, vy: pps(330), swayAmp: 0, swayPeriod: 1,
  }))
}

function cruiser(s: number, x: number, side: -1 | 1, hp: number, flagship = false): SpawnRecord {
  return at(s, {
    ...GUNSHIP_02, x, hp, name: flagship ? 'flagship' : 'escort-' + s,
    core: { dx: side * 80, dy: 40, hp: flagship ? 4 : 3 },
    retreatAfter: sec(flagship ? 15 : 12), retreatVx: side * pps(88),
    swayAmp: flagship ? 48 : 16, swayPeriod: sec(7),
    // Give pilots crossing from the outboard socket to a mine time to clear the muzzle.
    firstFire: sec(flagship ? 1.5 : 1.9), fireInterval: sec(flagship ? 1.9 : 2.3),
    fan: { count: flagship ? 9 : 7, spread: flagship ? 144 : 120, speed: pps(155), gapVolleys: 1, aimFrom: 2 },
  })
}

export const LEVEL_M1 = defineLevel('m1', 180, [
  ...LEVEL_M0.spawns,

  // Escort line. Stagger the batteries so a two-plus-two volley stays optional.
  ...squad(61, 114, 1, 'manta'), ...escort(62.4, 366, -1),
  turret(65, 170), turret(65.9, 308),
  ...pikePair(68.5, false), ...droneColumn(71, 236, 5),
  cruiser(76, 306, 1, 138),
  at(77, { type: 'mine', x: 300, y: -24 }),
  ...squad(80, 94, 1, 'bastion', true), ...dartPair(84, false, 65),
  turret(86, 116), ...dartPair(88, true, 80),

  // Crossfire. Alternate broad formations with moving armoured targets.
  ...droneColumn(91, 138, 4), ...droneColumn(92, 342, 4),
  sideDrone(94, false, 112), ...pikePair(96, true),
  turret(97, 320), turret(98, 178),
  cruiser(101, 164, -1, 168),
  at(102.2, { type: 'mine', x: 168, y: -18 }),
  ...squad(106, 358, -1, 'manta', true), ...dartPair(109, true, 68),
  ...squad(113, 118, 1, 'bastion'), ...dartPair(115, false, 58),

  // Inner ring. Leave room at the minute boundary before the last upgrade.
  ...droneColumn(121, 164, 5), ...droneColumn(121.8, 314, 5),
  ...pikePair(125, true), ...dartPair(125.8, false, 74),
  turret(127, 156), turret(127.85, 312),
  ...squad(130, 372, -1, 'bastion', true), ...squad(132, 108, 1, 'manta', true),
  cruiser(136, 302, 1, 192),
  at(137, { type: 'mine', x: 294, y: -20 }),
  ...dartPair(140, false, 75), ...squad(143, 106, 1, 'manta'),
  turret(146, 120), ...dartPair(148, true, 60),

  // Flagship and withdrawal. The last support craft arrive before the final dodge.
  ...squad(151, 110, 1, 'manta', true), ...squad(152.5, 370, -1, 'bastion', true),
  ...pikePair(155, false), ...dartPair(156, true, 80),
  cruiser(159, 240, -1, 288, true),
  ...squad(163, 346, -1, 'bastion', true), turret(166, 372),
  ...pikePair(169, false), ...dartPair(171, true, 80),
  ...squad(173, 126, 1, 'bastion'),
])

// M1.1 B 唯一的数值差异。保留 A 的波次和旧回放。
export const LEVEL_M1B = defineLevel('m1b', 180, LEVEL_M1.spawns.map(record => {
  const { spec } = record
  if (spec.type !== 'gunship' || spec.name !== 'flagship') return record
  return { ...record, spec: { ...spec, core: { ...spec.core, hp: 8 } } }
}))

export const LEVELS: Readonly<Record<string, LevelDef>> = {
  ...H1_LEVELS,
  ...STAGES,
  'gunship-01': LEVEL_GUNSHIP_01,
  m0: LEVEL_M0,
  m1: LEVEL_M1,
  m1b: LEVEL_M1B,
}
