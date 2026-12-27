import type { SimEvent } from './events'
import type { InputIntent } from './input'
import type { Band, EntityId, EntityKind, SimSnapshot } from './snapshot'

/** 全部手感与规则数值（扁平数字，便于回放记录覆盖项）。默认值见 src/sim/data/tuning.ts。 */
export interface Tuning {
  /** 拖动灵敏度，乘在逻辑像素位移上。 */
  dragSensitivity: number
  /** 键盘移动速度，逻辑像素 / tick。 */
  keySpeed: number
  /** 玩家机心活动边界（逻辑像素）。 */
  boundsLeft: number
  boundsRight: number
  boundsTop: number
  boundsBottom: number
  spawnX: number
  spawnY: number
  coreRadius: number
  hullMax: number
  invulnTicks: number
  /** 主炮：每隔多少 tick 发一发（双管交替）。 */
  shotInterval: number
  shotSpeed: number
  shotDamage: number
  shotRadius: number
  barrelOffset: number
  /** 准星在机心前方的距离与半径。 */
  reticleOffset: number
  reticleRadius: number
  /** 目标连续在圈内多少 tick 加一锁。 */
  lockTicks: number
  lockCap: number
  /** 满锁后多少 tick 自动发射。 */
  fullAutoTicks: number
  /** 持锁期间连续多少 tick 无新增锁则自动发射。 */
  holdTimeoutTicks: number
  /** volley = 'auto' 模式：首锁后多少 tick 自动发射。 */
  autoVolleyTicks: number
  shardScore: number
  coreBonus: number
  /** 各层卷轴速度，逻辑像素 / tick。 */
  scrollFar: number
  scrollPlane: number
  scrollBelow: number
}

/** m1b / m1 断环突围 180 秒；m0 断环突袭 60 秒。保留两份炮舰回归关卡。 */
export type LevelId = import('./h1').H1Id | import('./h1').StageId | 'm1b' | 'm1' | 'm0' | 'gunship-01' | 'stub-gunship-01'

export interface SimMode {
  /** lift：默认（抬指 + 满锁 + 超时）；auto：兜底，首锁后定时自动发射。 */
  volley: 'lift' | 'auto'
  /** 调试：不扣机体。 */
  invincible?: boolean
}

export interface SimInit {
  /** 仅供试飞页重放旧的 h1.1 录制。新开局不设置。 */
  h1Revision?: 'h1.1'
  /** Preserved on H2.1 and H2.2 replay takeover. Omit for live stages. */
  h2Revision?: 'h2.1' | 'h2.2'
  seed: number
  levelId: LevelId
  mode?: SimMode
  /** 调参覆盖，会被写进回放。 */
  tuning?: Partial<Tuning>
}

export interface KindInfo {
  kind: EntityKind
  /** 归属层。 */
  band: Band
  /** 判定半径。 */
  radius: number
  /** 建议视觉尺寸（逻辑像素，最大外形宽度）。 */
  visualSize: number
  hp: number
  /** 可被锁定的目标才有。 */
  lockHp?: number
  score: number
}

export interface Catalog {
  field: { w: number; h: number }
  kinds: Record<EntityKind, KindInfo>
}

export interface SimDebug {
  levelId: LevelId
  /** 关卡调度器已处理的刷新记录数 / 总数。 */
  timelineCursor: number
  timelineLength: number
  emitters: ReadonlyArray<{ owner: EntityId; pattern: string; nextIn: number }>
}

export interface Sim {
  /** 静态目录，初始化时给出。 */
  readonly catalog: Catalog
  /** 原地更新的只读视图；status 非 playing 后 step() 不再推进。 */
  readonly snapshot: SimSnapshot
  readonly tuning: Readonly<Tuning>
  readonly init: Readonly<SimInit>
  /** 推进 1 tick。 */
  step(input: InputIntent): void
  /** 把自上次调用以来的事件追加到 out，返回追加数量。 */
  drainEvents(out: SimEvent[]): number
  /** 当前状态哈希（32 位无符号整数）。 */
  hash(): number
  readonly debug: SimDebug
}

export type CreateSim = (init: SimInit) => Sim
