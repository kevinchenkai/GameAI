import type {
  Band, DespawnReason, EntityId, EntityKind, EntityView, PlayerView, RunStats, SimEvent, SimMode,
  SimSnapshot, SimStatus, TransKind, Tuning, VolleyCause,
} from '../contract'
import { CATALOG } from './data/catalog'
import type { DroneSpec, GunshipSpec, LevelDef, TurretSpec } from './data/levels'
import { Hasher } from './core/hash'
import { Rng } from './core/rng'

export type Behavior =
  | { type: 'none' }
  | { type: 'linear' }
  | { type: 'scroll' }
  | { type: 'attached'; dx: number; dy: number }
  | { type: 'drone'; spec: DroneSpec; x0: number }
  | { type: 'gunship'; spec: GunshipSpec; x0: number; arrived: number; volleys: number; retreating: boolean }
  | { type: 'turret'; spec: TurretSpec; onField: number }
  | { type: 'flak'; riseTicks: number; speed: number }

const KIND_CODE: Record<EntityKind, number> = {
  drone: 1, dart: 2, gunship: 3, core: 4, turret: 5, mine: 6, shot: 7, bullet: 8, flak: 9,
  manta: 10, pike: 11, bastion: 12,
}
const BAND_CODE: Record<Band, number> = { far: 0, plane: 1, below: 2 }

/** 模拟内部实体。对外以 EntityView 暴露（多出的字段渲染层不应读取）。 */
export class Entity implements EntityView {
  declare h1?: import('../contract').H1Unit
  declare gateGroup?: number
  declare echoPoint?: EntityView['echoPoint']
  rot = 0
  dash?: EntityView['dash']
  parent: EntityId = 0
  owner: EntityId = 0
  harmful = false
  targetable = false
  locks = 0
  lockHp = 0
  flagship?: boolean
  coreHit?: EntityView['coreHit']
  trans = 1
  transKind: TransKind = 0
  hitFlash = 0
  /** 只读显示字段（v0.3.0）：不进入 hash()，模拟逻辑也不读取，见 EntityView.fireIn。 */
  fireIn = -1
  px: number
  py: number
  hp: number
  hpMax: number
  radius: number
  // 内部字段
  dead = false
  age = 0
  vx = 0
  vy = 0
  lockTimer = 0
  /** 能被主炮命中。 */
  shootable = false
  /** 碰到机心会伤人（主平面舰体）。 */
  contact = false
  fireTimer = -1
  enterTicks = 0
  behavior: Behavior = { type: 'none' }

  constructor(
    readonly id: EntityId,
    readonly kind: EntityKind,
    public band: Band,
    public x: number,
    public y: number,
  ) {
    const info = CATALOG.kinds[kind]
    this.px = x
    this.py = y
    this.hp = this.hpMax = info.hp
    this.radius = info.radius
    this.lockHp = info.lockHp ?? 0
  }

  /** 过渡完成、未死亡。 */
  get active() {
    return !this.dead && this.trans >= 1
  }
}

export interface PlayerState extends PlayerView {
  shotTimer: number
  barrel: number
  /** 按首次获锁顺序排列的目标。 */
  lockList: Entity[]
  sinceNewLock: number
  sinceFirstLock: number
  fullTimer: number
  /** 距上一次主动发射输入的 tick 数，-1 表示从未。 */
  sinceRelease: number
}

const newVolleyStats = (): Record<VolleyCause, number> =>
  ({ lift: 0, mouse: 0, key: 0, full: 0, timeout: 0, auto: 0 })

export class World {
  tick = 0
  status: SimStatus = 'playing'
  rng: Rng
  readonly entities: Entity[] = []
  readonly events: SimEvent[] = []
  readonly player: PlayerState
  readonly scroll = { far: 0, plane: 0, below: 0 }
  nextId = 1
  score = 0
  shards = 0
  cancels = 0
  coresBroken = 0
  kills = 0
  hitsTaken = 0
  volleys = newVolleyStats()
  prompt: string | null = null
  /** 提示系统的内部状态。 */
  readonly promptState = { shownAt: 0, firstLockSeen: false, coreHinted: new Set<EntityId>() }
  cursor = 0
  stats: RunStats | null = null
  readonly snapshot: SimSnapshot

