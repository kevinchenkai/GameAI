// H2.5 三关整合独立复核（Claude Opus 5.6，docs/design/review-h2-5-opus.md 的数据来源）。只读：结果打印到终端，构建写进系统临时目录并在结束时删除。
//   npx tsx tools/sim/h25-review.ts tapes [目录]     三份原件：哈希、结算、跳转续录、齐射与净距、切关按钮的时间证据
//   npx tsx tools/sim/h25-review.ts cuts [目录]      只取消一次发射的推演，以及之后走位略有偏差时的受击
//   npx tsx tools/sim/h25-review.ts label <回放…>    冰关倍率框新旧位置与实弹相交的拍数
//   npx tsx tools/sim/h25-review.ts lang             启动脚本的语言全组合（不开浏览器）
//   npx tsx tools/sim/h25-review.ts page [next|reverse|store|audio|shell …] [--webkit]   生产包页面流程，不带名称时全部并行
//   npx tsx tools/sim/h25-review.ts pack             现有 dist 能否通过 pack.sh 的文件与标签规则（不打包）
// 页面口径：生产包一字未改。虚拟时钟每帧恰好前进 1/60 秒，把录像还原成触摸事件送进画布，导出文件应与手机原件的输入、哈希、结算全同。
// 它证明流程与状态，不代表真机帧率、发热和手感。audio、shell 两项使用真实时钟。
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import vm from 'node:vm'
import { chromium, webkit, type Browser, type Page } from 'playwright-core'
import { build } from 'vite'
import { IDLE_INPUT, type InputIntent, type LevelId, type Replay, type SimEvent, type SimSnapshot } from '../../src/contract'
import { sampleStage } from '../../src/h1/stage-sample'
import { createRecorder, createSim, jumpTo, runReplay } from '../../src/sim'
import { lockerBot } from './bots'
import { runBot } from './common'

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), ROUND = join(ROOT, 'docs/replay/h2.5/round-01')
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as Replay
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const LEVELS = ['m1b', 'ice', 'corona'] as const
type Stage = typeof LEVELS[number]
const originals = (dir = ROUND) => LEVELS.map(id => [id, join(dir, `sf2-${id}-10800.json`)] as const).filter(([, p]) => existsSync(p)).map(([id, p]) => [id, read(p)] as const)

let checks = 0
const bad: string[] = []
function expect(name: string, got: unknown, want: unknown) { checks++; if (!same(got, want)) { bad.push(`${name}：得到 ${JSON.stringify(got)}，应为 ${JSON.stringify(want)}`); console.log('  不符 ' + bad.at(-1)) } }

// ---------- 模拟：原件与推演 ----------

/** 拍末净距：两圆心距离减双方判定半径，只算能伤人的实体。 */
export function nearest(s: SimSnapshot) {
  let best = { d: Infinity, id: 0, kind: '' }
  for (const e of s.entities) if (e.harmful) { const d = Math.hypot(e.x - s.player.x, e.y - s.player.y) - e.radius - s.player.coreR; if (d < best.d) best = { d, id: e.id, kind: e.kind } }
  return best
}
export function fly(file: Replay, edit: (i: InputIntent, t: number) => InputIntent = i => i) {
  const { inputs, sim: played } = runReplay(file), sim = createSim(played.init), rec = createRecorder(played.init), events: SimEvent[] = [], near: ReturnType<typeof nearest>[] = [], none = { d: Infinity, id: 0, kind: '', t: 0 }
  for (let t = 1; t <= inputs.length && sim.snapshot.status === 'playing'; t++) { rec.step(sim, edit(inputs[t - 1], t)); sim.drainEvents(events); near.push(nearest(sim.snapshot)) }
  const of = <T extends SimEvent['t']>(t: T) => events.filter((e): e is Extract<SimEvent, { t: T }> => e.t === t)
  const volleys = of('volley')
  return {
    s: sim.snapshot, events, volleys, fires: of('enemyFire'), hits: of('playerHit').map(e => e.tick), out: rec.finish(sim),
    // twin 只算 2 + 2 各拆一座，multi 算四锁打中两个以上目标。
    four: volleys.filter(v => v.locks === 4), multi: volleys.filter(v => v.locks === 4 && v.hits.length >= 2), twin: volleys.filter(v => v.locks === 4 && v.hits.length === 2 && v.hits.every(h => h.locks === 2)),
    // 发弹数按实际生成的敌弹计，不用 enemyFire 次数。
    rounds: of('spawn').filter(e => e.kind === 'bullet' || e.kind === 'flak').length,
    near: (a = 1, b = near.length) => near.slice(a - 1, b).reduce<typeof none>((m, n, i) => (n.d < m.d ? { ...n, t: a + i } : m), none),
  }
}
const JUMPS = [1, 599, 1799, 2160, 2959, 3650, 4141, 5540, 7220, 7661, 8610, 9558, 9845, 10559, 10799]
interface Timing { requested?: number }
type Phone = Replay & { diagnostics?: { launchMs?: number; build: string; playback: boolean; startup: { launchMs: number; fleet?: Timing; scenery?: Timing }; frames: { startTick: number; pauseTicks: number[]; all: { count: number }; longest: { ms: number }; gunshipBursts: { killTick: number }[] } }; trialFrames?: { frames: number }; startup?: { models: Record<string, Timing>; samples: number[][] } }

