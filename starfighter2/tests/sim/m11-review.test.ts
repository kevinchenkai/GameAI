// M1.1 独立复核的回归（Claude Opus 5.6）。输入全部由代理现场生成，不依赖未入库的手机原始回放。
// 具体数字见 docs/design/review-m1-1.md，由 tools/sim/m11-review.ts 重算。
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { EntityId, SimEvent } from '../../src/contract'
import { BEAM_TICKS, previewSettings } from '../../src/engine/vfx'
import { lockHints } from '../../src/render/lockHints'
import { createOverlay } from '../../src/render/overlay'
import { CATALOG, createSim, jumpTo, runReplay, UPGRADES } from '../../src/sim'
import { LEVEL_M1, LEVEL_M1B } from '../../src/sim/data/levels'
import { CLUMSY, fingerprint, makePilot, variantLevel } from '../../tools/sim/m1-review'
import { firstSplit, FLAGSHIP_ENTRY, flagshipPilot, hintOf, PACES, record, SCRIPTS, traceHints, withPace, without } from '../../tools/sim/m11-review'

const script = (name: string) => record('m1b', flagshipPilot(SCRIPTS[name].steps, { aside: SCRIPTS[name].aside }))
const runs = Object.fromEntries(Object.keys(SCRIPTS).map((name) => [name, script(name)]))
const coreShots = (name: string) => runs[name].shots.filter((x) => x.core !== null)

/** 逐 tick 重放，记录旗舰的子弹数与事件。 */
function trace(name: string) {
  const ticks: Array<{ tick: number; events: SimEvent[]; owned: number; cores: number; hp: number | null; lockHp: number | null }> = []
  let ship: EntityId = 0
  const check = runReplay(runs[name].replay, {
    onStep(sim) {
      const s = sim.snapshot, events: SimEvent[] = []
      sim.drainEvents(events)
      const core = s.entities.find((e) => e.flagship)
      if (core) ship = core.parent
      if (s.tick < FLAGSHIP_ENTRY) return
      ticks.push({
        tick: s.tick, events, owned: s.entities.filter((e) => e.kind === 'bullet' && e.owner === ship).length,
        cores: s.coresBroken, hp: core?.hp ?? null, lockHp: core?.lockHp ?? null,
      })
    },
  })
  expect(check).toMatchObject({ ok: true, warnings: [] })
  return { ticks, ship }
}

describe('A 与 B 的隔离', () => {
  it('B 只改旗舰核心血量，与上一轮的内存对照组 B 完全相同', () => {
    expect(LEVEL_M1B.length).toBe(LEVEL_M1.length)
    expect(LEVEL_M1B.spawns).toEqual(variantLevel('B', LEVEL_M1).spawns)
    expect(LEVEL_M1B.spawns.filter((x, i) => JSON.stringify(x) !== JSON.stringify(LEVEL_M1.spawns[i]))).toHaveLength(1)
  })

  it.each(['snap', 'hold'] as const)('%s：同一输入在旗舰入场前逐秒一致，旗舰入场那一刻起分开', (style) => {
    const a = record('m1', makePilot({ style }).act)
    const inputs = runReplay(a.replay).inputs
    const b = record('m1b', inputs)
    expect(firstSplit(a.replay, b.replay)).toBe(FLAGSHIP_ENTRY)
    expect(a.upgrades).toEqual(b.upgrades)
    expect([a.replay.sim, b.replay.sim]).toEqual(['0.4.1', '0.5.0'])
  })

  it('A 的回放直接改标成 B 会被拒绝，重新录制才成立', () => {
    const a = record('m1', makePilot({ style: 'hold' }).act).replay
    const forged = runReplay({ ...a, init: { ...a.init, levelId: 'm1b' } })
    expect(forged.ok).toBe(false)
    expect(forged.warnings.join()).toContain('sim')
    expect(forged.mismatches[0].tick).toBe(FLAGSHIP_ENTRY)
    expect(runReplay(record('m1b', runReplay(a).inputs).replay)).toMatchObject({ ok: true, warnings: [] })
  })
})

