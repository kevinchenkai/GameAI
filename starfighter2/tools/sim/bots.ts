// 无头机器人：只读快照、只产出 InputIntent，和真人走同一条输入路径。
import {
  DRAG_UNIT, IDLE_INPUT, type EntityView, type InputIntent, type SimInit, type SimSnapshot, type Tuning,
} from '../../src/contract'
import { DEFAULT_TUNING } from '../../src/sim'

export interface Bot {
  name: string
  describe: string
  /** 该机器人需要的调参覆盖（例如纯主炮机器人禁用锁定）。 */
  tuning?: Partial<Tuning>
  reset(): void
  act(s: SimSnapshot): InputIntent
}

const MAX_STEP = 6 // 机器人每 tick 最多移动的逻辑像素（真人拖动可以更快）

/** 把期望位移换算成拖动输入（扣除灵敏度）。 */
function drag(dx: number, dy: number, pointerDown = true): InputIntent {
  const k = DRAG_UNIT / DEFAULT_TUNING.dragSensitivity
  return { ...IDLE_INPUT, dragDx: Math.round(dx * k), dragDy: Math.round(dy * k), pointerDown }
}

const DIRS: Array<[number, number]> = [[0, 0]]
for (let i = 0; i < 16; i++) {
  // 16 个方向的单位向量（工具代码，可以用 Math.cos）
  DIRS.push([Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)])
}

/**
 * 贪心闪避：在 17 个候选速度里，选「未来 24 tick 内离危险物最远」且最接近目标点的一个。
 * 危险物按 (x-px, y-py) 线性外推。
 */
function steer(s: SimSnapshot, gx: number, gy: number): [number, number] {
  const p = s.player
  const hazards = s.entities.filter(e => e.harmful && e.band === 'plane')
  const danger = (vx: number, vy: number) => {
    let d = 0
    for (let k = 1; k <= 24; k++) {
      const x = clampX(p.x + vx * k), y = clampY(p.y + vy * k)
      for (const h of hazards) {
        const hx = h.x + (h.x - h.px) * k, hy = h.y + (h.y - h.py) * k
        const safe = h.radius + p.coreR + 10
        const d2 = (hx - x) ** 2 + (hy - y) ** 2
        if (d2 < safe * safe) d += (25 - k) * (1 - Math.sqrt(d2) / safe)
      }
    }
    return d
  }
  // 候选：直达目标（不超过最大步长）+ 16 方向 × 两档速度 + 原地。
  const toGoal = Math.hypot(gx - p.x, gy - p.y)
  const g = toGoal > MAX_STEP ? MAX_STEP / toGoal : 1
  const candidates: Array<[number, number]> = [[(gx - p.x) * g, (gy - p.y) * g]]
  for (const [ux, uy] of DIRS) for (const speed of [MAX_STEP, MAX_STEP / 2]) candidates.push([ux * speed, uy * speed])
  let best: [number, number] = [0, 0], bestScore = -Infinity
  for (const [vx, vy] of candidates) {
    // 目标项看整段预测终点，避免为了闪避一直原地打转。
    const score = -danger(vx, vy) * 40 - Math.hypot(gx - clampX(p.x + vx * 4), gy - clampY(p.y + vy * 4))
    if (score > bestScore) { bestScore = score; best = [vx, vy] }
  }
  return best
}

const clampX = (x: number) => Math.max(DEFAULT_TUNING.boundsLeft, Math.min(DEFAULT_TUNING.boundsRight, x))
const clampY = (y: number) => Math.max(DEFAULT_TUNING.boundsTop, Math.min(DEFAULT_TUNING.boundsBottom, y))

const byKind = (s: SimSnapshot, kind: EntityView['kind']) => s.entities.filter(e => e.kind === kind)

export const idleBot: Bot = {
  name: 'idle',
  describe: '不操作，停在出生点',
  reset() {},
  act: () => IDLE_INPUT,
}

/** 纯主炮：禁用锁定，只闪避并对准舰体。验证「不用锁定也能通关」。 */
export function shooterBot(): Bot {
  return {
    name: 'shooter',
    describe: '纯主炮（禁用锁定），闪避并对准最近的主平面敌人',
    tuning: { lockTicks: 1e9 },
    reset() {},
    act(s) {
      const p = s.player
      const ship = byKind(s, 'gunship').find(e => e.trans >= 1)
      const target = ship ?? s.entities.filter(e => (e.kind === 'drone' || e.kind === 'manta' || e.kind === 'bastion' || e.kind === 'pike') && e.trans >= 1 && e.y < p.y - 80)
        .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]
      const [vx, vy] = steer(s, target ? target.x : 240, 600)
      return drag(vx, vy)
    },
  }
}

/**
 * 锁定机器人：让准星盖住供能器（没有供能器时扫浮雷），锁到目标所需的锁数就抬指。
 * greedy=true 时改为攒满 4 锁再发射（交给满锁自动发射）。
 */
export function lockerBot(greedy = false): Bot {
  let lifted = false
  return {
    name: greedy ? 'locker-greedy' : 'locker',
    describe: greedy ? '锁定供能器并攒满 4 锁（满锁自动发射）' : '锁定供能器，可拆核或满锁时立即抬指',
    reset() { lifted = false },
    act(s) {
      const p = s.player
      const off = DEFAULT_TUNING.reticleOffset
      const core = byKind(s, 'core').find(e => e.targetable)
      const mine = byKind(s, 'mine').filter(e => e.targetable && e.locks < e.lockHp)
        .sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]
      let gx = 240, gy = 600
      if (core && core.locks < core.hp) { gx = core.x; gy = core.y + off }
      else if (greedy && core && p.lockTotal < p.lockCap && mine) { gx = mine.x; gy = mine.y + off }
      else if (!core && mine) { gx = mine.x; gy = mine.y + off }
      const ready = !greedy && core !== undefined && (core.locks >= core.hp || p.lockTotal === p.lockCap)
      if (ready && !lifted) {
        lifted = true
        return { ...drag(0, 0, false), fire: 'lift' }
      }
      if (!ready) lifted = false
      const [vx, vy] = steer(s, gx, clampY(gy))
      return drag(vx, vy)
    },
  }
}

export const BOTS: Record<string, () => Bot> = {
  idle: () => idleBot,
  shooter: shooterBot,
  locker: () => lockerBot(false),
  'locker-greedy': () => lockerBot(true),
}

export function botInit(bot: Bot, base: SimInit): SimInit {
  return bot.tuning ? { ...base, tuning: { ...base.tuning, ...bot.tuning } } : base
}