function tapes(dir?: string) {
  const list = originals(dir), opened: number[] = []
  if (!list.length) return console.log('没有本地原件，跳过')
  for (const [id, file] of list) {
    const check = runReplay(file), r = fly(file), wrong: number[] = []
    for (const k of JUMPS) {
      const next = jumpTo(file, k)
      for (const i of check.inputs.slice(k)) next.recorder.step(next.sim, i)
      const out = next.recorder.finish(next.sim)
      if (!same(out.hashes, file.hashes) || !same(out.final, file.final) || !runReplay(out).ok) wrong.push(k)
    }
    expect(`${id} 重放`, [check.ok, check.finalOk, check.warnings.length, check.mismatches.length, file.hashes.length], [true, true, 0, 0, 180])
    expect(`${id} 续录不符`, wrong, [])
    expect(`${id} 结算`, r.out.final, file.final)
    const n = r.near(), q = r.s.result!
    console.log(`${id} ${file.sim}/${file.contract}：${q.score} 分，击毁 ${q.kills}，齐射 ${r.volleys.length} / 四锁 ${r.four.length} / 多目标四锁 ${r.multi.length}（其中 2+2 ${r.twin.length}：${r.twin.map(v => 't' + v.tick).join(' ')}），满锁触发 ${q.volleys.full}`)
    console.log(`  敌弹 ${r.rounds} 发，清弹 ${q.cancels}，受击 ${q.hitsTaken}，最近净距 ${n.d.toFixed(2)} px（t${n.t} ${n.kind} #${n.id}）；180 个哈希一致，${JUMPS.length} 处续录一致，终局 ${file.final.hash}`)
    const d = (file as Phone).diagnostics
    if (!d) continue
    opened.push(Date.parse(String((file.meta as { startedAt?: string }).startedAt)) - d.startup.launchMs)
    if (d.startup.fleet?.requested) {
      const ahead = d.startup.launchMs - d.startup.fleet.requested
      console.log(`  机群请求比起飞早 ${ahead.toFixed(0)} ms → ${ahead > 50 ? '先选关、看过机库再起飞' : '切关与起飞是同一次按键，即结算页的「下一关」'}`)
    }
  }
  if (opened.length > 1) console.log(`推算的页面打开时刻相差 ${Math.max(...opened) - Math.min(...opened)} ms`)
}

