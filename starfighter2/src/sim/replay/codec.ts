import type { InputIntent, ManualFire } from '../../contract'
import { normalizeInput } from '../input'

// 编码格式 v1："v1:" + 以逗号分隔的游程，每段 "count.dx.dy.flags"，四个字段都是 base36 整数。
// flags = (axisX+1) | (axisY+1)<<2 | pointerDown<<4 | fire<<5，fire：0 无，1 lift，2 mouse，3 key。

const FIRE_CODES: Array<ManualFire | null> = [null, 'lift', 'mouse', 'key']

function flagsOf(i: InputIntent) {
  return (i.axisX + 1) | ((i.axisY + 1) << 2) | ((i.pointerDown ? 1 : 0) << 4) | (FIRE_CODES.indexOf(i.fire) << 5)
}

export function encodeInputs(inputs: readonly InputIntent[]): string {
  const runs: string[] = []
  let count = 0, dx = 0, dy = 0, flags = -1
  const flush = () => {
    if (count > 0) runs.push(`${count.toString(36)}.${dx.toString(36)}.${dy.toString(36)}.${flags.toString(36)}`)
  }
  for (const raw of inputs) {
    const i = normalizeInput(raw)
    const f = flagsOf(i)
    if (count > 0 && i.dragDx === dx && i.dragDy === dy && f === flags) {
      count++
      continue
    }
    flush()
    count = 1
    dx = i.dragDx
    dy = i.dragDy
    flags = f
  }
  flush()
  return 'v1:' + runs.join(',')
}

const RUN = /^[0-9a-z]+\.-?[0-9a-z]+\.-?[0-9a-z]+\.[0-9a-z]+$/

/** 只统计游程总长、不展开，用于解码前的长度校验。格式错误抛出异常。 */
export function countInputTicks(text: string, maxTicks = Infinity): number {
  if (!text.startsWith('v1:')) throw new Error('Unsupported input encoding')
  const body = text.slice(3)
  if (!body) return 0
  let total = 0
  for (const run of body.split(',')) {
    if (!RUN.test(run)) throw new Error(`Bad input run: ${run.slice(0, 40)}`)
    const [c, x, y, f] = run.split('.').map(v => parseInt(v, 36))
    if (!Number.isSafeInteger(c) || c <= 0) throw new Error(`Bad run length: ${run.slice(0, 40)}`)
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || f < 0 || f > 127) throw new Error(`Bad input run: ${run.slice(0, 40)}`)
    total += c
    if (total > maxTicks) throw new Error(`Input longer than ${maxTicks} ticks`)
  }
  return total
}

/** 解码游程。先校验总长不超过 maxTicks，再展开。 */
export function decodeInputs(text: string, maxTicks = Infinity): InputIntent[] {
  countInputTicks(text, maxTicks)
  const body = text.slice(3)
  const out: InputIntent[] = []
  if (!body) return out
  for (const run of body.split(',')) {
    const [c, x, y, f] = run.split('.').map(v => parseInt(v, 36))
    const input: InputIntent = normalizeInput({
      dragDx: x, dragDy: y,
      axisX: ((f & 3) - 1) as -1 | 0 | 1,
      axisY: (((f >> 2) & 3) - 1) as -1 | 0 | 1,
      pointerDown: ((f >> 4) & 1) === 1,
      fire: FIRE_CODES[(f >> 5) & 3],
    })
    for (let k = 0; k < c; k++) out.push(input)
  }
  return out
}
