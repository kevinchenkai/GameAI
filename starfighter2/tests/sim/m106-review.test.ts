// M1 第六轮复核的固定用例，不依赖本地真机回放。
import { BoxGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial } from 'three'
import { WebGLAttributes } from 'three/src/renderers/webgl/WebGLAttributes.js'
import { describe, expect, it } from 'vitest'
import { IDLE_INPUT, type InputIntent } from '../../src/contract'
import { FrameMeter } from '../../src/engine/frames'
import { uploadInstances } from '../../src/render/instances'
import { missed, moveFire, p95Rank, play, recovery, span, tally } from '../../tools/sim/m106-review'

const HZ60 = 1000 / 60
const burst = (p: ReturnType<typeof play>) => p.meter.report().gunshipBursts[0]
const own = (p: ReturnType<typeof play>) => p.meter.report().transitions.find(t => t.kind === 'gunship')!

describe('采样口径', () => {
  it('窗口样本 21–39 个时 p95Ms 就是第二大的间隔', () => {
    for (let n = 21; n < 40; n++) expect(p95Rank(n)).toBe(2)
    expect(p95Rank(45)).toBe(3)
  })

  it('击毁帧绘制变慢时，长间隔记在击毁 tick，当帧值与窗口峰值相同', () => {
    const p = play(300, tick => (tick === 200 ? 32 : HZ60), [200])
    expect(own(p)).toMatchObject({ tick: 200, intervalMs: 32 })
    expect(burst(p)).toMatchObject({ killTick: 200, peakTick: 200, maxMs: 32 })
  })

  it('只看峰值会漏掉第二次长帧，第二大的值能看出来', () => {
    const p = play(300, tick => (tick === 200 ? 32 : tick === 214 || tick === 215 ? 30 : HZ60), [200])
    expect(burst(p)).toMatchObject({ peakTick: 200, maxMs: 32 })
    expect(burst(p).sample!.p95Ms).toBe(30)
  })

  it('同一帧推进两个 tick 时，画面 tick 最多比击毁晚 1，当帧间隔仍取对', () => {
    // 先让第 199 tick 的画面停留两拍，下一次回调同时推进 200 和 201。
    const p = play(300, tick => (tick === 199 ? 2 * HZ60 : tick === 201 ? 28 : HZ60), [200])
    expect(p.steps).toContain(2)
    expect(p.shown).not.toContain(200)
    expect(own(p)).toMatchObject({ tick: 200, intervalMs: 28 })
    // 前一帧的停顿归 199，击毁帧归 201。
    expect(burst(p).peakTick).toBe(199)
  })

  it('高刷屏同一 tick 会记两次，当帧值取第一次，窗口峰值可能来自第二次', () => {
    let repeats = 0
    const p = play(800, tick => (tick === 200 && ++repeats === 2 ? 30 : 1000 / 120), [200])
    expect(p.shown.filter(t => t === 200).length).toBeGreaterThan(1)
    expect(own(p).intervalMs).toBeCloseTo(8.33, 1)
    expect(burst(p)).toMatchObject({ peakTick: 200, maxMs: 30 })
  })

  it('晚到后马上补上的间隔不算净缺帧，连续晚到才算', () => {
    const late = play(300, tick => (tick === 214 ? 30 : tick === 215 ? 2 * HZ60 - 30 : HZ60), [200])
    expect(burst(late).maxMs).toBe(30)
    expect(Math.abs(missed(burst(late).sample!))).toBeLessThan(0.1)
    const lost = play(300, tick => (tick === 214 ? 2 * HZ60 : HZ60), [200])
    expect(missed(burst(lost).sample!)).toBeCloseTo(1, 1)
    expect(span({ count: 30, fps: 60 })).toBe(500)
  })
})

describe('逐帧 details', () => {
  it('首条是击毁后第一次绘制的画面，间隔与 transition 相同', () => {
    const p = play(300, tick => (tick === 200 ? 32 : HZ60), [200])
    const list = p.meter.report().details
    expect(list[0]).toMatchObject({ tick: 200, intervalMs: 32 })
    expect(list.at(-1)!.tick).toBe(230)
  })

  it('击毁 tick 被跳过时，首条的 tick 是 T+1，间隔仍与 transition 相同', () => {
    const p = play(300, tick => (tick === 199 ? 2 * HZ60 : tick === 201 ? 28 : HZ60), [200])
    expect(p.meter.report().details[0]).toMatchObject({ tick: 201, intervalMs: 28 })
    expect(own(p).intervalMs).toBe(28)
  })

  it('暂停前最后一帧没有间隔，暂停时长不进任何统计', () => {
    const m = new FrameMeter()
    m.record(1000, 199, 1)
    m.observe([{ t: 'kill', tick: 200, x: 0, y: 0, id: 1, kind: 'gunship', by: 'lock', score: 0, mult: 3 }])
    m.submitted(200, 1, 0, 0, 0, 0)
    m.interrupt()
    m.record(9000, 200, 1)
    m.submitted(200, 1, 0, 0, 0, 0)
    m.record(9017, 200, 1)
    const r = m.report()
    expect(r.transitions[0].intervalMs).toBeNull()
    expect(r.details.map(d => d.intervalMs)).toEqual([null, 17])
    expect(r.all!.count).toBe(1)
    expect(r.longest).toEqual({ tick: 200, ms: 17 })
  })
})

