import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Replay } from '../../src/contract'
import { BOTS } from '../../tools/sim/bots'
import { runBot } from '../../tools/sim/common'
import { censusUnits, DEFAULT_SET, INSTANCE_CAPACITY, readUnitsGlb, sizeReport, UNIT_KINDS } from '../../tools/sim/units'

const load = (f: string) => JSON.parse(readFileSync(f, 'utf8')) as Replay
const haveGlb = existsSync('src/assets/units-v1.glb')
const files = DEFAULT_SET.filter(f => existsSync(f))

describe.skipIf(!haveGlb)('M0.5 小型模型：模拟侧核对', () => {
  const glb = haveGlb ? readUnitsGlb() : null!

  it('GLB 包围盒与判定半径相称，快机接触判定超出侧边不到 2 px', () => {
    for (const s of sizeReport(glb)) {
      expect(s.hitOverShort).toBeLessThanOrEqual(1.25)
      if (s.kind === 'dart') expect(s.lateralGap!).toBeLessThan(2)
    }
  })

  it('全部回放：实例不超容量，无人机弹体在开火前机体位置 +(0,10) 生成，浮升弹空心期与炮台同心，供能器偏移固定', () => {
    const census = files.map(f => censusUnits(load(f), f, glb))
    census.push(censusUnits(runBot(BOTS.shooter(), { seed: 1, levelId: 'm0' }).replay, 'shooter', glb))
    for (const c of census) {
      expect(c.overCapacity).toEqual([])
      for (const k of UNIT_KINDS) expect(c.visible[k].value).toBeLessThanOrEqual(c.present[k].value)
      for (const m of c.muzzle) {
        expect(m.preDx).toBeCloseTo(0, 9)
        expect(m.preDy).toBeCloseTo(10, 9)
        expect(m.eventDy).toBeCloseTo(10, 9) // enemyFire 坐标是机体中心，不是枪口
        expect(m.renderErr).toBeLessThanOrEqual(4)
      }
      for (const f of c.flak) expect(Math.max(f.spawnErr, f.hollowMaxErr)).toBeLessThan(1e-9)
      for (const k of c.cores) {
        expect(k.offset.drift).toBeLessThan(1e-9)
        expect([[0, 44], [-80, 40]]).toContainEqual([Math.round(k.offset.dx), Math.round(k.offset.dy)])
      }
    }
    expect(Math.max(...census.flatMap(c => UNIT_KINDS.map(k => c.present[k].value))))
      .toBeLessThanOrEqual(INSTANCE_CAPACITY)
  })

  it.skipIf(!files.includes('public/replays/pressure.json') || !files.includes('public/replays/i1.json'))('同屏峰值：本批面数在 t294，含炮舰在 t600', () => {
    const p = censusUnits(load('public/replays/pressure.json'), 'pressure', glb)
    expect([p.present.drone.value, p.present.drone.tick, p.triangles.unitsPeak.value, p.triangles.unitsPeak.tick]).toEqual([10, 294, 6412, 294])
    expect([p.batchesPeak.value, p.present.dart.value, p.present.turret.value]).toEqual([4, 4, 3])
    // 首舰供能器：第一轮扇形弹后的遮挡窗口
    expect(p.cores[0].longestCover).toEqual({ ticks: 14, from: 1037 })
    expect(p.cores[1].coveredTicks).toBe(0)
    const i1 = censusUnits(load('public/replays/i1.json'), 'i1', glb)
    expect([i1.triangles.withGunship.value, i1.triangles.withGunship.tick]).toEqual([21502, 600])
  })
})