  constructor(readonly tuning: Tuning, readonly level: LevelDef, readonly mode: SimMode, seed: number) {
    this.rng = new Rng(seed)
    const t = tuning
    this.player = {
      x: t.spawnX, y: t.spawnY, px: t.spawnX, py: t.spawnY,
      coreR: t.coreRadius, hull: t.hullMax, hullMax: t.hullMax, invuln: 0, bank: 0,
      reticle: { x: t.spawnX, y: t.spawnY - t.reticleOffset, r: t.reticleRadius },
      lockCap: t.lockCap, lockTotal: 0, autoFireIn: -1,
      shotTimer: 0, barrel: 0, lockList: [], sinceNewLock: -1, sinceFirstLock: -1, fullTimer: -1, sinceRelease: -1,
    }
    if (level.h1 || level.id === 'm1' || level.id === 'm1b') {
      this.player.weaponLevel = level.h1?.rank ?? 1
      this.player.defeated = 0
      this.player.upgradedAt = 0
    }
    this.snapshot = {
      tick: 0, status: 'playing', levelLength: level.length, scroll: this.scroll,
      entities: this.entities, player: this.player,
      score: 0, shards: 0, cancels: 0, coresBroken: 0, prompt: null, result: null,
    }
  }

  emit(e: SimEvent) {
    this.events.push(e)
  }

  spawn(kind: EntityKind, band: Band, x: number, y: number) {
    const e = new Entity(this.nextId++, kind, band, x, y)
    this.entities.push(e)
    this.emit({ t: 'spawn', tick: this.tick, x, y, id: e.id, kind })
    return e
  }

  find(id: EntityId) {
    for (const e of this.entities) if (e.id === id && !e.dead) return e
    return undefined
  }

  /** 移除实体：释放其锁、级联移除挂载的子实体。 */
  despawn(e: Entity, reason: DespawnReason) {
    if (e.dead) return
    e.dead = true
    e.harmful = e.targetable = false
    if (e.locks > 0) this.releaseLocks(e)
    this.emit({ t: 'despawn', tick: this.tick, x: e.x, y: e.y, id: e.id, kind: e.kind, reason })
    for (const child of this.entities) {
      if (child.parent === e.id && !child.dead) this.despawn(child, reason === 'offscreen' ? 'offscreen' : 'killed')
    }
  }

  releaseLocks(e: Entity) {
    const p = this.player
    const i = p.lockList.indexOf(e)
    if (i >= 0) p.lockList.splice(i, 1)
    const count = e.locks
    p.lockTotal -= count
    e.locks = 0
    e.lockTimer = 0
    if (count > 0) this.emit({ t: 'lockLost', tick: this.tick, x: e.x, y: e.y, target: e.id, count })
    if (p.lockTotal === 0) p.sinceNewLock = p.sinceFirstLock = p.fullTimer = -1
  }

  /** 清除 step 中标记死亡的实体，保持顺序稳定。 */
  compact() {
    const list = this.entities
    let j = 0
    for (let i = 0; i < list.length; i++) if (!list[i].dead) list[j++] = list[i]
    list.length = j
  }

  end(result: 'won' | 'lost') {
    this.status = result
    this.stats = {
      result, ticks: this.tick, score: this.score, shards: this.shards, cancels: this.cancels,
      coresBroken: this.coresBroken, kills: this.kills, hullLeft: this.player.hull,
      hitsTaken: this.hitsTaken, volleys: { ...this.volleys },
    }
    this.emit({ t: 'end', tick: this.tick, x: this.player.x, y: this.player.y, result, stats: this.stats })
  }

  syncSnapshot() {
    const s = this.snapshot
    s.tick = this.tick
    s.status = this.status
    s.score = this.score
    s.shards = this.shards
    s.cancels = this.cancels
    s.coresBroken = this.coresBroken
    s.result = this.stats
    s.prompt = this.prompt?.startsWith('lock-core:') ? 'lock-core' : this.prompt
    const p = this.player
    p.reticle.x = p.x
    p.reticle.y = p.y - this.tuning.reticleOffset
    p.reticle.r = this.tuning.reticleRadius
    p.autoFireIn = this.autoFireIn()
  }

  private autoFireIn() {
    const p = this.player, t = this.tuning
    if (p.lockTotal === 0) return -1
    let n = Math.max(0, t.holdTimeoutTicks - Math.max(0, p.sinceNewLock))
    if (p.fullTimer >= 0) n = Math.min(n, Math.max(0, t.fullAutoTicks - p.fullTimer))
    if (this.mode.volley === 'auto') n = Math.min(n, Math.max(0, t.autoVolleyTicks - Math.max(0, p.sinceFirstLock)))
    return n
  }

