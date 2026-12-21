// Render the historical review sequences directly to FFmpeg, without a PNG staging directory.
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { startSession } from './session'
import type { Replay } from '../../src/contract'
import { runReplay } from '../../src/sim'
import { shooterBot } from '../sim/bots'
import { runBot } from '../sim/common'
import type { renderSeries } from './frame'

const sequences: Record<string, [string, number, number][]> = {
  breakup: [
    ['r7', 114, 233],
    ['shot', 800, 1279],
    ['r7', 2180, 2359],
  ],
  charge: [
    ['r7', 680, 859],
    ['r7', 2160, 2339],
    ['hold', 2220, 2399],
    ['pressure', 2880, 3059],
  ],
  sound: [
    ['r8', 2100, 2399],
    ['r8', 2760, 2939],
  ],
}
const files: Record<string, string> = {
  r7: 'tests/fixtures/replays/sf2-m0-3600-7.json',
  r8: 'tests/fixtures/replays/sf2-m0-3600-8.json',
  hold: 'tests/fixtures/replays/round-07/simulated-hold.json',
  pressure: 'public/replays/pressure.json',
}
const name = process.argv[2]
if (process.argv.length !== 3 || !Object.hasOwn(sequences, name))
  throw Error('Use art:clip -- breakup|charge|sound')

const { run, browser, base, close } = await startSession('clip-' + name, 'none')
const encoder = spawn(
  'ffmpeg',
  [
    '-v',
    'error',
    '-f',
    'image2pipe',
    '-framerate',
    '60',
    '-c:v',
    'png',
    '-i',
    'pipe:0',
    '-an',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '18',
    '-movflags',
    'frag_keyframe+empty_moov',
    '-f',
    'mp4',
    'pipe:1',
  ],
  { stdio: ['pipe', 'pipe', 'inherit'] },
)
const chunks: Buffer[] = []
encoder.stdout.on('data', (chunk: Buffer) => chunks.push(chunk))
let failure: Error | undefined
encoder.on('error', (e) => {
  failure = e
})
encoder.stdin.on('error', (e) => {
  failure = e
})
const done = new Promise((resolve) => encoder.once('close', resolve))
let passed = false
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  page.on('pageerror', (e) => {
    failure = e
  })
  let frames = 0
  await page.exposeFunction('saveArtFrame', async (_id: string, png: string) => {
    if (failure) throw failure
    const data = Buffer.from(png.split(',')[1], 'base64')
    await new Promise<void>((resolve, reject) => {
      encoder.stdin.write(data, (error) => (error ? reject(error) : resolve()))
    })
    frames++
  })
  await page.goto(base + 'tools/art/check.html?vfx=1&quality=medium')
  await page.waitForFunction(() => 'renderSeries' in window)
  const rows = []
  for (const [key, start, end] of sequences[name]) {
    const replay: Replay =
      key === 'shot'
        ? runBot(shooterBot(), { seed: 1, levelId: 'm0' }).replay
        : JSON.parse(readFileSync(files[key], 'utf8'))
    if (!runReplay(replay).ok) throw Error(key + ' replay mismatch')
    const ticks = Array.from({ length: end - start + 1 }, (_, i) => start + i)
    const result = await page.evaluate(
      (args) =>
        (window as Window & typeof globalThis & { renderSeries: typeof renderSeries }).renderSeries(args),
      { replay, ticks, depth: true, output: { name: key, mode: 'all' as const } },
    )
    rows.push(...result.map((row) => ({ key, ...row })))
    console.log(key, start, end, frames, 'frames encoded')
  }
  encoder.stdin.end()
  const code = await done
  if (failure) throw failure
  if (code !== 0 || !chunks.length || frames !== rows.length) throw Error('Incomplete FFmpeg output')
  run.write('preview.mp4', Buffer.concat(chunks))
  run.write('clip.json', JSON.stringify(rows))
  const flags = rows.filter((row) => row.errors.length)
  console.log(frames, 'frames,', flags.length, 'flagged')
  passed = !flags.length
  if (!passed) process.exitCode = 1
} finally {
  if (encoder.exitCode === null) encoder.kill()
  await close(passed)
}