describe('B 旗舰核心', () => {
  it.each(Object.keys(SCRIPTS))('%s：未拆核的齐射只扣血，拆核才停火清弹', (name) => {
    const { ticks, ship } = trace(name)
    for (const [i, t] of ticks.entries()) {
      const hit = t.events.find((e) => e.t === 'damage' && e.by === 'lock' && t.events.some((v) => v.t === 'volley' && v.hits.some((h) => h.id === e.id && h.kind === 'core')))
      if (!hit || hit.t !== 'damage') continue
      const before = ticks[i - 1]
      const ours = t.events.filter((e) => (e.t === 'kill' && e.id === ship) || e.t === 'coreBreak' || (e.t === 'cancel' && e.owner === ship))
      const fired = t.events.filter((e) => e.t === 'enemyFire' && e.id === ship)
      if (hit.hp > 0) {
        expect(ours).toEqual([])
        expect(t).toMatchObject({ cores: before.cores, hp: before.hp! - hit.amount, lockHp: 8 })
        // 子弹只会因离屏减少，不会被清掉；同 tick 到点的那轮照常打出。
        expect(t.events.filter((e) => e.t === 'despawn' && e.reason === 'cancelled')).toEqual([])
      } else {
        expect(ours.map((e) => e.t)).toEqual(before.owned ? ['coreBreak', 'kill', 'cancel'] : ['coreBreak', 'kill'])
        expect(t.owned).toBe(0)
        expect(fired).toEqual([])
        expect(ticks.slice(i).some((x) => x.events.some((e) => e.t === 'enemyFire' && e.id === ship))).toBe(false)
      }
    }
  })

  it('各种拆法的锁数与剩余血量：可叠锁数不超过当前血量', () => {
    const left = (name: string) => coreShots(name).map((x) => [x.locks, x.core])
    expect(left('4+4 立即放')).toEqual([[4, 4], [4, 0]])
    expect(left('3+4+1')).toEqual([[3, 5], [4, 1], [1, 0]])
    expect(left('4+3+1')).toEqual([[4, 4], [3, 1], [1, 0]])
    expect(left('3+3+2')).toEqual([[3, 5], [3, 2], [2, 0]])
    expect(left('1×8').map((x) => x[1])).toEqual([7, 6, 5, 4, 3, 2, 1, 0])
  })

  it('满锁与持锁超时都会自动放，效果与手动相同', () => {
    expect(coreShots('4+4 满锁超时').map((x) => [x.cause, x.core])).toEqual([['full', 4], ['full', 0]])
    expect(coreShots('3 锁超时 + 4')[0]).toMatchObject({ cause: 'timeout', locks: 3, core: 5, score: 0 })
  })

  it('拆核倍率只看最后一次齐射，凑满四锁收尾得分更高', () => {
    const last = (name: string) => { const x = coreShots(name).at(-1)!; return x.score - x.cancels * 10 }
    expect(last('4+4 立即放')).toBe(200 + 300 * 4)
    expect(last('3+4+1')).toBe(200 + 300)
  })

  it('恰在旗舰开火的 tick 放锁：没拆掉照常开火，拆掉则不开火', () => {
    const first = runs['首轮 4 锁恰在开火 tick']
    const [open] = first.shots.filter((x) => x.core !== null)
    expect(open.core).toBe(4)
    expect(first.fans).toContain(open.tick)
    // 同一段输入不放这一轮，旗舰就会在该 tick 开火；放了则拆核在先，一发都不打出。
    const second = runs['次轮 4 锁恰在开火 tick']
    const end = second.shots.filter((x) => x.core !== null).at(-1)!
    const { inputs } = runReplay(second.replay)
    expect(end.core).toBe(0)
    expect(record('m1b', without(inputs, [end.tick])).fans).toContain(end.tick)
    expect(second.fans).not.toContain(end.tick)
    const ship = jumpTo(second.replay, end.tick - 1).sim.snapshot.entities.find((e) => e.flagship)!.parent
    expect(jumpTo(second.replay, end.tick).sim.snapshot.entities.some((e) => e.owner === ship || e.id === ship)).toBe(false)
  })

  it('核心受损后可以改用主炮击毁，或让旗舰撤离；都不算拆核', () => {
    const shot = runs['只放 3 锁，之后主炮'], away = runs['只放 3 锁，然后绕开']
    expect(shot.by).toBe('shot')
    expect(away.by).toBe('escaped')
    const cores = (r: typeof shot) => r.replay.final.stats!.coresBroken
    expect(cores(shot)).toBe(cores(away))
    expect(cores(runs['3+4+1'])).toBe(cores(shot) + 1)
  })

  it.each(['3+4+1', '4+4 满锁超时'])('%s：在受损前后与持锁途中跳转，受损状态可恢复，续录结果不变', (name) => {
    const { replay } = runs[name], { inputs } = runReplay(replay)
    const [one, two] = coreShots(name)
    for (const tick of [one.tick - 1, one.tick, one.tick + 1, two.tick - 1, two.tick]) {
      const { sim, recorder } = jumpTo(replay, tick)
      const core = sim.snapshot.entities.find((e) => e.flagship)
      if (tick >= one.tick && tick < two.tick) expect(core).toMatchObject({ hp: one.core, lockHp: 8, coreHit: { tick: one.tick, amount: one.locks } })
      for (const input of inputs.slice(tick)) recorder.step(sim, input)
      expect(recorder.finish(sim).final).toEqual(replay.final)
    }
  })

  it('每艘炮舰独占战场：不打也不会有两艘同屏，只有最后一艘带旗舰标记', () => {
    const idle = record('m1b', () => ({ dragDx: 0, dragDy: 0, axisX: 0, axisY: 0, pointerDown: false, fire: null }), 999)
    let most = 0
    const flagged = new Set<EntityId>()
    runReplay(idle.replay, {
      onStep(sim) {
        most = Math.max(most, sim.snapshot.entities.filter((e) => e.kind === 'gunship').length)
        for (const e of sim.snapshot.entities) if (e.flagship) flagged.add(e.id)
      },
    })
    expect(most).toBe(1)
    expect(flagged.size).toBe(1)
  })
})

