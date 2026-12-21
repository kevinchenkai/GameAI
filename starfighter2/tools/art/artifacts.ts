// Local, disposable art outputs only. Never adopt files from the old .checks tree.
import {
  appendFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { basename, join, resolve } from 'node:path'

const MiB = 1024 ** 2
const GiB = 1024 * MiB
const ttl = 48 * 3600_000
const cache =
  process.platform === 'darwin'
    ? join(homedir(), 'Library/Caches')
    : process.env.LOCALAPPDATA || process.env.XDG_CACHE_HOME || join(homedir(), '.cache')
export const root = resolve(process.env.SF2_ARTIFACT_DIR || join(cache, 'GameAI/starfighter2'), 'art-v1')
export type Capture = 'sample' | 'all' | 'none'
export function captureMode(args: string[]): Capture {
  const flags = args.filter((arg) => arg.startsWith('--capture'))
  if (!flags.length) return 'sample'
  if (flags.length === 1) {
    if (flags[0] === '--capture=sample') return 'sample'
    if (flags[0] === '--capture=none') return 'none'
    if (flags[0] === '--capture=all') return 'all'
  }
  throw Error('Use --capture=sample, --capture=none or --capture=all')
}

const journal = 'manifest.jsonl'
const allowed = /^(?:[a-zA-Z0-9_-]+\.png|(?:report|legacy|contrast|metrics|clip)\.json|preview\.mp4)$/
const runName = /^sf2-\d{13}-[a-zA-Z0-9_-]+-[a-zA-Z0-9]{6}$/
type Entry = { name: string; size: number; ino: number; mtimeMs: number }
type Status = 'passed' | 'failed' | 'active' | 'interrupted'
type Run = {
  dir: string
  started: number
  mode: Capture
  status: Status
  files: Entry[]
  manifest: Entry
  bytes: number
  images: number
  protected: number
}

function entry(dir: string, name: string): Entry | undefined {
  const s = lstatSync(join(dir, name), { throwIfNoEntry: false })
  if (!s?.isFile() || s.nlink !== 1) return
  return { name, size: s.size, ino: s.ino, mtimeMs: s.mtimeMs }
}
function matches(dir: string, file: Entry) {
  const actual = entry(dir, file.name)
  return actual && actual.size === file.size && actual.ino === file.ino && actual.mtimeMs === file.mtimeMs
}
function running(pid: number) {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return (e as NodeJS.ErrnoException).code !== 'ESRCH'
  }
}

function inspect(dir: string, id: string): Run | undefined {
  const manifest = entry(dir, journal)
  if (!manifest) return
  const [header, ...lines] = readFileSync(join(dir, journal), 'utf8').trimEnd().split('\n')
  const { format, run, started, mode, pid } = JSON.parse(header)
  if (
    format !== 'sf2-art-v1' ||
    run !== id ||
    !id.startsWith('sf2-' + started + '-') ||
    !Number.isSafeInteger(started) ||
    !Number.isSafeInteger(pid) ||
    pid <= 0 ||
    !['sample', 'none', 'all'].includes(mode)
  )
    return
  const result: Run = {
    dir,
    started,
    mode,
    status: running(pid) ? 'active' : 'interrupted',
    files: [],
    manifest,
    bytes: manifest.size,
    images: 0,
    protected: 0,
  }
  const remaining = new Set(readdirSync(dir))
  remaining.delete(journal)
  for (const line of lines) {
    const item = JSON.parse(line)
    if (item.status === 'passed' || item.status === 'failed') {
      result.status = item.status
      continue
    }
    if (
      typeof item.name !== 'string' ||
      !allowed.test(item.name) ||
      !Number.isSafeInteger(item.size) ||
      !Number.isFinite(item.ino) ||
      !Number.isFinite(item.mtimeMs)
    )
      return
    if (!remaining.has(item.name) || !matches(dir, item)) continue
    remaining.delete(item.name)
    result.files.push(item)
    result.bytes += item.size
    if (item.name.endsWith('.png')) result.images += item.size
  }
  result.protected = remaining.size
  return result
}

export function inventory(base = root): Run[] {
  const s = lstatSync(base, { throwIfNoEntry: false })
  if (!s) return []
  if (!s.isDirectory()) throw Error('Invalid artifact directory: ' + base)
  const runs: Run[] = []
  for (const item of readdirSync(base, { withFileTypes: true })) {
    if (!item.isDirectory() || !runName.test(item.name)) continue
    try {
      const run = inspect(join(base, item.name), item.name)
      if (run) runs.push(run)
      else console.warn('Skipped unrecognized run:', item.name)
    } catch {
      console.warn('Skipped unreadable or incomplete manifest:', item.name)
    }
  }
  return runs.sort((a, b) => b.started - a.started || b.dir.localeCompare(a.dir))
}

