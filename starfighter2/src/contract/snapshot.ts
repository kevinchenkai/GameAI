import type { LevelId } from './sim'
import type { RunStats } from './events'

/** 实体所在的纵深层。只有 plane 会伤害玩家；below 只能被锁定；far 只做入场预告。 */
export type Band = 'far' | 'plane' | 'below'

/** 单局内单调递增、不复用。0 表示「无」（例如玩家发出的射弹 owner 为 0）。 */
export type EntityId = number

export const fighters = ['drone', 'dart', 'manta', 'pike', 'bastion'] as const
export type FighterKind = typeof fighters[number]
export const isFighter = (kind: string): kind is FighterKind => fighters.some(k => k === kind)

export type EntityKind =
  | FighterKind | 'gunship' | 'core' | 'turret' | 'mine'
  | 'shot'    // 玩家主炮射弹
  | 'bullet'  // 敌方普通弹
  | 'flak'    // 炮台浮升弹（M0a P2）

/**
 * 跨层过渡类型。
 * 0 无；1 入场：通常从 far 插值到 band，枪骑从船坞上方进入；2 浮升：深度从 below 插值到 plane。
 * 过渡期间屏幕坐标 (x, y) 仍由模拟给出，渲染只按 trans 插值深度。
 */
export type TransKind = 0 | 1 | 2

/**
 * 实体的只读视图。模拟原地更新这些对象：
 * - 只在两次 step() 之间有效；按 id 追踪，不要跨 step 持有引用；
 * - 需要留到后续帧绘制的数据请复制。
 */
export interface EntityView {
  h1?: Readonly<import('./h1').H1Unit>
  /** 当前能否承受主炮伤害，供整关空场统计使用。 */
  shootable?: boolean
  gateGroup?: number
  /** H1 录点弹的显示标记。弹速与方向已固定，标记不参与运动或碰撞。 */
  echoPoint?: Readonly<{ x: number; y: number }>
  id: EntityId
  kind: EntityKind
  /** 归属层（过渡完成后的层）。 */
  band: Band
  /** 本 tick 与上一 tick 的逻辑屏幕坐标，用于插值：lerp(px, x, alpha)。新生成实体 px=x。 */
  x: number
  y: number
  px: number
  py: number
  /** 朝向，弧度，0 = 朝屏幕下方，顺时针为正。子弹朝向请用 (x-px, y-py) 推导。 */
  rot: number
  /** 枪骑固定的冲刺向量（逻辑像素/tick）和预警剩余 tick。0 表示已经起飞。 */
  dash?: Readonly<{ vx: number; vy: number; inTicks: number }>
  /** 判定半径（调试圈按此绘制）。 */
  radius: number
  hp: number
  hpMax: number
  /** 挂载的父实体（供能器 → 炮舰）。 */
  parent: EntityId
  /** 发射者（敌弹 → 炮舰；玩家射弹为 0）。清弹按 owner 精确定位。 */
  owner: EntityId
  /** 此刻能否伤害玩家（浮升弹转实前、入场过渡中为 false）。 */
  harmful: boolean
  /** 此刻能否被锁定。 */
  targetable: boolean
  /**
   * 已叠加在该目标上的锁数。可叠加上限是当前 `hp`，不是 `lockHp`。
   * `locks >= hp`（目标存活）表示本次齐射能击毁它。
   */
  locks: number
  /** 满血时击毁所需的锁数，即目录里的静态值，用于画刻度总数；被部分击伤后 `hp` 可能小于它。 */
  lockHp: number
  /** 仅旗舰供能器。末次非致死命中供表现和跳转恢复使用，不进入哈希。 */
  flagship?: boolean
  coreHit?: Readonly<{ tick: number; amount: number }>
  /** 过渡进度 0–1，1 表示完成。 */
  trans: number
  transKind: TransKind
  /** 剩余受击闪白 tick。 */
  hitFlash: number
  /**
   * 炮舰距下一次**实际会发生**的 enemyFire 还有多少 tick（v0.3.0 新增，只供表现，不进入世界哈希）。
   *
   * - 快照 tick 为 T、`fireIn = n ≥ 1`：若炮舰存活，它将在 tick T+n 的第 5 步开火（与 `enemyFire.tick` 相同）。
   *   快照里不会出现 0：开火那一 tick 的快照已经指向再下一发（或 -1），开火本身看同 tick 的 enemyFire 事件。
   * - `-1`：入场过渡中、已经停火（之后不会再开火，例如最后一发之后、撤离前的空档）、非炮舰实体。
   *   `-1` 只表示「没有下一发」，不表示已经开始横移撤离；横移看 (x - px)。
   * - 预告不含被打断：拆核（第 3 步，先于开火）或被击毁会让预告落空，渲染端据此识别截断蓄能，见 docs/CONTRACTS.md §7.1。
   */
  fireIn: number
}

export interface ReticleView { x: number; y: number; r: number }

export interface PlayerView {
  /** 仅 m1 / m1b / H1。当前武器等级、累计击毁、上次升级 tick（0 表示尚未升级）。 */
  weaponLevel?: 1 | 2 | 3 | 4
  defeated?: number
  upgradedAt?: number
  x: number
  y: number
  px: number
  py: number
  /** 机心判定半径。 */
  coreR: number
  hull: number
  hullMax: number
  /** 剩余受击保护 tick。 */
  invuln: number
  /** -1..1 横移倾侧，供表现使用。 */
  bank: number
  /** 准星（位于下层投影，逻辑屏幕坐标）。 */
  reticle: ReticleView
  lockCap: number
  lockTotal: number
  /** 距离自动发射（满锁或超时，取较早者）的 tick 数；-1 表示当前不会自动发射。供准星倒计时环使用。 */
  autoFireIn: number
}

export type SimStatus = 'playing' | 'won' | 'lost'

export interface ScrollView {
  /** 各层累计卷轴位移（逻辑像素，向下为正）。渲染层用它对齐环境装饰（如下层船坞）。 */
  far: number
  plane: number
  below: number
}

export interface SimSnapshot {
  levelId?: LevelId
  /** 已推进的 tick 数。初始为 0，每次 step() +1；结束后不再增加。 */
  tick: number
  status: SimStatus
  /** 关卡总长（tick）。 */
  levelLength: number
  scroll: ScrollView
  /** 存活实体（不含玩家），顺序稳定但不保证与上一 tick 相同，请按 id 追踪。 */
  entities: ReadonlyArray<Readonly<EntityView>>
  player: Readonly<PlayerView>
  score: number
  shards: number
  /** 被清除的敌弹总数。 */
  cancels: number
  coresBroken: number
  /** 当前教学提示编号，文案见 src/sim/data/prompts.ts。 */
  prompt: string | null
  /** 结束后的结算数据（与 end 事件相同），进行中为 null。 */
  result: RunStats | null
}