describe('升级对照只在内存里', () => {
  it('跑完或抛错后还原，且对照表确实改变了升级时刻', () => {
    const table = JSON.stringify(UPGRADES), before = fingerprint('m1b')
    const act = () => makePilot({ style: 'hold' }).act
    expect(PACES.now).toEqual(UPGRADES.map(({ earliest, guaranteed, kills }) => ({ earliest, guaranteed, kills })))
    expect(withPace('soft', () => record('m1b', act()).upgrades)).not.toEqual(record('m1b', act()).upgrades)
    expect(() => withPace('pace', () => { throw Error('stop') })).toThrow('stop')
    expect(JSON.stringify(UPGRADES)).toBe(table)
    expect(fingerprint('m1b')).toBe(before)
  })
})

describe('提示', () => {
  const holds = [makePilot({ style: 'hold' }), makePilot({ style: 'hold', ...CLUMSY, seed: 3 })].map((p) => record('m1b', p.act, 99))

  it('合击增分等于实际四锁结算减去分别击毁的倍率分，且目标始终来得及锁满', () => {
    let checked = 0
    for (const run of holds) {
      const list = traceHints(run.replay)
      expect(list.filter((h) => h.gain > 0 && !h.reachable)).toEqual([])
      for (const v of run.shots.filter((x) => x.locks === 4 && x.kills === 2)) {
        // 分别击毁的倍率分 = 基础分 × 各自锁数；拆核奖与碎晶两种做法都有，先扣掉。
        const apart = v.on.split(' ').reduce((n, t) => {
          const kind = t.slice(0, -1) as 'core' | 'turret' | 'mine'
          return n + CATALOG.kinds[kind === 'core' ? 'gunship' : kind].score * Number(t.slice(-1))
        }, 0)
        const premium = v.score - (v.on.includes('core') ? 200 : 0) - v.cancels * 10 - apart
        const shown = list.slice(0, v.tick - 1).filter((h) => h.gain > 0).at(-1)
        expect(shown?.gain).toBe(premium)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(8)
  })

  it('有舰弹可清时，合击收益与补锁引导同时消失', () => {
    const clear = holds.flatMap((run) => traceHints(run.replay)).filter((h) => h.clearNow)
    expect(clear.length).toBeGreaterThan(0)
    expect(clear.filter((h) => h.gain || h.guide >= 0)).toEqual([])
  })

  it('在合击、清弹、旗舰受损各阶段跳转，走一 tick 后提示与连续飞行相同', () => {
    for (const { replay } of [holds[1], runs['3+4+1']]) {
      const list = traceHints(replay), { inputs } = runReplay(replay)
      const pick = [(h: typeof list[number]) => h.gain > 0, (h: typeof list[number]) => h.clearNow, (h: typeof list[number]) => !!h.prompt?.startsWith('命中')]
      for (const want of pick) {
        const at = list.findIndex(want) + 1
        if (!at) continue
        const { sim } = jumpTo(replay, at), hints = lockHints(previewSettings(''))
        sim.step(inputs[at])
        hints.advance(sim.snapshot)
        expect(hintOf(sim.snapshot, hints)).toEqual(list[at])
      }
    }
  })

  it('主炮击毁与撤离后，旗舰提示和引导立即清空', () => {
    for (const name of ['只放 3 锁，之后主炮', '只放 3 锁，然后绕开']) {
      const after = traceHints(runs[name].replay).filter((h) => h.tick >= runs[name].end)
      expect(after.length).toBeGreaterThan(0)
      expect(after.every((h) => h.prompt === null)).toBe(true)
    }
  })
})

describe('裂纹的实际绘制', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('首次命中前没有裂纹；再次命中后旧裂纹保留到光束抵达，那一 tick 才换成新裂纹', () => {
    const noop = () => {}
    let strokes = 0
    const state: Record<string, unknown> = {
      createRadialGradient: () => ({ addColorStop: noop }), measureText: (t: string) => ({ width: t.length * 9 }),
      stroke: () => { if (state.strokeStyle === '#351943') strokes++ },
    }
    const context = new Proxy(state, { get: (t, k) => Reflect.get(t, k) ?? noop })
    const canvas = { clientWidth: 480, clientHeight: 720, getContext: () => context } as unknown as HTMLCanvasElement
    vi.stubGlobal('document', { createElement: () => canvas })
    vi.stubGlobal('ResizeObserver', class { observe() {} })
    vi.stubGlobal('devicePixelRatio', 1)
    const { replay } = runs['3+4+1'], [one, two] = coreShots('3+4+1')
    const marks = new Set<string>(), overlay = createOverlay(canvas, (signal) => marks.add(signal))
    const sim = createSim(replay.init), seen = new Map<number, { strokes: number; impact: boolean }>()
    for (const input of runReplay(replay).inputs) {
      const events: SimEvent[] = []
      sim.step(input)
      sim.drainEvents(events)
      overlay.advance(sim.snapshot, events)
      if (sim.snapshot.tick < FLAGSHIP_ENTRY) continue
      strokes = 0
      marks.clear()
      overlay.draw(sim.snapshot, sim.tuning, 1, false, true)
      seen.set(sim.snapshot.tick, { strokes, impact: marks.has('crackImpact') })
      if (sim.snapshot.tick > two.tick + BEAM_TICKS + 2) break
    }
    const lines = (t: number) => seen.get(t)!.strokes
    const side = lines(one.tick + BEAM_TICKS)
    expect(side).toBeGreaterThan(0)
    for (let i = -1; i < BEAM_TICKS; i++) {
      expect(lines(one.tick + i)).toBe(0) // 首次命中：光束还在飞，核心完好
      expect(lines(two.tick + i)).toBe(side) // 再次命中：旧裂纹（单侧）仍在
    }
    expect(lines(two.tick + BEAM_TICKS)).toBe(side * 2) // 剩 1 血：两侧都裂
    expect([...seen].filter(([, x]) => x.impact).map(([t]) => t)).toEqual([one.tick + BEAM_TICKS, two.tick + BEAM_TICKS])
  })
})