/** 取消发射之后，玩家不会一模一样地飞。把之后一段的走位整体偏移，看多出来的敌弹会不会打中。 */
export const CUTS: Array<[Stage, cut: number, until: number, dx: number[], dy: number[]]> = [['m1b', 4141, 4199, [-24, -12, -6, 0, 6, 12, 24], [-24, -12, 0, 12, 24]], ['corona', 7594, 7661, [-24, -12, -6, 0, 6, 12, 24], [-24, -12, 0, 12, 24]]]
function cuts(dir?: string) {
  const files = new Map(originals(dir))
  for (const [id, at, until, xs, ys] of CUTS) {
    const file = files.get(id)
    if (!file) { console.log(`没有 ${id} 原件，跳过`); continue }
    const drop = (i: InputIntent, t: number) => (t === at ? { ...i, fire: null } : i), a = fly(file), b = fly(file, drop)
    // 多打出一发后，后面实体的编号会整体顺延，只按拍、位置和发数比较。
    const key = (e: { tick: number; x: number; y: number; count: number }) => `${e.tick}/${e.x.toFixed(1)}/${e.y.toFixed(1)}/${e.count}`, had = new Set(a.fires.map(key)), lost = new Set(b.fires.map(key))
    console.log(`${id} 只取消 t${at} 发射：${a.s.score} → ${b.s.score}（${b.s.score - a.s.score >= 0 ? '+' : ''}${b.s.score - a.s.score}），双目标四锁 ${a.twin.length} → ${b.twin.length}，受击 ${b.hits.length}，清弹 ${a.s.cancels} → ${b.s.cancels}`)
    console.log(`  附近齐射 ${b.volleys.filter(v => v.tick >= at - 80 && v.tick <= until + 80).map(v => `t${v.tick} ${v.locks} 锁/${v.hits.length} 目标`).join('，')}；多开火 ${b.fires.filter(e => !had.has(key(e))).map(e => `t${e.tick} #${e.id}×${e.count}`).join(' ') || '无'}；少开火 ${a.fires.filter(e => !lost.has(key(e))).map(e => `t${e.tick} #${e.id}×${e.count}`).join(' ') || '无'}`)
    const from = at - 94, to = at + 156, x = a.near(from, to), y = b.near(from, to)
    console.log(`  t${from}–${to} 最近净距 ${x.d.toFixed(2)}（t${x.t}）→ ${y.d.toFixed(2)}（t${y.t}）；全局 ${a.near().d.toFixed(2)} → ${b.near().d.toFixed(2)}`)
    // 偏移在取消后 12 拍内拉开，到补锁齐射后 60 拍收回，净位移为零。
    const tilt = (dx: number, dy: number) => (i: InputIntent, t: number) => { const s = t > at && t <= at + 12 ? 1 : t > until + 60 && t <= until + 72 ? -1 : 0, u = (v: number) => Math.round(v * 16 / 1.25 / 12) * s; const o = drop(i, t); return s ? { ...o, dragDx: o.dragDx + u(dx), dragDy: o.dragDy + u(dy) } : o }
    const plain = (dx: number, dy: number) => (i: InputIntent, t: number) => { const o = tilt(dx, dy)(i, t); return t === at ? i : o }
    const rows = xs.flatMap(dx => ys.map(dy => ({ dx, dy, cut: fly(file, tilt(dx, dy)), own: fly(file, plain(dx, dy)) })))
    const tell = (k: 'cut' | 'own') => { const hit = rows.filter(r => r[k].hits.some(t => t > at && t <= until + 160)); return `双拆保住 ${rows.filter(r => r[k].twin.some(v => v.tick > at && v.tick <= until + 80)).length}/${rows.length}，此段受击 ${hit.length}/${rows.length}${hit.length ? `（${hit.slice(0, 4).map(r => `${r.dx},${r.dy}`).join(' ')}）` : ''}，分数中位 ${rows.map(r => r[k].s.score).sort((p, q) => p - q)[rows.length >> 1]}` }
    console.log(`  走位偏移 ${rows.length} 组：取消发射 ${tell('cut')}；照原样发射 ${tell('own')}`)
  }
}

/** 倍率框 28×22，拍末位置。旧版只有三锁上移 32，新版统一下移 32。 */
export function overlap(file: Replay) {
  const { inputs, sim: played } = runReplay(file), sim = createSim(played.init), count = { ticks: 0, old: 0, now: 0 }
  for (const i of inputs) {
    sim.step(i)
    const { player: p, entities } = sim.snapshot
    if (sim.snapshot.status !== 'playing' || p.lockTotal < 2) continue
    const { x, y, r } = p.reticle, cx = x > 480 - r - 44 ? x - r - 25 : x + r + 21, clamp = (v: number) => Math.min(706, Math.max(14, v))
    const hit = (cy: number) => entities.some(e => e.harmful && (e.kind === 'bullet' || e.kind === 'flak') && Math.hypot(Math.max(0, Math.abs(e.x - cx) - 14), Math.max(0, Math.abs(e.y - cy) - 11)) < e.radius + 3)
    count.ticks++; count.old += Number(hit(clamp(p.lockTotal === 3 ? y - 32 : y))); count.now += Number(hit(clamp(y + 32)))
  }
  return count
}
function label(paths: string[]) {
  const all = { ticks: 0, old: 0, now: 0 }
  for (const p of paths) { const c = overlap(read(p)); for (const k of ['ticks', 'old', 'now'] as const) all[k] += c[k]; console.log(`${p.split('/').slice(-3).join('/')}：${c.ticks} 拍，旧 ${c.old} → 新 ${c.now}`) }
  console.log(`合计 ${all.ticks} 拍，旧 ${all.old} → 新 ${all.now}`)
}

// ---------- 语言：启动脚本全组合 ----------

export function bootLang(code: string, param: string | null, stored: string | null, system: string, blocked = false) {
  const root = { lang: '' }, storage = { getItem: () => stored }
  const window = { location: { search: param === null ? '' : '?lang=' + encodeURIComponent(param) }, navigator: { language: system }, URLSearchParams, document: { documentElement: root, title: '', addEventListener() {} } }
  Object.defineProperty(window, 'localStorage', { get() { if (blocked) throw Error('SecurityError'); return storage } })
  vm.runInNewContext(code, window)
  return root.lang
}
function langs() {
  const code = readFileSync(join(ROOT, 'src/boot.js'), 'utf8')
  const params: Array<[string | null, string | undefined]> = [[null, undefined], ['zh', 'zh'], ['en', 'en'], ['ZH', 'zh'], ['EN', 'en'], ['CN', 'zh'], ['cn', 'zh'], ['zh-CN', 'zh'], ['zh-TW', 'zh'], ['en-US', 'en'], ['EN-gb', 'en'], ['', undefined], ['fr', undefined], ['en_US', undefined], ['zhx', undefined], ['<x>', undefined]]
  const saved: Array<[string | null, string | undefined]> = [[null, undefined], ['zh', 'zh'], ['en', 'en'], ['ZH', undefined], ['junk', undefined]]
  const system: Array<[string, string]> = [['zh-CN', 'zh'], ['zh', 'zh'], ['zh-Hant-TW', 'zh'], ['en-US', 'en'], ['ja-JP', 'en'], ['zhuang', 'en']]
  for (const [p, a] of params) for (const [s, b] of saved) for (const [n, c] of system) for (const blocked of [false, true])
    expect(`lang=${p} 偏好 ${s} 系统 ${n}${blocked ? ' 存储禁用' : ''}`, bootLang(code, p, s, n, blocked), (a ?? (blocked ? undefined : b) ?? c) === 'zh' ? 'zh-CN' : 'en')
  if (existsSync(join(ROOT, 'dist/index.html'))) expect('dist 内联的启动脚本与源码相同', readFileSync(join(ROOT, 'dist/index.html'), 'utf8').includes(code.trim()), true)
}

// ---------- 页面 ----------

interface Virtual { auto: boolean; now: number; base: number; n: number; tape?: InputIntent[]; last: number; down: boolean; frame(): void; drive(until: number, max: number): [string, number] }
type Win = typeof globalThis & { __v: Virtual; __live: { music: () => number[][]; sounds: () => number }; __calls: { method: string; data: Record<string, unknown> }[]; __sf2Back: (d?: number) => string }
/** 只替换时钟和指针捕获。画布收到的是普通 PointerEvent。 */
function virtual() {
  const w = globalThis as Win, raf = w.requestAnimationFrame.bind(w)
  let queue: FrameRequestCallback[] = [], x = 0, y = 0
  const v: Virtual = w.__v = {
    auto: true, now: 1000, base: 1000, n: 0, last: -1, down: false,
    frame() { v.now = v.base + ++v.n * 1000 / 60; const q = queue; queue = []; for (const cb of q) cb(v.now) },
    drive(until, max) {
      const main = document.querySelector('main')!, bar = document.querySelector('progress')!, box = document.querySelector('section')!.getBoundingClientRect(), length = document.querySelector('#mission-name')!.textContent!.includes('60 s') ? 3600 : 10800
      const send = (type: string) => document.querySelector('#space')!.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, button: type === 'pointermove' ? -1 : 0, clientX: x, clientY: y }))
      let t = 0
      for (let k = 0; k < max; k++) {
        t = Math.round(bar.value * length)
        if (main.dataset.screen !== 'playing' || t >= until) break
        const i = v.tape?.[t]
        if (i && t !== v.last) {
          if (!v.down && (i.pointerDown || i.fire || i.dragDx || i.dragDy)) { x = box.left + box.width / 2; y = box.top + box.height / 2; send('pointerdown'); v.down = true }
          x += i.dragDx / 16 * box.width / 480; y += i.dragDy / 16 * box.height / 720
          if (i.fire) { send('pointerup'); v.down = false; if (i.pointerDown) { send('pointerdown'); v.down = true } }
          else { if (i.dragDx || i.dragDy) send('pointermove'); if (!i.pointerDown && v.down) { send('pointercancel'); v.down = false } }
        }
        v.last = t
        v.frame()
      }
      return [main.dataset.screen!, Math.round(bar.value * length)]
    },
  }
  performance.now = () => v.now
  w.requestAnimationFrame = cb => { queue.push(cb); return 0 }
  Element.prototype.setPointerCapture = () => {}
  const pump = () => { if (v.auto) v.frame(); raf(pump) }
  raf(pump)
}
/** 记录每个仍在发声的音源。 */
function listenIn() {
  const w = globalThis as Win, live = new Map<AudioBufferSourceNode, number>(), P = AudioBufferSourceNode.prototype, start = P.start, stop = P.stop
  P.start = function (when = 0, offset = 0, ...rest) { live.set(this, offset); this.addEventListener('ended', () => live.delete(this)); return start.call(this, when, offset, ...rest) }
  P.stop = function (when = 0) { if (!when || when <= this.context.currentTime) live.delete(this); return stop.call(this, when) }
  const music = (s: AudioBufferSourceNode) => (s.buffer?.duration ?? 0) > 50
  w.__live = { music: () => [...live].filter(([s]) => music(s)).map(([, o]) => [Math.round(o * 100) / 100]), sounds: () => [...live.keys()].filter(s => !music(s)).length }
}

