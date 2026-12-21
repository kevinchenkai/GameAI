import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  appendFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { captureMode, cleanup, inventory, plan, startRun } from '../../tools/art/artifacts'

let base: string
beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'sf2-art-test-'))
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
  rmSync(base, { recursive: true, force: true })
})

test('capture is opt-in for full runs, with an independent sample limit', () => {
  expect(captureMode(['--full'])).toBe('sample')
  expect(captureMode(['--capture=all'])).toBe('all')
  expect(() => captureMode(['--capture', 'all'])).toThrow()
  expect(() => captureMode(['--capture=all', '--capture=none'])).toThrow()
  for (const mode of ['sample', 'none', 'all'] as const) {
    const run = startRun('test', mode, base)
    expect(() => run.write('../test.png', 'file')).toThrow()
    expect(() => run.write('raw.json', 'file')).toThrow()
    for (let i = 0; i < 67; i++) run.write(i + '.png', 'x')
    run.write('report.json', '[]')
    run.finish(true)
    expect(readdirSync(run.dir).filter((name) => name.endsWith('.png'))).toHaveLength(
      mode === 'all' ? 67 : mode === 'none' ? 0 : 64,
    )
  }
})

test('cleanup only unlinks intact, journalled files and never follows links or prunes running jobs', () => {
  const run = startRun('test', 'sample', base)
  const file = (name: string) => join(run.dir, name)
  run.write('frame.png', 'auto')
  run.write('edit.png', 'original')
  run.write('link.png', 'auto')
  run.write('report.json', '[]')
  cleanup(plan(inventory(base), true))
  expect(existsSync(file('frame.png'))).toBe(true)
  run.finish(false)
  writeFileSync(file('manual.png'), 'manual')
  unlinkSync(file('link.png'))
  symlinkSync(file('manual.png'), file('link.png'))
  symlinkSync(run.dir, join(base, 'sf2-1234567891234-shadow-ABC123'))
  const items = plan(inventory(base), true)
  expect(items).toHaveLength(1)
  expect(items[0].run.protected).toBe(2)
  expect(existsSync(file('report.json'))).toBe(true)
  appendFileSync(file('edit.png'), ' later')
  cleanup(items)
  expect(readFileSync(file('edit.png'), 'utf8')).toBe('original later')
  expect(readFileSync(file('link.png'), 'utf8')).toBe('manual')
  expect(existsSync(file('frame.png'))).toBe(false)
  expect(existsSync(file('report.json'))).toBe(false)
})

test('an untrusted or truncated manifest cannot redirect cleanup', () => {
  const run = startRun('test', 'sample', base)
  run.write('frame.png', 'auto')
  run.finish(true)
  const path = join(run.dir, 'manifest.jsonl')
  const original = readFileSync(path, 'utf8')
  for (const extra of ['{"name":"../test.png"}', '{']) {
    writeFileSync(path, original + extra)
    expect(inventory(base)).toHaveLength(0)
  }
  expect(existsSync(join(run.dir, 'frame.png'))).toBe(true)
})

test('automatically retain ten reports and three sets of failure images', () => {
  const clock = vi.spyOn(Date, 'now')
  for (let i = 0; i < 12; i++) {
    clock.mockReturnValue(1800000000000 + i)
    const run = startRun('test', 'sample', base)
    run.write('frame.png', 'auto')
    run.write('report.json', '[]')
    run.finish(false)
  }
  const runs = inventory(base)
  expect(runs).toHaveLength(10)
  expect(runs.filter((r) => r.images > 0)).toEqual(runs.slice(0, 3))
  expect(runs.every((r) => existsSync(join(r.dir, 'report.json')))).toBe(true)
})

test('only one full PNG set, expires after 48 hours without losing reports', () => {
  const now = Date.now()
  const clock = vi.spyOn(Date, 'now')
  for (let i = 0; i < 2; i++) {
    clock.mockReturnValue(now + i)
    const run = startRun('test', 'all', base)
    run.write('frame.png', 'auto')
    run.write('report.json', '[]')
    run.finish(true)
  }
  const runs = inventory(base)
  expect(runs.map((r) => r.images)).toEqual([4, 0])
  const items = plan(runs, false, now + 1 + 48 * 3600_000)
  expect(items[0].action).toBe('images')
  cleanup(items)
  expect(inventory(base).map((r) => r.images)).toEqual([0, 0])
  expect(inventory(base).every((r) => r.files[0].name === 'report.json')).toBe(true)
})

test('capacity limits and interrupted runs are accounted for independently', () => {
  const run = startRun('test', 'sample', base)
  run.finish(true)
  const [job] = inventory(base)
  const big = { ...job, bytes: 700 * 1024 ** 2, images: 699 * 1024 ** 2 }
  const full = { ...big, mode: 'all' as const, bytes: 2600 * 1024 ** 2, images: 2599 * 1024 ** 2 }
  expect(plan([big, big]).map((i) => i.action)).toEqual(['keep', 'images'])
  expect(plan([full, big]).map((i) => i.action)).toEqual(['keep', 'images'])
  expect(plan([{ ...job, status: 'interrupted' }])[0].action).toBe('remove')
})