  /** 深拷贝（不含未取走的事件）。供搜索类工具分支模拟，不属于公开接口。 */
  clone(): World {
    const w = new World(this.tuning, this.level, this.mode, 0)
    w.rng = this.rng.clone()
    w.tick = this.tick
    w.status = this.status
    w.nextId = this.nextId
    w.score = this.score
    w.shards = this.shards
    w.cancels = this.cancels
    w.coresBroken = this.coresBroken
    w.kills = this.kills
    w.hitsTaken = this.hitsTaken
    w.volleys = { ...this.volleys }
    w.prompt = this.prompt
    w.promptState.shownAt = this.promptState.shownAt
    w.promptState.firstLockSeen = this.promptState.firstLockSeen
    for (const id of this.promptState.coreHinted) w.promptState.coreHinted.add(id)
    w.cursor = this.cursor
    w.stats = this.stats ? { ...this.stats, volleys: { ...this.stats.volleys } } : null
    Object.assign(w.scroll, this.scroll)
    const map = new Map<Entity, Entity>()
    for (const e of this.entities) {
      const c = Object.assign(Object.create(Entity.prototype) as Entity, e)
      c.behavior = { ...e.behavior }
      if (e.echoPoint) c.echoPoint = { ...e.echoPoint }
      if (e.h1) c.h1 = {
        ...e.h1,
        aim: e.h1.aim && { ...e.h1.aim },
        lure: e.h1.lure && { ...e.h1.lure },
      }
      map.set(e, c)
      w.entities.push(c)
    }
    const { reticle, lockList, ...rest } = this.player
    Object.assign(w.player, rest)
    Object.assign(w.player.reticle, reticle)
    w.player.lockList = lockList.map(e => map.get(e)!)
    w.syncSnapshot()
    return w
  }

  hash() {
    const h = new Hasher()
    h.int(this.tick).str(this.status)
    for (const v of this.rng.state()) h.int(v)
    const p = this.player
    h.num(p.x).num(p.y).num(p.bank).int(p.hull).int(p.invuln).int(p.lockTotal)
      .int(p.shotTimer).int(p.barrel).int(p.sinceNewLock).int(p.fullTimer).int(p.sinceFirstLock)
    if (p.weaponLevel) h.int(p.weaponLevel).int(p.upgradedAt ?? 0)
    if (this.level.h1) h.str(this.level.id).int(this.nextId)
    for (const e of p.lockList) h.int(e.id)
    h.str(this.prompt ?? '')
    h.int(this.score).int(this.shards).int(this.cancels).int(this.coresBroken).int(this.kills).int(this.cursor)
    h.num(this.scroll.far).num(this.scroll.plane).num(this.scroll.below)
    h.int(this.entities.length)
    for (const e of this.entities) {
      h.int(e.id).int(KIND_CODE[e.kind]).int(BAND_CODE[e.band]).num(e.x).num(e.y).num(e.vx).num(e.vy)
        .int(e.hp).int(e.locks).int(e.lockTimer).int(e.age).num(e.trans).int(e.fireTimer)
        .bool(e.harmful).bool(e.targetable)
      // v0.2 新增的行为状态只对新种类参与哈希，旧关卡（gunship-01）的哈希保持不变。
      if (this.level.h1) {
        h.int(e.owner).int(e.parent).int(e.gateGroup ?? 0).bool(e.shootable)
        const a = e.h1
        if (a) {
          h.str(a.role).int(a.born).num(a.origin).int(a.group).int(a.side).int(a.sealedUntil)
            .int(a.warnAt).int(a.fireAt).bool(a.stopped).bool(!!a.aim)
          if (a.aim) h.num(a.aim.x).num(a.aim.y)
          if (a.lure) h.num(a.lure.x).num(a.lure.y).int(a.lure.approach)
        }
      }
      if (e.dash) h.num(e.dash.vx).num(e.dash.vy).int(e.dash.inTicks)
      if (e.behavior.type === 'turret') h.int(e.behavior.onField)
      else if (e.behavior.type === 'flak') h.int(e.transKind)
    }
    return h.value()
  }
}
