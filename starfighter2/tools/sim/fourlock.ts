// 五人首玩复核。每艘炮舰独立重放，唯一改变的输入是拆核当 tick 的抬指。
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import type { Replay, SimEvent } from '../../src/contract'
import { createSim, runReplay } from '../../src/sim'

type Volley = Extract<SimEvent, { t: 'volley' }>
const shot = ({ tick, locks, cause }: Volley) => ({ tick, locks, cause })

export function reviewLocks(replay: Replay) {
  const { ok, errors, sim, inputs } = runReplay(replay)
  if (!ok) throw Error(errors.join(', '))
  if (sim.init.levelId !== 'm0' || sim.tuning.lockCap !== 4) throw Error('仅适用于四锁 m0')
  const actual: SimEvent[] = []
  sim.drainEvents(actual)
  const ships = actual.filter((e) => e.t === 'spawn').filter((e) => e.kind === 'gunship')
  const breaks = actual.filter((e) => e.t === 'coreBreak')
  const volleys = actual.filter((e) => e.t === 'volley')
  const gained = actual.filter((e) => e.t === 'lockGained')
  const result = sim.snapshot.result

  function encounter(index: number) {
    if (!result) return { status: '回放未结束' }
    const ship = ships[index]
    if (!ship) return { status: '未遭遇' }
    const broken = breaks.find((e) => e.ship === ship.id)
    if (!broken) return { status: '未拆核' }
    const lift = broken.tick
    const volley = volleys.find((e) => e.tick === lift)!
    const info = { actual: shot(volley) }
    if (volley.locks === 4) return { ...info, status: '已四锁' }
    if (volley.cause !== 'lift' || volley.locks !== 3) return { ...info, status: '不适用' }

    const variant = createSim(replay.init)
    for (const [i, input] of inputs.entries()) {
      variant.step(i + 1 === lift ? { ...input, pointerDown: true, fire: null } : input)
      if (variant.snapshot.status !== 'playing') break
    }
    const end = variant.snapshot.result
    if (!end) return { ...info, status: '对照未结束' }
    const events: SimEvent[] = []
    variant.drainEvents(events)
    // 只查同一批锁。后续齐射或供能器消失后重新积累的四锁不算。
    const next = events.filter((e) => e.t === 'volley').find((e) => e.tick >= lift)
    const fourth = events
      .filter((e) => e.t === 'lockGained')
      .find((e) => e.tick >= lift && e.total === 4 && (!next || e.tick <= next.tick))
    const lostCore = events.some(
      (e) =>
        e.t === 'lockLost' &&
        e.target === broken.core &&
        e.tick >= lift &&
        e.tick < (fourth?.tick ?? Infinity),
    )
    const valid = fourth && !lostCore
    const actualNext = gained.find((e) => e.tick > lift)
    const lastGain = gained.filter((e) => e.tick <= lift).at(-1)!
    const hitDelta = end.hitsTaken - result.hitsTaken
    return {
      ...info,
      status: !valid ? '无机会' : hitDelta > 0 ? '有机会但不安全' : '有机会',
      heldTicks: lift - lastGain.tick,
      timeoutBudget: lastGain.tick + sim.tuning.holdTimeoutTicks - lift,
      fourth: valid
        ? {
            tick: fourth.tick,
            target: fourth.target,
            delay: fourth.tick - lift,
            sameNext: actualNext?.target === fourth.target && actualNext.tick === fourth.tick,
          }
        : null,
      nextVolley: next ? shot(next) : null,
      hitDelta,
      scoreDelta: end.score - result.score,
    }
  }
  return { first: encounter(0), second: encounter(1) }
}

if (process.argv[1]?.endsWith('fourlock.ts')) {
  const files = process.argv.slice(2)
  if (!files.length) throw Error('用法：npx tsx tools/sim/fourlock.ts <回放.json> […]')
  for (const file of files) {
    console.log(
      JSON.stringify({ file: basename(file), ...reviewLocks(JSON.parse(readFileSync(file, 'utf8'))) }),
    )
  }
}