const drive = async (page: Page, until = 1e9) => {
  await page.evaluate(() => { (globalThis as Win).__v.auto = false })
  let r: [string, number]
  do r = await page.evaluate(u => (globalThis as Win).__v.drive(u, 90), until); while (r[0] === 'playing' && r[1] < until)
  // 中途停下时保持停帧，由 halt 在同一步里按暂停，不会多走一拍。
  await page.evaluate(on => { const v = (globalThis as Win).__v; v.auto = on; v.last = -1; v.down = false }, r[0] !== 'playing')
  return r
}
const halt = (page: Page) => page.evaluate(() => { document.getElementById('pause')!.click(); (globalThis as Win).__v.auto = true })
/** 从点击那一刻起停住自动帧，保证第 0 拍的输入不会丢。 */
const press = async (page: Page, id: string, tape?: InputIntent[]) => page.evaluate(([id, tape]) => { const v = (globalThis as Win).__v; v.auto = false; v.tape = tape as InputIntent[] | undefined; v.last = -1; v.down = false; document.getElementById(id as string)!.click() }, [id, tape] as const)
const screen = (page: Page) => page.getAttribute('main', 'data-screen')
const best = (page: Page) => page.evaluate(() => Object.fromEntries(['m1b', 'ice', 'corona', 'm0'].map(k => [k, Number(localStorage.getItem('sf2.best.' + k) ?? 0)])))
const hud = (page: Page) => page.evaluate(() => { const v = (globalThis as Win).__v; v.frame(); const q = (s: string) => document.querySelector(s)!; return { lock: q('#locks').textContent, rank: q('#rank').textContent, score: q('#score').textContent, shards: q('#shards').textContent, hull: document.querySelectorAll('#hull i:not(.off)').length, at: (q('progress') as HTMLProgressElement).value } })
const FRESH = { lock: '0/4', rank: 'Lv.1', score: '000000', shards: '0', hull: 3, at: 0 }
async function save(page: Page) {
  const [d] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.getElementById('save')!.click())])
  return { name: d.suggestedFilename(), file: JSON.parse(await readFile(await d.path(), 'utf8')) as Phone }
}
const pick = async (page: Page, id: string) => { await page.evaluate(id => { document.getElementById('choose')!.click(); (document.querySelector(`[data-mission=${id}]`) as HTMLElement).click() }, id); expect(`选 ${id} 先回机库`, await screen(page), 'title') }
const load = async (page: Page, r: Replay) => { await page.setInputFiles('#file', { name: 'r.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(r)) }); await page.waitForSelector('main[data-screen=playing]') }
const visible = (page: Page) => page.evaluate(() => ({ next: document.getElementById('continue')!.textContent, again: !document.getElementById('again')!.hidden, record: !document.getElementById('record')!.hidden }))
/** 独立模拟同一输入，得到应有的文件内容。 */
function truth(levelId: LevelId, inputs: InputIntent[], ticks = inputs.length) {
  const init = { seed: 1, levelId }, sim = createSim(init), rec = createRecorder(init)
  for (let i = 0; i < ticks && sim.snapshot.status === 'playing'; i++) rec.step(sim, inputs[i] ?? IDLE_INPUT)
  return rec.finish(sim)
}
const core = (r: Replay) => [r.init, r.ticks, r.inputs, r.hashes, r.final]
const kills = (r: Replay) => fly(r).events.filter(e => e.t === 'kill' && e.kind === 'gunship').map(e => e.tick)
/** 诊断只能描述这一局。 */
function diagnostics(name: string, r: Phone, live: boolean, pauses: number[] = []) {
  const d = r.diagnostics!, stage = r.init.levelId === 'ice' || r.init.levelId === 'corona'
  expect(`${name} 诊断`, [d.playback, d.frames.startTick, d.frames.pauseTicks, d.frames.longest.ms <= 17, d.frames.gunshipBursts.map(b => b.killTick)], [!live, 0, pauses, true, kills(r)])
  expect(`${name} 帧数`, Math.abs(d.frames.all.count - r.ticks) <= 1 + pauses.length, true)
  expect(`${name} 实玩专属字段`, [!!r.trialFrames, !!r.startup], [live && stage, live && stage])
  if (r.trialFrames) expect(`${name} 实玩帧数`, Math.abs(r.trialFrames.frames - r.ticks) <= 1 + pauses.length, true)
}

type Job = (page: Page, base: string) => Promise<void>
let TAPES: Record<Stage, { file: Replay; inputs: InputIntent[] }>
const QUIET = () => localStorage.setItem('sf2.audio', 'off')

/** 默认进入 01，连按两次「下一关」。再在 03 之后重飞。 */
const next: Job = async (page, base) => {
  await page.addInitScript(QUIET); await page.addInitScript(virtual)
  await page.goto(base + '?perf=1&lang=zh'); await page.waitForSelector('html[data-ready]')
  expect('生产包没有调试接口', await page.evaluate(() => '__sf2' in globalThis), false)
  let button = 'start'
  const slots = { m1b: 0, ice: 0, corona: 0, m0: 0 }
  for (const [k, id] of LEVELS.entries()) {
    const { file, inputs } = TAPES[id]
    await press(page, button, inputs); button = 'continue'
    expect(`连玩 ${id} 起始 HUD`, await hud(page), FRESH)
    expect(`连玩 ${id} 终局`, await drive(page), ['result', 10800])
    const { name, file: out } = await save(page)
    expect(`连玩 ${id} 与原件全同`, core(out), core(file)); expect(`连玩 ${id} 文件名`, name, `sf2-${id}-10800.json`)
    diagnostics(`连玩 ${id}`, out, true)
    if (k) expect(`连玩 ${id} 切关即起飞`, Math.abs(out.diagnostics!.startup.fleet!.requested! - out.diagnostics!.startup.launchMs) <= 1, true)
    slots[id] = file.final.stats!.score
    expect(`连玩 ${id} 最高分`, await best(page), slots)
    expect(`连玩 ${id} 按钮`, await visible(page), { next: id === 'corona' ? '再次出击' : '下一关', again: id !== 'corona', record: true })
    expect(`连玩 ${id} 网址`, [new URL(page.url()).searchParams.get('level'), new URL(page.url()).searchParams.get('perf')], [k ? id : null, '1'])
  }
  await press(page, 'continue', []); await hud(page); await drive(page, 100); await halt(page)
  expect('03 之后再次出击仍是 03', core((await save(page)).file), core(truth('corona', [], 100)))
  await page.evaluate(() => document.getElementById('home')!.click())
  expect('中途退出不改最高分', await best(page), slots)
}

/** 反向选关、失败重试、暂停、跨关导入与练习。 */
const reverse: Job = async (page, base) => {
  await page.addInitScript(QUIET); await page.addInitScript(virtual)
  await page.goto(base + '?perf=1&lang=zh&guide=1'); await page.waitForSelector('html[data-ready]')
  const slots = { m1b: 0, ice: 0, corona: 0, m0: 0 }
  // 03 站着不动直到失败，再重试。
  await pick(page, 'corona'); await press(page, 'start', []); await hud(page)
  const lost = truth('corona', [], 10800)
  expect('03 不动失败', [lost.final.status, await drive(page)], ['lost', ['result', lost.ticks]])
  const dead = (await save(page)).file; expect('03 失败回放', core(dead), core(lost)); diagnostics('03 失败', dead, true)
  slots.corona = lost.final.stats!.score
  expect('失败后没有下一关', await visible(page), { next: '再次出击', again: false, record: slots.corona > 0 }); expect('失败局的最高分', await best(page), slots)
  // 重试时带着前一局留下的锁、尾声与升级，全部应清空。中途暂停两次、每次 20 秒。
  const { file, inputs } = TAPES.corona
  await press(page, 'continue', inputs); expect('03 重试起始 HUD', await hud(page), FRESH)
  const pauses: number[] = []
  for (const t of [4240, 9600]) {
    const [, at] = await drive(page, t); await halt(page); pauses.push(at)
    await page.evaluate(() => { const v = (globalThis as Win).__v; for (let i = 0; i < 1200; i++) v.frame() })
    await page.evaluate(() => { (globalThis as Win).__v.auto = false; document.getElementById('continue')!.click() })
  }
  expect('03 重试终局', await drive(page), ['result', 10800])
  const again = (await save(page)).file; expect('暂停两次后仍与原件全同', core(again), core(file)); diagnostics('03 重试', again, true, pauses)
  slots.corona = file.final.stats!.score; expect('重试刷新最高分', [await best(page), (await visible(page)).record], [slots, true])
  await page.evaluate(() => document.getElementById('home')!.click())
  // 选着 03 观看 02、01 的回放：看完、再看、按 R、退出。
  for (const id of ['ice', 'm1b'] as const) {
    const r = TAPES[id].file
    await load(page, r); expect(`看 ${id} 终局`, await drive(page), ['result', 10800])
    const seen = (await save(page)).file; expect(`看 ${id} 导出`, core(seen), core(r)); diagnostics(`看 ${id}`, seen, false)
    expect(`看 ${id} 不写分、不解锁`, [await best(page), await visible(page)], [slots, { next: '再看一次', again: false, record: false }])
    await press(page, 'continue'); await hud(page); expect(`再看 ${id}`, await drive(page, 600), ['playing', 600])
    if (id === 'ice') {
      await page.evaluate(() => { const v = (globalThis as Win).__v; v.auto = false; v.tape = []; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' })) })
      expect('看回放时按 R 回到自己的关', await hud(page), FRESH); await drive(page, 60); await halt(page)
      const own = (await save(page)).file; expect('R 之后是 03 实玩', [core(own), own.diagnostics!.playback], [core(truth('corona', [], 60)), false])
    } else await halt(page)
    await page.evaluate(() => document.getElementById('home')!.click())
    expect(`退出 ${id} 恢复 03`, [await page.textContent('#mission-name'), new URL(page.url()).searchParams.get('level'), await page.getAttribute('#space', 'data-ice')], ['日冕回声 · 180 s', 'corona', 'off'])
  }
  // 02：先失败一次，再打完；较低分不覆盖。
  await pick(page, 'ice'); await press(page, 'start', TAPES.ice.inputs); expect('02 起始 HUD', await hud(page), FRESH); await drive(page)
  expect('02 与原件全同', core((await save(page)).file), core(TAPES.ice.file)); slots.ice = TAPES.ice.file.final.stats!.score; expect('02 最高分', await best(page), slots)
  await press(page, 'again', []); expect('02 重试起始 HUD', await hud(page), FRESH); await drive(page)
  expect('低分不覆盖', [await best(page), (await visible(page)).record, await screen(page)], [slots, false, 'result'])
  await page.evaluate(() => document.getElementById('home')!.click())
  // 练习与 01。
  await pick(page, 'm0'); await press(page, 'start', PRACTICE.inputs); await page.evaluate(() => (globalThis as Win).__v.frame())
  expect('练习终局', await drive(page), ['result', 3600]); const drill = (await save(page)).file
  expect('练习与独立模拟全同', core(drill), core(PRACTICE.file)); slots.m0 = PRACTICE.file.final.stats!.score
  expect('练习只写自己的分', [await best(page), await visible(page)], [slots, { next: '再次出击', again: false, record: true }])
  await page.evaluate(() => document.getElementById('home')!.click())
  await pick(page, 'm1b'); await press(page, 'start', TAPES.m1b.inputs); expect('反向 01 起始 HUD', await hud(page), FRESH); await drive(page)
  const first = (await save(page)).file; expect('反向 01 与原件全同', core(first), core(TAPES.m1b.file)); diagnostics('反向 01', first, true)
  slots.m1b = TAPES.m1b.file.final.stats!.score; expect('四个分数各自独立', await best(page), slots)
  expect('诊断参数保留', new URL(page.url()).search, '?perf=1&lang=zh&guide=1&level=m1b')
  await page.reload(); await page.waitForSelector('html[data-ready]'); expect('重新打开后最高分仍在', await page.textContent('#best'), String(slots.m1b).padStart(6, '0'))
}
const PRACTICE = (() => { const file = runBot(lockerBot(true), { seed: 1, levelId: 'm0' }).replay; return { file, inputs: runReplay(file).inputs } })()

/** 语言与存储。真实页面，虚拟时钟只用于快进。 */
const store: Job = async (page, base) => {
  const at = async (search: string) => { await page.goto(base + search); await page.waitForSelector('html[data-ready]'); return page.evaluate(() => [document.documentElement.lang, document.getElementById('start')!.textContent]) }
  const saved = () => page.evaluate(() => localStorage.getItem('sf2.lang'))
  const flip = () => page.evaluate(() => document.getElementById('lang')!.click())
  await page.addInitScript(virtual)
  expect('英文系统', [await at(''), await saved()], [['en', 'Launch'], null])
  expect('参数只管这一次', [await at('?lang=CN'), await saved()], [['zh-CN', '开始任务'], null]); expect('去掉参数回到系统', await at(''), ['en', 'Launch'])
  await flip(); expect('手动切换写偏好', await saved(), 'zh'); expect('偏好优先于系统', await at(''), ['zh-CN', '开始任务'])
  expect('参数优先且不改偏好', [await at('?lang=en-US'), await saved()], [['en', 'Launch'], 'zh'])
  await pick(page, 'ice'); expect('切关保留参数语言', [await page.getAttribute('html', 'lang'), new URL(page.url()).searchParams.get('lang')], ['en', 'en-US'])
  await flip(); expect('带参数时切换同步网址和偏好', [new URL(page.url()).searchParams.get('lang'), await saved()], ['zh', 'zh'])
  await flip(); await page.reload(); await page.waitForSelector('html[data-ready]'); expect('刷新后仍是所选语言与关卡', [await page.getAttribute('html', 'lang'), await page.textContent('#mission-name')], ['en', 'Icefall Rift · 180 s'])
  // 存储整个不可用：能选关、能切语言、能打完、本页内仍有最高分。
  await page.addInitScript(() => Object.defineProperty(globalThis, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError') } }))
  expect('存储禁用时跟随系统', await at('?music=0'), ['en', 'Launch']); await page.evaluate(() => document.getElementById('sound')!.click())
  await pick(page, 'ice'); await flip(); expect('存储禁用时可切语言', await page.getAttribute('html', 'lang'), 'zh-CN')
  const lost = truth('ice', [], 10800); await press(page, 'start', []); await hud(page); expect('存储禁用时能打完', await drive(page), ['result', lost.ticks])
  await page.evaluate(() => document.getElementById('home')!.click()); expect('存储禁用时本页保留最高分', await page.textContent('#best'), String(lost.final.stats!.score).padStart(6, '0'))
}

/** 声音残留。快进到临近终局，其余按真实时钟。 */
const audio: Job = async (page, base) => {
  await page.addInitScript(listenIn); await page.addInitScript(virtual)
  const heard = () => page.evaluate(() => { const l = (globalThis as Win).__live; return { music: l.music(), sounds: l.sounds() } }), wait = (ms: number) => page.waitForTimeout(ms), hit = (id: string) => page.evaluate(id => document.getElementById(id)!.click(), id)
  await page.goto(base + '?lang=zh'); await page.waitForSelector('html[data-ready]')
  // 真实手势解锁声音。
  await page.tap('#sound'); await page.tap('#sound'); await wait(300); await page.tap('#start'); await wait(1500)
  expect('起飞后只有一条音乐', (await heard()).music.length, 1)
  await hit('pause'); await wait(100); expect('暂停全部停声', await heard(), { music: [], sounds: 0 }); await hit('home')
  await press(page, 'start', TAPES.m1b.inputs); await drive(page, 10760); await page.evaluate(() => { (globalThis as Win).__v.auto = true })
  await page.waitForFunction(() => document.querySelector('main')!.dataset.screen === 'result'); await wait(600)
  expect('01 结算后没有残留', await heard(), { music: [], sounds: 0 })
  await page.evaluate(() => { (globalThis as Win).__v.tape = undefined }); await hit('continue'); await wait(1500)
  const go = await heard(); expect('02 只有一条音乐且从头开始', [go.music.length, go.music[0]?.[0] < 0.5], [1, true])
  await wait(1500); await hit('pause'); await hit('continue'); await wait(500); const on = await heard(); expect('暂停恢复接着放', [on.music.length, on.music[0]?.[0] > 2], [1, true])
  await hit('pause'); await hit('home'); await pick(page, 'corona'); await wait(300); expect('回机库、换关后安静', await heard(), { music: [], sounds: 0 })
  await hit('start'); await wait(1200); expect('03 只有一条音乐', (await heard()).music.length, 1); await hit('sound'); await wait(100)
  expect('总静音立即停声', await heard(), { music: [], sounds: 0 })
}

/** Android 壳接口。真实 shell.js 加假的原生端，资源类型按 Capacitor 的规则给，webp、glb 没有类型。 */
const shellJs = () => readFileSync(join(ROOT, 'android-app/android/app/src/main/assets/shell.js'), 'utf8')
const PATCH: [string, string] = ["    if (state === 'playing') return press('pause', 'paused')\n", "    if (state === 'playing') return press('pause', 'paused')\n    if (state === 'levels') return press('close-levels', 'title')\n"]
export function patched() { const code = shellJs(); if (code.includes("'close-levels'")) return code; if (code.split(PATCH[0]).length !== 2) throw Error('shell.js 已变，内存补丁失效'); return code.replace(...PATCH) }
/** 与 Sf2Shell.java 的 applyScreen 相同：返回键何时归壳处理。 */
const owned = (r: Record<string, unknown>) => !!r.ready && (!!r.lost || (r.state !== '' && r.state !== 'title'))
/** 与 Sf2Shell.java 的 saveReplay 相同。 */
const nativeName = (n: string) => { const s = n.replace(/[^A-Za-z0-9._-]/g, '_'); return /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,95}\.json$/.test(s) ? s : 'sf2-replay.json' }
const shell: Job = async (page, base) => {
  const outside: string[] = []; page.on('request', r => { if (!r.url().startsWith(base) && !/^(blob|data):/.test(r.url())) outside.push(r.url()) })
  const open = async (code: string) => {
    const p = await page.context().newPage(); p.setDefaultTimeout(30000)
    await p.addInitScript(`${code}\n;(()=>{window.__calls=[];window.Capacitor={nativePromise:async(p,method,data)=>{window.__calls.push({method,data});return {}}}})()`)
    await p.goto(base + '?perf=1'); await p.waitForSelector('html[data-ready]')
    const last = () => p.evaluate(() => (globalThis as Win).__calls.filter(c => c.method === 'screen').at(-1)!.data), back = () => p.evaluate(() => (globalThis as Win).__sf2Back())
    return { p, last, back }
  }
  const old = await open(shellJs()); await old.p.tap('#choose'); const was = await old.last()
  const before = await old.back()
  console.log(`  现有 shell.js：选关页上报 ${JSON.stringify(was.state)}，返回键归壳 ${owned(was)}，__sf2Back 答 ${JSON.stringify(before)}，页面仍是 ${await screen(old.p)}${before === 'none' ? ' → 壳会把应用切到后台' : ''}`)
  await old.p.close()
  const { p, last, back } = await open(patched())
  expect('机库返回交给系统', [await back(), owned(await last())], ['none', false])
  for (const id of LEVELS) {
    await p.tap('#choose'); expect('选关页归壳', owned(await last()), true); expect('返回关闭选关', [await back(), await screen(p), await p.locator('#levels').isVisible(), owned(await last())], ['done', 'title', false, false])
    if (id !== 'm1b') await pick(p, id)
    const cue = id === 'm1b' ? 'data-units=blender' : `data-${id}=ready][data-scenery=ready`
    await p.waitForSelector(`#space[${cue}]`); await p.tap('#start'); await p.waitForTimeout(200); await p.waitForFunction(() => document.querySelector('progress')!.value > .008)
    expect(`${id} 飞行中返回`, [await back(), await screen(p)], ['done', 'paused']); await p.tap('#save'); await p.waitForFunction(() => (globalThis as Win).__calls.some(c => c.method === 'saveReplay'))
    const out = await p.evaluate(() => (globalThis as Win).__calls.filter(c => c.method === 'saveReplay').at(-1)!.data) as { name: string; json: string }
    const r = JSON.parse(out.json) as Replay; expect(`${id} 导出`, [nativeName(out.name), r.init.levelId, runReplay(r).ok], [`sf2-${id}-${r.ticks}.json`, id, true])
    expect(`${id} 两次返回到机库`, [await back(), await back(), await screen(p)], ['again', 'done', 'title'])
    await p.evaluate(() => { (globalThis as Win).__calls = (globalThis as Win).__calls.filter(c => c.method !== 'saveReplay') })
  }
  expect('Worker 可用', await p.evaluate(() => performance.getEntriesByType('resource').some(e => e.name.includes('warm.worker'))), true)
  const lang = await p.getAttribute('html', 'lang'); await p.tap('#lang'); await p.waitForTimeout(100); expect('切语言通知壳', (await last()).lang, lang === 'en' ? 'zh' : 'en')
  await p.tap('#choose'); await p.evaluate(() => (document.getElementById('space') as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext()); await p.waitForSelector('#graphics-status:not([hidden])')
  expect('选关时丢失画面', [await screen(p), await back(), owned(await last())], ['title', 'lost', true])
  expect('没有站外请求', outside, [])
}

const JOBS: Record<string, Job> = { next, reverse, store, audio, shell }
async function pages(args: string[]) {
  const engine = args.includes('--webkit') ? 'webkit' : 'chrome', names = args.filter(a => a in JOBS), run = names.length ? names : Object.keys(JOBS)
  const mine = new Map(originals())
  TAPES = Object.fromEntries(LEVELS.map(id => { const file = mine.get(id) ?? (id === 'm1b' ? runBot(lockerBot(true), { seed: 1, levelId: id }).replay : sampleStage(id).replay); return [id, { file, inputs: runReplay(file).inputs }] })) as typeof TAPES
  const out = await mkdtemp(join(tmpdir(), 'h25-')), started = Date.now()
  await build({ root: ROOT, logLevel: 'error', build: { outDir: join(out, 'web'), emptyOutDir: true } })
  const web = join(out, 'web'), sha = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex'), list = readdirSync(web, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => join(e.parentPath, e.name).slice(web.length + 1)).sort()
  const known = existsSync(join(ROOT, 'dist')) && list.every(f => existsSync(join(ROOT, 'dist', f)) && sha(join(ROOT, 'dist', f)) === sha(join(web, f)))
  console.log(`录像 ${mine.size === 3 ? '手机原件' : '公开样本'}；${list.length} 个文件，${known ? '与 dist 逐字节相同' : '与 dist 不同'}；${engine}`)
  const types: Record<string, string> = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4' }
  const server = createServer((q, s) => { const f = decodeURIComponent(new URL(q.url!, 'http://x').pathname).slice(1) || 'index.html'; if (!list.includes(f)) { s.writeHead(404).end(); return } const type = types[extname(f)]; s.writeHead(200, type ? { 'content-type': type } : {}).end(readFileSync(join(web, f))) })
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/`
  let browser: Browser | undefined
  try {
    browser = engine === 'webkit' ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH }) : await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=user-gesture-required'] })
    const open = browser
    await Promise.all(run.map(async name => {
      const context = await open.newContext({ viewport: { width: 402, height: 714 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'en-US', acceptDownloads: true }), page = await context.newPage(), errors: string[] = [], t = Date.now()
      await context.addInitScript('globalThis.__name = f => f') // tsx 会给具名函数加这个包装
      page.setDefaultTimeout(60000); context.on('page', p => p.on('pageerror', e => errors.push(e.message))); page.on('pageerror', e => errors.push(e.message))
      page.on('console', m => { if (/Shader Error|INVALID_OPERATION/.test(m.text())) errors.push(m.text()) })
      try { await JOBS[name](page, base) } catch (e) { expect(`${name} 中断`, String((e as Error).stack).slice(0, 700), '完成') }
      expect(`${name} 页面报错`, errors, []); console.log(`${name} 完成，${((Date.now() - t) / 1000).toFixed(0)} 秒`); await context.close()
    }))
  } finally { await browser?.close(); server.close(); await rm(out, { recursive: true, force: true }) }
  console.log(`用时 ${((Date.now() - started) / 1000).toFixed(0)} 秒`)
}

// ---------- 打包规则 ----------
function pack() {
  const script = readFileSync(join(ROOT, 'android-app/pack.sh'), 'utf8'), allow = script.match(/grep -vE '(\^\\\.\/\(index[^']+)'/), tag = script.match(/"\$web" =~ (\S+) \]\]/)
  if (!allow || !tag) throw Error('pack.sh 已变，规则读不到')
  const dist = join(ROOT, 'dist'), files = readdirSync(dist, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => './' + join(e.parentPath, e.name).slice(dist.length + 1)), refused = files.filter(f => !new RegExp(allow[1]).test(f))
  console.log(`dist ${files.length} 个文件，pack.sh 拒绝 ${refused.length} 个：${refused.join(' ') || '无'}`)
  for (const t of ['starfighter2-m1-v1.4', 'starfighter2-m2-v2.0', 'starfighter2-h2-v2.0', 'starfighter2-h5-v2.0', 'starfighter2-v2.0']) console.log(`  标签 ${t}：${new RegExp(tag[1]).test(t) ? '可用于 release' : '会被拒绝'}`)
  console.log(`  contract.mjs 导出文件名只查 m1b：${readFileSync(join(ROOT, 'android-app/contract.mjs'), 'utf8').includes('/^sf2-m1b-')}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [name, ...rest] = process.argv.slice(2), table: Record<string, () => void | Promise<void>> = { tapes: () => tapes(rest[0]), cuts: () => cuts(rest[0]), label: () => label(rest), lang: langs, page: () => pages(rest), pack }
  if (!table[name]) { console.error(`用法：npx tsx tools/sim/h25-review.ts <${Object.keys(table).join('|')}>`); process.exit(2) }
  await table[name]()
  if (checks) console.log(`共检查 ${checks} 项，不符 ${bad.length}`)
  if (bad.length) process.exitCode = 1
}
