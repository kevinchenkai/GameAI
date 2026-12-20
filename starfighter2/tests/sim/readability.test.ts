import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Replay } from '../../src/contract'
import { BOTS } from '../../tools/sim/bots'
import { runBot } from '../../tools/sim/common'
import { analyzeReadability } from '../../tools/sim/readability'

const load = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Replay
const HUMAN = ['', '-2', '-3', '-4', '-5'].map(s => `tests/fixtures/replays/sf2-m0-3600${s}.json`)
const haveHuman = HUMAN.every(f => existsSync(f))

describe('只读可读性分析', () => {
  it('机器人回放：统计自洽，空心期“全程在圈”是“曾进圈”的子集', () => {
    const { replay, events } = runBot(BOTS.locker(), { seed: 1, levelId: 'm0' })
    const r = analyzeReadability(replay, 'locker')
    expect(r.ok).toBe(true)
    const flakSpawns = events.filter(e => e.t === 'spawn' && e.kind === 'flak').length
    expect(r.flakSummary.total).toBe(flakSpawns)
    expect(r.flakSummary.allInReticle).toBeLessThanOrEqual(r.flakSummary.everInReticle)
    for (const f of r.flak) {
      expect(f.hollowInReticleTicks).toBeLessThanOrEqual(f.hollowTicks)
      expect(f.allInReticle).toBe(f.hollowTicks > 0 && f.hollowInReticleTicks === f.hollowTicks)
    }
    const byCause = Object.values(r.volleySummary.byCause).reduce((a, b) => a + b, 0)
    expect(byCause).toBe(r.volleySummary.total)
    expect(r.stats?.hitsTaken).toBe(r.hits.length)
  })

  it.skipIf(!haveHuman)('五轮真人回放：与第四、五轮复盘的口径一致', () => {
    const reports = HUMAN.map(f => analyzeReadability(load(f), f))
    const sum = (k: 'total' | 'everInReticle' | 'allInReticle') => reports.reduce((a, r) => a + r.flakSummary[k], 0)
    expect([sum('total'), sum('everInReticle'), sum('allInReticle')]).toEqual([63, 28, 3])
    // 未致死齐射：只把这次抬指后移 k tick 即可二锁击毁
    const shorts = reports.map(r => r.volleys.flatMap(v => v.survivors.map(s => [v.tick, s.ticksShort])))
    expect(shorts).toEqual([[], [[3497, 4]], [[3247, 3]], [[2843, 1], [3583, 3]], [[2847, 1]]])
    expect(reports.map(r => r.stats?.hitsTaken)).toEqual([0, 1, 0, 0, 0])
  })

  it('机器人回放：锁定玩法统计自洽', () => {
    const { replay, events } = runBot(BOTS['locker-greedy'](), { seed: 1, levelId: 'm0' })
    const lp = analyzeReadability(replay, 'greedy').lockPlay
    const volleys = events.filter(e => e.t === 'volley')
    expect(lp.summary.volleys).toBe(volleys.length)
    expect(lp.summary.fourLock).toBe(volleys.filter(v => v.t === 'volley' && v.locks === 4).length)
    expect(lp.summary.fourLock).toBeGreaterThan(0)
    expect(lp.coreBreaks.length).toBe(events.filter(e => e.t === 'coreBreak').length)
    for (const v of lp.volleys) {
      expect(v.outsideAtRelease).toBeLessThanOrEqual(v.targets)
      if (v.full) expect(v.candidateAtRelease).toBeNull()
    }
  })

  const SEVEN = [...HUMAN, 'tests/fixtures/replays/sf2-m0-3600-6.json', 'tests/fixtures/replays/sf2-m0-3600-7.json']
  it.skipIf(!SEVEN.every(f => existsSync(f)))('七轮真人回放：锁定玩法口径与第七轮复盘一致', () => {
    const reports = SEVEN.map(f => analyzeReadability(load(f), f))
    const sum = (f: (r: (typeof reports)[number]) => number) => reports.reduce((a, r) => a + f(r), 0)
    expect(sum(r => r.lockPlay.summary.volleys)).toBe(97)
    expect(sum(r => r.lockPlay.summary.allInsideAtRelease)).toBe(90)
    expect(sum(r => r.lockPlay.summary.fourLock)).toBe(0)
    expect([sum(r => r.flakSummary.total), sum(r => r.flakSummary.everInReticle), sum(r => r.flakSummary.allInReticle), sum(r => r.flakSummary.orphan)])
      .toEqual([86, 38, 4, 12])
    // 蓄能期间拆核：第二轮第二舰、第六轮两舰、第七轮首舰
    expect(reports.map(r => r.lockPlay.coreBreaks.map(c => c.prevFireIn))).toEqual([
      [99, 117], [129, 10], [120, 121], [119, 135], [39, 139], [14, 8], [2, 125],
    ])
    // 第七轮第二舰：三锁时候选距准星约 200 px，抬指时约 182 px
    const v = reports[6].lockPlay.volleys.find(x => x.tick === 2251)!
    expect([Math.round(v.candidateAtLastLock!), Math.round(v.candidateAtRelease!), v.shipFires]).toEqual([200, 182, 1])
  })

  const R8 = 'tests/fixtures/replays/sf2-m0-3600-8.json'
  const R8_SIMS = ['simulated-lift-2327', 'simulated-hold', 'simulated-at-four'].map(n => `tests/fixtures/replays/round-08/${n}.json`)
  it.skipIf(![...SEVEN, R8, ...R8_SIMS].every(f => existsSync(f)))('第八轮：八轮累计口径，真人与三份模拟副本分开统计', () => {
    const reports = [...SEVEN, R8].map(f => analyzeReadability(load(f), f))
    const sum = (f: (r: (typeof reports)[number]) => number) => reports.reduce((a, r) => a + f(r), 0)
    expect([sum(r => r.lockPlay.summary.volleys), sum(r => r.lockPlay.summary.allInsideAtRelease), sum(r => r.lockPlay.summary.fourLock)])
      .toEqual([110, 102, 0])
    expect([sum(r => r.flakSummary.total), sum(r => r.flakSummary.everInReticle), sum(r => r.flakSummary.allInReticle), sum(r => r.flakSummary.orphan)])
      .toEqual([97, 42, 5, 14])
    const r8 = reports[7]
    expect([r8.stats?.score, r8.lockPlay.summary.volleys, r8.lockPlay.summary.meanMult]).toEqual([8050, 13, 2])
    expect(r8.lockPlay.coreBreaks.map(c => [c.tick, c.prevFireIn])).toEqual([[706, 44], [2234, 142]])
    // 第二舰：2218 三锁，2231 开火，2234 抬指；候选约 234 / 215 px
    const v = r8.lockPlay.volleys.find(x => x.tick === 2234)!
    expect([v.sinceLastLock, Math.round(v.candidateAtLastLock!), Math.round(v.candidateAtRelease!), v.shipFires]).toEqual([16, 234, 215, 1])

    // 模拟副本：只改抬指，不计入真人统计
    const sims = R8_SIMS.map(f => analyzeReadability(load(f), f))
    expect(sims.map(r => [r.stats?.score, r.lockPlay.summary.fourLock, r.stats?.hitsTaken])).toEqual([[8150, 0, 0], [8490, 1, 0], [8500, 1, 0]])
    expect(sims.map(r => r.lockPlay.coreBreaks[1].tick)).toEqual([2234, 2326, 2293])
  })
})