describe('实例缓冲局部上传', () => {
  // 用 three 自己的上传代码，假 GL 只负责保存每个缓冲的内容。
  function gpu() {
    const store = new Map<object, Float32Array>(), log = { full: 0, bytes: 0 }
    let bound: object = {}
    const gl = {
      ARRAY_BUFFER: 1, FLOAT: 2,
      createBuffer: () => ({}),
      bindBuffer: (_: number, b: object) => { bound = b },
      bufferData: (_: number, a: Float32Array) => { store.set(bound, a.slice()); log.full++; log.bytes = a.byteLength },
      bufferSubData: (_: number, offset: number, a: Float32Array, start = 0, length = a.length - start) => {
        store.get(bound)!.set(a.subarray(start, start + length), offset / 4)
        log.bytes = length * 4
      },
    }
    const attributes = new WebGLAttributes(gl as unknown as WebGLRenderingContext)
    return { log, attributes, read: (a: InstancedBufferAttribute) => store.get((attributes.get(a) as unknown as { buffer: object }).buffer)! }
  }
  function batch(capacity: number) {
    const mesh = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), capacity)
    const style = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
    const fill = (count: number, seed: number) => {
      mesh.count = count
      for (let i = 0; i < count; i++) {
        mesh.setMatrixAt(i, new Matrix4().makeTranslation(seed, i, 0))
        style.setXYZW(i, seed, i, 0, 1)
      }
      if (count) uploadInstances(mesh, style)
    }
    return { mesh, style, fill }
  }

  it('首传、缩容、扩容、清空后再出现、漏渲染时，被绘制的实例都与 CPU 一致', () => {
    const { attributes, read } = gpu(), { mesh, style, fill } = batch(400)
    const counts = [12, 3, 80, 0, 1, 400, 7, 200]
    counts.forEach((count, frame) => {
      fill(count, frame + 1)
      if (!count || frame === 5) return // 不可见，或该帧没有渲染
      for (const a of [mesh.instanceMatrix, style]) {
        attributes.update(a, 1)
        const n = count * a.itemSize
        expect(Array.from(read(a).subarray(0, n))).toEqual(Array.from(a.array.slice(0, n)))
      }
    })
  })

  it('首次整块分配，之后只传存活实例', () => {
    const { attributes, log } = gpu(), { mesh, fill } = batch(400)
    fill(12, 1)
    attributes.update(mesh.instanceMatrix, 1)
    expect(log).toEqual({ full: 1, bytes: 400 * 64 })
    fill(20, 2)
    attributes.update(mesh.instanceMatrix, 1)
    expect(log).toEqual({ full: 1, bytes: 20 * 64 })
  })
})

describe('自动画质', () => {
  it('触发降档的长间隔使同一帧推进两个 tick，低档首帧因此晚一个 tick', () => {
    const p = play(400, tick => (tick >= 200 && tick % 4 === 0 && tick < 240 ? 2 * HZ60 : HZ60))
    const change = p.quality.changes[0]
    expect(change).toMatchObject({ from: 1, to: 0, slowFrames: 7 })
    expect(p.shown[p.shown.indexOf(change.tick) + 1]).toBe(change.tick + 2)
  })

  it('降档后全程平稳时约 12 秒恢复，后续长帧会把恢复推迟', () => {
    const clean = recovery(4790, () => HZ60)
    expect(clean).toBeGreaterThanOrEqual(5508)
    expect(clean).toBeLessThanOrEqual(5511)
    // 七次长帧落在 t4847–4965，窗口到 t4966 才不再超标，之后 10 秒升档。
    const slow = new Set([4847, 4860, 4872, 4890, 4910, 4930, 4965])
    const late = recovery(4790, t => (slow.has(t) ? 30 : HZ60))
    expect(Math.abs(late - 5566)).toBeLessThanOrEqual(2)
  })

  it('锁定档位后同样的长帧不会换档', () => {
    const p = play(400, tick => (tick % 4 === 0 ? 2 * HZ60 : HZ60), [], 1)
    expect(p.quality.changes).toHaveLength(0)
    expect(p.quality.tier).toBe(1)
  })
})

describe('得分与改动输入', () => {
  it('分项之和等于总分', () => {
    const t = tally('m1b', Array.from({ length: 2400 }, () => IDLE_INPUT))
    expect(Object.values(t.parts).reduce((a, b) => a + b, 0)).toBe(t.score)
    expect(t.score).toBeGreaterThan(0)
  })

  it('挪动发射只改两个 tick', () => {
    const inputs: InputIntent[] = Array.from({ length: 10 }, (_, i) => ({ ...IDLE_INPUT, dragDx: i, fire: i === 3 ? 'lift' : null }))
    const out = moveFire(inputs, 4, 8)
    expect(out.map(x => x.fire)).toEqual([null, null, null, null, null, null, null, 'lift', null, null])
    expect(out.map(x => x.dragDx)).toEqual(inputs.map(x => x.dragDx))
    expect(moveFire(inputs, 4, 4)[3].fire).toBe('lift')
  })
})