// Newest first. Reports survive screenshot expiry. Never charge running jobs against completed jobs.
export function plan(runs: Run[], all = false, now = Date.now()) {
  let reports = 0,
    failures = 0,
    full = 0,
    normal = 0,
    total = 0
  return runs.map((run) => {
    let action: 'keep' | 'images' | 'remove' = 'keep'
    let reason = ''
    if (run.status === 'active') return { run, action, reason, reclaim: 0 }
    if (all || run.status === 'interrupted' || ++reports > 10) {
      action = 'remove'
      reason = all ? 'all-generated' : run.status === 'interrupted' ? run.status : 'history'
    } else {
      const bulk = run.mode === 'all'
      const fits = (bytes: number) => total + bytes <= 3 * GiB && (bulk || normal + bytes <= GiB)
      if (bulk && run.images && (++full > 1 || now - run.started >= ttl)) reason = 'full capture expiry'
      else if (run.status === 'failed' && run.images && ++failures > 3) reason = 'failure history'
      else if (!fits(run.bytes)) reason = 'budget'
      if (reason && run.images) action = 'images'
      const bytes = run.bytes - (action === 'images' ? run.images : 0)
      if (!fits(bytes)) {
        action = 'remove'
        reason = 'budget'
      } else {
        total += bytes
        if (!bulk) normal += bytes
      }
    }
    const reclaim = action === 'remove' ? run.bytes : action === 'images' ? run.images : 0
    return { run, action, reason, reclaim }
  })
}

export function cleanup(items: ReturnType<typeof plan>) {
  for (const { run, action } of items) {
    if (action === 'keep' || run.status === 'active') continue
    try {
      const { dir } = run
      if (!lstatSync(dir, { throwIfNoEntry: false })?.isDirectory() || !matches(dir, run.manifest)) continue
      for (const file of run.files) {
        if (action === 'images' && !file.name.endsWith('.png')) continue
        if (matches(dir, file)) unlinkSync(join(dir, file.name))
      }
      // No recursive deletion. Leave manually added files and edited outputs alone.
      if (action === 'remove' && matches(dir, run.manifest)) {
        unlinkSync(join(dir, journal))
        if (!readdirSync(dir).length) rmdirSync(dir)
      }
    } catch (error) {
      // Another viewport may have completed the same sweep in parallel.
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
}

export function size(bytes: number) {
  return (bytes / MiB).toFixed(2) + ' MiB'
}

function autoClean(base: string) {
  const items = plan(inventory(base))
  const bytes = items.reduce((sum, item) => sum + item.reclaim, 0)
  if (!bytes) return
  cleanup(items)
  console.log('Expired art outputs:', size(bytes))
}

export function startRun(label: string, mode: Capture, base = root) {
  if (!/^[a-zA-Z0-9_-]+$/.test(label)) throw Error('Invalid run label')
  mkdirSync(base, { recursive: true })
  autoClean(base)
  const started = Date.now()
  const dir = mkdtempSync(join(base, 'sf2-' + started + '-' + label + '-'))
  const path = join(dir, journal)
  const header = { format: 'sf2-art-v1', run: basename(dir), started, mode, pid: process.pid }
  writeFileSync(path, JSON.stringify(header) + '\n', { flag: 'wx' })
  console.log('Art output:', dir, 'capture:', mode)
  let images = 0,
    bytes = 0,
    skipped = 0
  const record = (name: string) => {
    const file = entry(dir, name)
    if (!file || !allowed.test(name)) throw Error('Invalid artifact: ' + name)
    appendFileSync(path, JSON.stringify(file) + '\n')
  }
  return {
    dir,
    write(name: string, data: string | Buffer) {
      if (!allowed.test(name)) throw Error('Invalid artifact: ' + name)
      if (name.endsWith('.png')) {
        if (mode === 'none') return
        const next = bytes + Buffer.byteLength(data)
        if (mode === 'all' ? next > 3 * GiB - 128 * MiB : images >= 64 || next > 64 * MiB) {
          skipped++
          return
        }
        images++
        bytes = next
      }
      writeFileSync(join(dir, name), data, { flag: 'wx' })
      record(name)
    },
    finish(ok: boolean) {
      if (skipped) console.warn('PNG budget reached. Omitted:', skipped)
      if (skipped && mode === 'all') process.exitCode = 1
      const status = ok && !(skipped && mode === 'all') ? 'passed' : 'failed'
      appendFileSync(path, JSON.stringify({ status, images, skipped }) + '\n')
      console.log('Saved', images, 'PNGs,', size(bytes))
      autoClean(base)
    },
  }
}
